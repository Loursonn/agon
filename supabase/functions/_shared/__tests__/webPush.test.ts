import { describe, expect, it } from "vitest";
import {
  b64urlDecode, b64urlEncode, classifyPushStatus, concat, encryptPayload, hkdf, sendWebPush, vapidAuthorization,
} from "../webPush";

const enc = new TextEncoder();

async function p256(usage: "ECDH" | "ECDSA") {
  const pair = (await crypto.subtle.generateKey(
    { name: usage, namedCurve: "P-256" }, true, usage === "ECDH" ? ["deriveBits"] : ["sign", "verify"],
  )) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { pair, raw, d: jwk.d! };
}

/** Déchiffrement côté navigateur (RFC 8291), écrit à part pour vérifier l'aller-retour. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, uaRaw: Uint8Array, auth: Uint8Array) {
  const salt = body.slice(0, 16);
  const rs = new DataView(body.buffer, body.byteOffset).getUint32(16);
  const idlen = body[20];
  const asRaw = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey("raw", asRaw, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey } as EcdhKeyDeriveParams, ua.privateKey, 256));
  const ikm = await hkdf(auth, secret, concat(enc.encode("WebPush: info\0"), uaRaw, asRaw), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, cipher));
  expect(plain[plain.length - 1]).toBe(2); // délimiteur du dernier enregistrement
  return { rs, text: new TextDecoder().decode(plain.slice(0, -1)) };
}

describe("webPush", () => {
  it("base64url aller-retour sans remplissage", () => {
    const bytes = new Uint8Array([251, 255, 0, 1, 62, 63]);
    const s = b64urlEncode(bytes);
    expect(s).not.toMatch(/[+/=]/);
    expect(Array.from(b64urlDecode(s))).toEqual(Array.from(bytes));
  });

  it("HKDF : vecteur RFC 5869 cas 1 (42 premiers octets tronqués à 32)", async () => {
    const ikm = new Uint8Array(22).fill(0x0b);
    const salt = Uint8Array.from({ length: 13 }, (_, i) => i);
    const info = Uint8Array.from({ length: 10 }, (_, i) => 0xf0 + i);
    const okm = await hkdf(salt, ikm, info, 32);
    expect(Buffer.from(okm).toString("hex")).toBe(
      "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf",
    );
  });

  it("le navigateur abonné relit le message chiffré", async () => {
    const ua = await p256("ECDH");
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const message = JSON.stringify({ title: "Nouveau retour", body: "Agon t'a laissé un message." });
    const body = await encryptPayload(enc.encode(message), { p256dh: b64urlEncode(ua.raw), auth: b64urlEncode(auth) });
    const out = await decrypt(body, ua.pair, ua.raw, auth);
    expect(out.rs).toBe(4096);
    expect(out.text).toBe(message);
  });

  it("refuse une clé d'appareil invalide et un message trop long", async () => {
    const auth = b64urlEncode(new Uint8Array(16));
    await expect(encryptPayload(enc.encode("x"), { p256dh: b64urlEncode(new Uint8Array(33)), auth })).rejects.toThrow();
    const ua = await p256("ECDH");
    await expect(encryptPayload(new Uint8Array(4000), { p256dh: b64urlEncode(ua.raw), auth })).rejects.toThrow("trop long");
  });

  it("jeton VAPID signé, vérifiable avec la clé publique", async () => {
    const v = await p256("ECDSA");
    const vapid = { publicKey: b64urlEncode(v.raw), privateKey: v.d, subject: "mailto:contact@example.com" };
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", vapid, 1_000_000);
    const m = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
    expect(m).not.toBeNull();
    const [, h, c, sig, k] = m!;
    expect(k).toBe(vapid.publicKey);
    const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c)));
    expect(claims).toEqual({ aud: "https://fcm.googleapis.com", exp: 1_000_000 + 12 * 3600, sub: vapid.subject });
    const ok = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" }, v.pair.publicKey, b64urlDecode(sig), enc.encode(`${h}.${c}`),
    );
    expect(ok).toBe(true);
  });

  it("classe les réponses du service de push", () => {
    expect(classifyPushStatus(201)).toBe("ok");
    expect(classifyPushStatus(410)).toBe("gone");
    expect(classifyPushStatus(404)).toBe("gone");
    expect(classifyPushStatus(429)).toBe("failed");
    expect(classifyPushStatus(500)).toBe("failed");
  });

  it("envoie avec les en-têtes attendus", async () => {
    const ua = await p256("ECDH");
    const v = await p256("ECDSA");
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response("", { status: 410 });
    }) as unknown as typeof fetch;
    const res = await sendWebPush(
      { endpoint: "https://web.push.apple.com/abc", p256dh: b64urlEncode(ua.raw), auth: b64urlEncode(new Uint8Array(16)) },
      { title: "t" },
      { publicKey: b64urlEncode(v.raw), privateKey: v.d, subject: "mailto:a@b.c" },
      { fetchImpl, topic: "agon-coach!" },
    );
    expect(res).toEqual({ outcome: "gone", status: 410 });
    const h = calls[0].init.headers as Record<string, string>;
    expect(h["Content-Encoding"]).toBe("aes128gcm");
    expect(h.TTL).toBe(String(6 * 3600));
    expect(h.Topic).toBe("agon-coach");
    expect(h.Authorization).toMatch(/^vapid t=/);
  });
});

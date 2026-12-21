/**
 * Web Push sans dépendance : chiffrement du message (RFC 8291, aes128gcm)
 * et jeton VAPID (RFC 8292, ES256), avec WebCrypto seulement — tourne à
 * l'identique dans Deno (Edge Function) et dans Node (tests vitest).
 *
 * Le service de push (Apple, Google, Mozilla) ne voit qu'un contenu chiffré
 * pour l'appareil : seul le navigateur abonné peut le lire.
 */

export interface PushSubscriptionKeys {
  endpoint: string;
  /** Clé publique P-256 de l'appareil, non compressée (65 octets), base64url. */
  p256dh: string;
  /** Secret d'authentification de l'appareil (16 octets), base64url. */
  auth: string;
}

export interface VapidKeys {
  /** Clé publique P-256 non compressée (65 octets), base64url. */
  publicKey: string;
  /** Scalaire privé d (32 octets), base64url. */
  privateKey: string;
  /** mailto: ou https: — contact donné aux services de push. */
  subject: string;
}

const enc = new TextEncoder();

/** Octets adossés à un ArrayBuffer : la forme qu'acceptent WebCrypto et fetch. */
export type Bytes = Uint8Array<ArrayBuffer>;

export function b64urlEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(text: string): Bytes {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

/** HKDF (RFC 5869) pour une sortie ≤ 32 octets : un seul tour d'expansion. */
export async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const prk = await hmac(salt, ikm);
  const okm = await hmac(prk, concat(info, new Uint8Array([1])));
  return okm.slice(0, length);
}

function publicJwk(raw: Uint8Array): JsonWebKey {
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("clé publique P-256 invalide");
  return { kty: "EC", crv: "P-256", x: b64urlEncode(raw.slice(1, 33)), y: b64urlEncode(raw.slice(33, 65)), ext: true };
}

const RECORD_SIZE = 4096;

/**
 * Chiffre `payload` pour un appareil (un seul enregistrement, aes128gcm).
 * `salt` et `localKeys` ne sont passés que par les tests, pour un résultat
 * reproductible.
 */
export async function encryptPayload(
  payload: Bytes,
  sub: Pick<PushSubscriptionKeys, "p256dh" | "auth">,
  opts: { salt?: Bytes; localKeys?: CryptoKeyPair } = {},
): Promise<Bytes> {
  const uaPublic = b64urlDecode(sub.p256dh);
  const authSecret = b64urlDecode(sub.auth);
  if (payload.length > RECORD_SIZE - 17 - 86) throw new Error("message trop long");

  const local = opts.localKeys
    ?? (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("jwk", publicJwk(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as EcdhKeyDeriveParams, local.privateKey, 256),
  );

  const keyInfo = concat(enc.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);

  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(payload, new Uint8Array([2]))),
  );

  const header = new Uint8Array(16 + 4 + 1);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = asPublic.length;
  return concat(header, asPublic, cipher);
}

/** Jeton VAPID pour l'origine du service de push, valable 12 h. */
export async function vapidAuthorization(endpoint: string, vapid: VapidKeys, nowSec = Math.floor(Date.now() / 1000)): Promise<string> {
  const pub = b64urlDecode(vapid.publicKey);
  const jwk = { ...publicJwk(pub), d: vapid.privateKey };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: nowSec + 12 * 3600,
    sub: vapid.subject,
  })));
  const unsigned = `${header}.${claims}`;
  // WebCrypto renvoie la signature au format r‖s (64 octets) : celui de JWS.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(unsigned)));
  return `vapid t=${unsigned}.${b64urlEncode(sig)}, k=${vapid.publicKey}`;
}

export type PushOutcome = "ok" | "gone" | "failed";

/** Résultat d'un envoi : 404/410 = abonnement expiré, à retirer. */
export function classifyPushStatus(status: number): PushOutcome {
  if (status >= 200 && status < 300) return "ok";
  if (status === 404 || status === 410) return "gone";
  return "failed";
}

export async function sendWebPush(
  sub: PushSubscriptionKeys,
  message: unknown,
  vapid: VapidKeys,
  opts: { ttlSeconds?: number; urgency?: "normal" | "high"; topic?: string; fetchImpl?: typeof fetch } = {},
): Promise<{ outcome: PushOutcome; status: number }> {
  const body = await encryptPayload(enc.encode(JSON.stringify(message)), sub);
  const headers: Record<string, string> = {
    "Content-Type": "application/octet-stream",
    "Content-Encoding": "aes128gcm",
    TTL: String(opts.ttlSeconds ?? 6 * 3600),
    Urgency: opts.urgency ?? "normal",
    Authorization: await vapidAuthorization(sub.endpoint, vapid),
  };
  // Topic : un message plus récent remplace le précédent encore en attente.
  if (opts.topic) headers.Topic = opts.topic.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32);
  const res = await (opts.fetchImpl ?? fetch)(sub.endpoint, { method: "POST", headers, body });
  // Lire le corps libère la connexion dans Deno.
  await res.text().catch(() => "");
  return { outcome: classifyPushStatus(res.status), status: res.status };
}

import { describe, expect, it } from "vitest";
import {
  PUSH_PROMPT_SNOOZE_MS, base64UrlToBytes, bytesToBase64Url, detectPlatform, isPromptSnoozed, pushAvailability,
  snoozePrompt, type PushEnvironment,
} from "../push";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36";

const env = (over: Partial<PushEnvironment> = {}): PushEnvironment => ({
  userAgent: ANDROID, maxTouchPoints: 5, standalone: false, hasServiceWorker: true, hasPushManager: true,
  hasNotification: true, permission: "default", vapidKey: "BKey", native: false, ...over,
});

describe("push", () => {
  it("plateforme", () => {
    expect(detectPlatform(IPHONE, 5)).toBe("ios");
    expect(detectPlatform(IPAD_AS_MAC, 5)).toBe("ios");
    expect(detectPlatform(IPAD_AS_MAC, 0)).toBe("desktop");
    expect(detectPlatform(ANDROID, 5)).toBe("android");
    expect(detectPlatform("curl/8", 0)).toBe("other");
  });

  it("disponibilité", () => {
    expect(pushAvailability(env())).toBe("available");
    expect(pushAvailability(env({ vapidKey: null }))).toBe("not-configured");
    expect(pushAvailability(env({ native: true }))).toBe("unsupported");
    // iPhone dans Safari : d'abord l'écran d'accueil, même si PushManager manque.
    expect(pushAvailability(env({ userAgent: IPHONE, hasPushManager: false }))).toBe("ios-install");
    expect(pushAvailability(env({ userAgent: IPHONE, standalone: true }))).toBe("available");
    expect(pushAvailability(env({ userAgent: IPHONE, standalone: true, hasPushManager: false }))).toBe("unsupported");
    expect(pushAvailability(env({ permission: "denied" }))).toBe("denied");
  });

  it("base64url aller-retour", () => {
    const bytes = new Uint8Array([4, 250, 255, 0, 63]);
    const s = bytesToBase64Url(bytes.buffer);
    expect(s).not.toMatch(/[+/=]/);
    expect(Array.from(base64UrlToBytes(s))).toEqual(Array.from(bytes));
    expect(bytesToBase64Url(null)).toBe("");
  });

  it("« Plus tard » : 3 jours", () => {
    const m = new Map<string, string>();
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(isPromptSnoozed(1000, storage)).toBe(false);
    snoozePrompt(1000, storage);
    expect(isPromptSnoozed(1000 + PUSH_PROMPT_SNOOZE_MS - 1, storage)).toBe(true);
    expect(isPromptSnoozed(1000 + PUSH_PROMPT_SNOOZE_MS, storage)).toBe(false);
  });
});

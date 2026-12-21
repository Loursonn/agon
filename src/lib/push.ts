/**
 * Notifications push côté navigateur : est-ce possible ici, abonnement de cet
 * appareil, contrôle du service worker.
 *
 * iPhone / iPad : Safari n'accepte les notifications que pour l'app ajoutée à
 * l'écran d'accueil (iOS 16.4+). Ouverte dans Safari, l'app explique comment
 * l'installer au lieu de proposer un bouton qui ne ferait rien.
 */

export type PushPlatform = "ios" | "android" | "desktop" | "other";

export type PushAvailability =
  /** Tout est là : on peut demander l'autorisation. */
  | "available"
  /** iPhone / iPad dans Safari : installer l'app sur l'écran d'accueil d'abord. */
  | "ios-install"
  /** iOS trop ancien, navigateur sans Web Push, app native (Capacitor, plus tard). */
  | "unsupported"
  /** Refusées dans les réglages du navigateur / du téléphone. */
  | "denied"
  /** Clé du serveur absente de ce build (dev, préproduction non configurée). */
  | "not-configured";

export interface PushEnvironment {
  userAgent: string;
  maxTouchPoints: number;
  /** App lancée depuis l'écran d'accueil (display-mode: standalone). */
  standalone: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  permission: NotificationPermission | null;
  vapidKey: string | null;
  native: boolean;
}

export function isIos(ua: string, maxTouchPoints = 0): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS se présente comme un Mac ; seul l'écran tactile le trahit.
  return /Macintosh/i.test(ua) && maxTouchPoints > 1;
}

export function detectPlatform(ua: string, maxTouchPoints = 0): PushPlatform {
  if (isIos(ua, maxTouchPoints)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return "desktop";
  return "other";
}

export function pushAvailability(env: PushEnvironment): PushAvailability {
  if (env.native) return "unsupported";
  if (!env.vapidKey) return "not-configured";
  const ios = isIos(env.userAgent, env.maxTouchPoints);
  if (ios && !env.standalone) return "ios-install";
  if (!env.hasServiceWorker || !env.hasPushManager || !env.hasNotification) return "unsupported";
  if (env.permission === "denied") return "denied";
  return "available";
}

export function currentPushEnvironment(): PushEnvironment {
  const w = typeof window !== "undefined" ? window : undefined;
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  const standalone = !!w && (
    (typeof w.matchMedia === "function" && w.matchMedia("(display-mode: standalone)").matches)
    || (nav as unknown as { standalone?: boolean } | undefined)?.standalone === true
  );
  const hasNotification = !!w && "Notification" in w;
  return {
    userAgent: nav?.userAgent ?? "",
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    standalone,
    hasServiceWorker: !!nav && "serviceWorker" in nav,
    hasPushManager: !!w && "PushManager" in w,
    hasNotification,
    permission: hasNotification ? Notification.permission : null,
    vapidKey: (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || null,
    native: !!(w as unknown as { Capacitor?: { isNativePlatform?: () => boolean } } | undefined)?.Capacitor?.isNativePlatform?.(),
  };
}

export function base64UrlToBytes(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return "";
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Abonnement du navigateur → ce que le serveur enregistre. Null s'il manque une clé. */
export function subscriptionKeys(sub: PushSubscription): { endpoint: string; p256dh: string; auth: string } | null {
  const p256dh = bytesToBase64Url(sub.getKey("p256dh"));
  const auth = bytesToBase64Url(sub.getKey("auth"));
  if (!sub.endpoint || !p256dh || !auth) return null;
  return { endpoint: sub.endpoint, p256dh, auth };
}

/** « Plus tard » sur le bandeau d'accueil : 3 jours sans le revoir. */
export const PUSH_PROMPT_SNOOZE_MS = 3 * 24 * 3600 * 1000;
const SNOOZE_KEY = "agon:push-prompt-snoozed-until";

export function isPromptSnoozed(now = Date.now(), storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): boolean {
  const until = Number(storage?.getItem(SNOOZE_KEY) ?? 0);
  return Number.isFinite(until) && until > now;
}

export function snoozePrompt(now = Date.now(), storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  storage?.setItem(SNOOZE_KEY, String(now + PUSH_PROMPT_SNOOZE_MS));
}

// ── Navigateur ──

/** Service worker actif, en attendant au plus `timeoutMs` (il s'enregistre ~8 s après l'ouverture). */
export async function pushRegistration(timeoutMs = 15_000): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing?.active) return existing;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

/**
 * Vrai si le service worker actif sait afficher les notifications
 * (public/push-sw.js). Une version plus ancienne, encore active tant que
 * l'app n'a pas été rechargée, ne répond pas.
 */
export function workerHandlesPush(reg: ServiceWorkerRegistration, timeoutMs = 1500): Promise<boolean> {
  const worker = reg.active;
  if (!worker) return Promise.resolve(false);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), timeoutMs);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve((e.data as { type?: string } | null)?.type === "AGON_PUSH_PONG");
    };
    worker.postMessage({ type: "AGON_PUSH_PING" }, [channel.port2]);
  });
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Demande l'autorisation (doit suivre un geste de l'utilisateur) puis abonne cet appareil. */
export async function subscribeThisDevice(reg: ServiceWorkerRegistration, vapidKey: string): Promise<PushSubscription> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(permission === "denied" ? "denied" : "dismissed");
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(vapidKey) });
}

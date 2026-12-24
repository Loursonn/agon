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

/** Version d'iOS / de Safari. Safari 26 fige « OS 18_x » : « Version/26 » fait foi quand il est là. */
export function iosVersion(ua: string): { major: number; minor: number } | null {
  const found = [/ OS (\d+)[_.](\d+)/.exec(ua), /Version\/(\d+)\.(\d+)/.exec(ua)]
    .filter((m): m is RegExpExecArray => m !== null)
    // « Mac OS X 10_15_7 » (iPad déguisé en Mac) n'est pas une version d'iOS.
    .filter((m) => !(m[0].startsWith(" OS") && /Macintosh/i.test(ua)))
    .map((m) => ({ major: Number(m[1]), minor: Number(m[2]) }));
  return found.sort((x, y) => y.major - x.major || y.minor - x.minor)[0] ?? null;
}

/** Notifications d'une app web : iOS 16.4 au minimum. */
export function iosTooOld(ua: string): boolean {
  const v = iosVersion(ua);
  return v !== null && (v.major < 16 || (v.major === 16 && v.minor < 4));
}

/**
 * Où l'app est ouverte sur un téléphone : navigateur du système, autre
 * navigateur, ou fenêtre intégrée d'une autre app (Instagram, Facebook…), d'où
 * rien ne s'installe.
 */
export type PhoneBrowser = "system" | "other" | "in-app";

export function phoneBrowser(ua: string): PhoneBrowser {
  if (/Instagram|FBAN|FBAV|FB_IAB|Line\/|Snapchat|TikTok|musical_ly|BytedanceWebview|LinkedInApp|; wv\)/i.test(ua)) return "in-app";
  if (/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|DuckDuckGo|Brave/i.test(ua)) return "other";
  if (/iPhone|iPad|iPod/i.test(ua) && !/Safari\//i.test(ua)) return "in-app";
  return "system";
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
  if (ios && iosTooOld(env.userAgent)) return "unsupported";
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

/**
 * Demande l'autorisation. À appeler dans le geste même de l'utilisateur, avant
 * toute attente : iOS ignore une demande faite plus tard.
 */
export function requestPushPermission(): Promise<NotificationPermission> {
  if (typeof Notification === "undefined") return Promise.resolve("denied");
  return Notification.requestPermission();
}

/** Abonne cet appareil (autorisation déjà accordée). */
export async function subscribeThisDevice(reg: ServiceWorkerRegistration, vapidKey: string): Promise<PushSubscription> {
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(vapidKey) });
}

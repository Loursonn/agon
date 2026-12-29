import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import {
  getNotificationSettings, getPushDevices, invalidateNotifications, notificationKeys, registerPushSubscription,
  sendTestNotification, setNotificationSetting, unregisterPushSubscription, type NotificationSettings,
  type NotificationType,
} from "@/api/notifications";
import {
  currentPushEnvironment, currentPushSubscription, detectPlatform, pushAvailability, pushRegistration,
  requestPushPermission, subscribeThisDevice, subscriptionKeys, workerHandlesPush, type PushAvailability,
} from "@/lib/push";

export type DeviceState =
  /** Vérification en cours (le service worker démarre ~8 s après l'ouverture). */
  | "checking"
  | "on"
  | "off"
  /** Le service worker actif date d'avant les notifications : recharger l'app. */
  | "needs-update"
  /** Navigateur sans service worker ici (mode développement, navigation privée). */
  | "no-worker";

let refreshedThisSession = false;

/** Recharge l'app sur la nouvelle version (celle qui sait afficher les notifications). */
export async function reloadToLatestVersion(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration();
  try { await reg?.update(); } catch { /* hors ligne : on recharge quand même */ }
  const waiting = reg?.waiting;
  if (waiting) {
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting.postMessage({ type: "SKIP_WAITING" });
    window.setTimeout(() => window.location.reload(), 3000);
  } else {
    window.location.reload();
  }
}

/**
 * Notifications de l'utilisateur connecté sur CET appareil : état, activation,
 * désactivation, essai, et choix par type (communs à tous ses appareils).
 */
export function usePushNotifications() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const qc = useQueryClient();
  const env = currentPushEnvironment();
  const availability: PushAvailability = pushAvailability(env);
  const [device, setDevice] = useState<DeviceState>("checking");
  const [endpoint, setEndpoint] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (availability !== "available") { setDevice("off"); return; }
    const reg = await pushRegistration();
    if (!reg) { setDevice("no-worker"); return; }
    const sub = await reg.pushManager.getSubscription();
    if (!(await workerHandlesPush(reg))) { setDevice("needs-update"); setEndpoint(sub?.endpoint ?? null); return; }
    setEndpoint(sub?.endpoint ?? null);
    setDevice(sub && Notification.permission === "granted" ? "on" : "off");
    // Une fois par ouverture : le serveur note que l'appareil est toujours là
    // (et récupère un abonnement renouvelé par le navigateur).
    if (sub && Notification.permission === "granted" && userId && !refreshedThisSession) {
      refreshedThisSession = true;
      const keys = subscriptionKeys(sub);
      if (keys) registerPushSubscription({ ...keys, platform: detectPlatform(env.userAgent, env.maxTouchPoints) }).catch(() => {});
    }
  }, [availability, userId, env.userAgent, env.maxTouchPoints]);

  useEffect(() => { void refresh(); }, [refresh]);

  const settings = useQuery({
    queryKey: notificationKeys.settings(userId),
    queryFn: () => getNotificationSettings(userId),
    enabled: !!userId,
  });

  const devices = useQuery({
    queryKey: notificationKeys.devices(userId),
    queryFn: () => getPushDevices(userId),
    enabled: !!userId,
  });

  const enable = useMutation({
    mutationFn: async (asked: Promise<NotificationPermission>) => {
      const permission = await asked;
      if (permission !== "granted") throw new Error(permission === "denied" ? "denied" : "dismissed");
      // À la première ouverture, le service worker n'est prêt qu'après avoir téléchargé l'app.
      const reg = await pushRegistration(30_000);
      if (!reg || !env.vapidKey) throw new Error("not-ready");
      if (!(await workerHandlesPush(reg))) { setDevice("needs-update"); throw new Error("needs-update"); }
      const sub = await subscribeThisDevice(reg, env.vapidKey);
      const keys = subscriptionKeys(sub);
      if (!keys) throw new Error("unsupported");
      await registerPushSubscription({ ...keys, platform: detectPlatform(env.userAgent, env.maxTouchPoints) });
      setEndpoint(keys.endpoint);
      setDevice("on");
    },
    onSettled: () => invalidateNotifications(qc, userId),
  });

  /** À appeler directement dans le clic : la demande d'autorisation part tout de suite. */
  const activate = (options?: { onSuccess?: () => void; onError?: (e: unknown) => void }) =>
    enable.mutate(requestPushPermission(), options);

  const disable = useMutation({
    mutationFn: async () => {
      const sub = await currentPushSubscription();
      const ep = sub?.endpoint ?? endpoint;
      if (ep) await unregisterPushSubscription(ep);
      await sub?.unsubscribe().catch(() => false);
      setEndpoint(null);
      setDevice("off");
    },
    onSettled: () => invalidateNotifications(qc, userId),
  });

  const test = useMutation({ mutationFn: (coach: boolean) => sendTestNotification(coach) });

  const toggleType = useMutation({
    mutationFn: ({ type, enabled }: { type: NotificationType; enabled: boolean }) => setNotificationSetting(userId, type, enabled),
    onMutate: ({ type, enabled }) => {
      const key = notificationKeys.settings(userId);
      const prev = qc.getQueryData<NotificationSettings>(key);
      if (prev) qc.setQueryData(key, { ...prev, [type]: enabled });
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(notificationKeys.settings(userId), ctx.prev); },
    onSettled: () => invalidateNotifications(qc, userId),
  });

  return { availability, device, env, settings, devices, activate, activating: enable.isPending, disable, test, toggleType, refresh };
}

import type { QueryClient } from "@tanstack/react-query";
import { ApiError, check, db, unwrap, unwrapRows } from "./client";

/**
 * Notifications push de l'athlète et du coach (Web Push) : appareils abonnés
 * (`push_subscriptions`), choix par type (`notification_settings`), essai, et
 * état vu par le coach (`notification_status_for_athletes`).
 *
 * L'envoi lui-même est fait par le serveur (cron + Edge Function
 * `notifications-dispatch`) ; conception : docs/NOTIFICATIONS_ATHLETE.md.
 */

export const notificationKeys = {
  all: (userId: string) => ["notifications", userId] as const,
  settings: (userId: string) => ["notifications", userId, "settings"] as const,
  devices: (userId: string) => ["notifications", userId, "devices"] as const,
  /** Vue coach : clé par coach, liste d'athlètes triée. */
  coachStatus: (coachId: string, athleteIds: string[]) =>
    ["notifications", coachId, "coach-status", [...athleteIds].sort().join(",")] as const,
};

export function invalidateNotifications(qc: QueryClient, userId: string): Promise<void> {
  return qc.invalidateQueries({ queryKey: notificationKeys.all(userId) });
}

export interface NotificationSettings {
  wellness: boolean;
  coach_feedback: boolean;
  program: boolean;
  missed_workout: boolean;
  watch: boolean;
  upcoming: boolean;
  /** Rendez-vous, côté athlète et côté coach (migration 20261231120000). */
  appointments: boolean;
  // Coach (migration 20261224160000)
  athlete_activated: boolean;
  athlete_alert: boolean;
  athlete_comment: boolean;
  athlete_review: boolean;
  athlete_missed: boolean;
}

export type NotificationType = keyof NotificationSettings;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  wellness: true, coach_feedback: true, program: true, missed_workout: true, watch: true, upcoming: true, appointments: true,
  athlete_activated: true, athlete_alert: true, athlete_comment: true, athlete_review: true, athlete_missed: true,
};

/** Choix de l'utilisateur ; tout est activé tant qu'il n'a rien changé. */
export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  const row = unwrap(
    await db().from("notification_settings")
      .select("wellness, coach_feedback, program, missed_workout, watch, upcoming, appointments, athlete_activated, athlete_alert, athlete_comment, athlete_review, athlete_missed")
      .eq("user_id", userId).maybeSingle(),
    "Lecture des réglages de notifications impossible",
  );
  const out = { ...DEFAULT_NOTIFICATION_SETTINGS };
  if (row) for (const k of Object.keys(out) as NotificationType[]) if (typeof row[k] === "boolean") out[k] = row[k];
  return out;
}

export async function setNotificationSetting(userId: string, type: NotificationType, enabled: boolean): Promise<void> {
  const change: Partial<NotificationSettings> = { [type]: enabled };
  check(
    await db().from("notification_settings")
      .upsert({ ...change, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: "user_id" }),
    "Enregistrement du réglage impossible",
  );
}

export interface PushDevice {
  endpoint: string;
  platform: string;
  created_at: string;
  last_success_at: string | null;
}

/** Appareils où l'utilisateur a activé les notifications. */
export async function getPushDevices(userId: string): Promise<PushDevice[]> {
  return unwrapRows(
    await db().from("push_subscriptions")
      .select("endpoint, platform, created_at, last_success_at")
      .eq("user_id", userId).order("created_at", { ascending: true }),
    "Lecture des appareils impossible",
  );
}

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  platform: "ios" | "android" | "desktop" | "other";
}

/** Enregistre (ou met à jour) l'abonnement de cet appareil pour l'utilisateur connecté. */
export async function registerPushSubscription(sub: PushSubscriptionInput): Promise<void> {
  check(
    await db().rpc("register_push_subscription", {
      p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_platform: sub.platform,
    }),
    "Activation des notifications impossible",
  );
}

export async function unregisterPushSubscription(endpoint: string): Promise<void> {
  check(
    await db().rpc("unregister_push_subscription", { p_endpoint: endpoint }),
    "Désactivation des notifications impossible",
  );
}

/**
 * Notification d'essai sur tous les appareils de l'utilisateur. Vrai si au
 * moins un l'a reçue. `coach` : elle ouvre l'espace coach.
 */
export async function sendTestNotification(coach = false): Promise<boolean> {
  const { data, error } = await db().functions.invoke("notifications-dispatch", { body: coach ? { test: true, coach: true } : { test: true } });
  if (error) {
    const ctx = (error as { context?: { status?: number } }).context;
    if (ctx?.status === 429) throw new ApiError("Essai", { message: "trop d'essais, réessaie dans une minute", code: "429" });
    throw new ApiError("Envoi de l'essai impossible", error);
  }
  return (data as { delivered?: boolean } | null)?.delivered === true;
}

/** Vue coach : nombre d'appareils abonnés par athlète (0 = pas activées). */
export async function getAthletesNotificationStatus(athleteIds: string[]): Promise<Record<string, number>> {
  if (athleteIds.length === 0) return {};
  const rows = unwrapRows(
    await db().rpc("notification_status_for_athletes", { p_athlete_ids: athleteIds }),
    "Lecture de l'état des notifications impossible",
  );
  const out: Record<string, number> = {};
  for (const r of rows as Array<{ athlete_id: string; devices: number }>) out[r.athlete_id] = r.devices;
  return out;
}

export type WellnessNudgeStatus = "ok" | "no_device" | "disabled" | "too_soon" | "not_delivered";

/**
 * Vue coach : « Ton coach attend ton wellness » sur les appareils de l'athlète.
 * 1 par minute et par athlète, hors plafond des rappels automatiques
 * (`notification_coach_nudge`, migration 20261221140000).
 */
export async function sendWellnessNudge(athleteId: string): Promise<WellnessNudgeStatus> {
  const { data, error } = await db().functions.invoke("notifications-dispatch", { body: { nudge_athlete: athleteId } });
  if (error) throw new ApiError("Envoi de la notification impossible", error);
  const status = (data as { status?: string } | null)?.status;
  return status === "ok" || status === "no_device" || status === "disabled" || status === "too_soon" ? status : "not_delivered";
}

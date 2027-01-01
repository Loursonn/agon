import type { QueryClient } from "@tanstack/react-query";
import { connectError } from "./providers";
import { check, db, unwrap, unwrapRows } from "./client";
import { appointmentKeys } from "./appointments";

/**
 * Agenda extérieur du coach (Google), facultatif. La connexion, les jetons et
 * tous les appels à Google vivent dans l'Edge Function `google-calendar` ; ici,
 * l'état et des demandes. Conception : docs/RENDEZ_VOUS.md.
 */

export interface CalendarStatus {
  /** `reconnect` : accès retiré ou expiré chez Google. */
  status: "active" | "reconnect";
  calendar_id: string | null;
  calendar_name: string | null;
  last_pull_at: string | null;
  /** Rendez-vous pas encore écrits dans l'agenda. */
  pending: number;
  /** « Agenda pas à jour ». */
  late: boolean;
}

export interface OwnedCalendar { id: string; name: string; primary: boolean }

/** Événement que le coach avait déjà : isolé, ou première date à venir d'une série. */
export interface ExistingEvent {
  event_id: string;
  master_id: string | null;
  title: string;
  from: string;
  to: string;
  count: number;
}

export const calendarKeys = {
  all: ["calendar"] as const,
  status: (coachId: string) => ["calendar", coachId, "status"] as const,
  list: (coachId: string) => ["calendar", coachId, "list"] as const,
  existing: (coachId: string) => ["calendar", coachId, "existing"] as const,
};

/** La synchro peut avoir déplacé ou annulé un rendez-vous : les deux entités sont relues. */
export async function invalidateCalendar(qc: QueryClient): Promise<void> {
  await Promise.all([qc.invalidateQueries({ queryKey: calendarKeys.all }), qc.invalidateQueries({ queryKey: appointmentKeys.all })]);
}

type FnResult<T> = { data: T | null; error: { message: string; context?: unknown } | null };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = (await db().functions.invoke("google-calendar", { body })) as FnResult<T>;
  if (error) throw await connectError(error);
  return data as T;
}

/** État de l'agenda du coach connecté ; `null` = pas d'agenda. */
export async function getCalendarStatus(): Promise<CalendarStatus | null> {
  const rows = unwrapRows(await db().rpc("calendar_status"), "Lecture de l'agenda impossible");
  return (rows[0] as unknown as CalendarStatus | undefined) ?? null;
}

export const startGoogleCalendar = async (origin: string): Promise<string> => (await call<{ url: string }>({ action: "connect", origin })).url;
export const finishGoogleCalendar = (code: string, state: string) => call<unknown>({ action: "finish", code, state });
export const getOwnedCalendars = async (): Promise<OwnedCalendar[]> => (await call<{ calendars: OwnedCalendar[] }>({ action: "calendars" })).calendars;
export const chooseCalendar = (calendarId: string) => call<unknown>({ action: "choose", calendar_id: calendarId });
export const disconnectCalendar = () => call<unknown>({ action: "disconnect" });
export const getExistingEvents = async (): Promise<ExistingEvent[]> => (await call<{ events: ExistingEvent[] }>({ action: "existing" })).events;
export const adoptEvent = (p: { eventId: string; athleteId: string; series: boolean }) =>
  call<unknown>({ action: "adopt", event_id: p.eventId, athlete_id: p.athleteId, series: p.series });

export type SyncTarget = { coachId: string } | { appointmentId: string };

/**
 * Relit et met à jour l'agenda du coach concerné, s'il en a un. Ne lève jamais :
 * la réponse est déjà enregistrée dans Agon, et le passage régulier rattrape le
 * reste. La base répond d'abord : sans agenda, aucune fonction n'est appelée.
 */
export async function syncCalendar(target: SyncTarget): Promise<void> {
  const appointment = "appointmentId" in target;
  try {
    const coach = unwrap(
      await db().rpc("calendar_sync_target", appointment ? { p_appointment: target.appointmentId } : { p_coach: target.coachId }),
      "Agenda",
    );
    if (!coach) return;
    check(await db().functions.invoke("google-calendar", {
      body: appointment ? { action: "sync", appointment_id: target.appointmentId } : { action: "sync", coach_id: target.coachId },
    }) as never, "Agenda");
  } catch {
    /* rattrapé par le passage régulier */
  }
}

export function calendarErrorMessage(e: unknown): string {
  switch ((e as { code?: string | null } | null)?.code) {
    case "reconnexion": return "Google a coupé l'accès. Reconnecte ton agenda.";
    case "google_indisponible": return "Google Agenda ne répond pas. Réessaie dans un moment.";
    case "droits_manquants": return "Il manque un accord. Recommence et laisse les deux cases cochées chez Google.";
    case "expire": return "La demande a expiré. Recommence la connexion.";
    case "non_configure": return "La connexion à Google Agenda n'est pas encore ouverte.";
    case "deja": return "Cet événement est déjà relié.";
    case "pris": return "Tu as déjà un rendez-vous confirmé à cette heure.";
    case "repetition": return "Agon ne suit que les répétitions d'un jour par semaine. Relie ses dates une par une.";
    case "introuvable": return "Cet événement n'est plus dans ton agenda.";
    default: return "Ça n'a pas marché. Vérifie ta connexion et réessaie.";
  }
}

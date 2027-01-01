import type { QueryClient } from "@tanstack/react-query";
import type { Json } from "@/integrations/supabase/types";
import { ApiError, check, db, unwrap, unwrapRows } from "./client";

/**
 * Rendez-vous coach / athlète et disponibilités du coach.
 *
 * Toute écriture passe par une RPC : la base vérifie les droits, calcule les
 * créneaux libres et refuse deux appels confirmés en même temps. L'athlète ne
 * reçoit que des heures libres. Conception : docs/RENDEZ_VOUS.md.
 */

export type AppointmentStatus = "propose" | "confirme" | "refuse" | "annule" | "passe";
/** `meet` : lien créé par Google Agenda (lot 2). */
export type VideoMode = "lien" | "telephone" | "meet";

export interface Appointment {
  id: string;
  coach_id: string;
  athlete_id: string;
  series_id: string | null;
  title: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  video_mode: VideoMode;
  video_url: string | null;
  note: string | null;
  reply_note: string | null;
  /** Prénom du coach, `null` si son profil n'est pas lisible. */
  coach_name: string | null;
  /** La série existe encore et continue de proposer des dates. */
  series_active: boolean;
}

export interface Slot { starts_at: string; ends_at: string }

export const appointmentKeys = {
  all: ["appointments"] as const,
  athlete: (athleteId: string) => ["appointments", athleteId] as const,
  list: (athleteId: string) => ["appointments", athleteId, "list"] as const,
  history: (athleteId: string, id: string) => ["appointments", athleteId, "history", id] as const,
  coachUpcoming: (coachId: string) => ["appointments", "coach", coachId] as const,
  slots: (target: string) => ["appointments", "slots", target] as const,
  series: (coachId: string) => ["appointments", "series", coachId] as const,
  open: (coachId: string) => ["appointments", "open", coachId] as const,
  settings: (coachId: string) => ["appointments", "settings", coachId] as const,
  conflicts: (startsAt: string, minutes: number, exclude: string | null) => ["appointments", "conflicts", startsAt, minutes, exclude] as const,
};

/** Un rendez-vous a changé : listes, accueil du coach, créneaux et conflits. */
export function invalidateAppointments(qc: QueryClient): Promise<void> {
  return qc.invalidateQueries({ queryKey: appointmentKeys.all });
}

// ── Lectures ─────────────────────────────────────────────────────────────────

const COLUMNS = "id, coach_id, athlete_id, series_id, title, starts_at, ends_at, status, video_mode, video_url, note, reply_note, "
  + "coach:profiles!appointments_coach_id_fkey(first_name, full_name), series:appointment_series(active)";

interface Row extends Omit<Appointment, "coach_name" | "series_active"> {
  coach?: { first_name: string | null; full_name: string | null } | null;
  series?: { active: boolean } | null;
}

function toAppointment({ coach, series, ...row }: Row): Appointment {
  return {
    ...row,
    coach_name: coach?.first_name?.trim() || coach?.full_name?.trim().split(" ")[0] || null,
    series_active: series?.active === true,
  };
}

const DAY_MS = 86_400_000;
const daysAgo = (n: number, now = Date.now()) => new Date(now - n * DAY_MS).toISOString();

/** Rendez-vous d'un athlète, avec tous ses coachs, depuis deux mois. Les annulés n'y sont pas. */
export async function getAthleteAppointments(athleteId: string): Promise<Appointment[]> {
  const rows = unwrapRows(
    await db().from("appointments").select(COLUMNS)
      .eq("athlete_id", athleteId).neq("status", "annule").gte("starts_at", daysAgo(62))
      .order("starts_at", { ascending: true }),
    "Lecture des rendez-vous impossible",
  );
  return (rows as unknown as Row[]).map(toAppointment);
}

/** Accueil du coach : ses propres rendez-vous à venir ou à recaler, tous athlètes confondus. */
export async function getCoachUpcoming(coachId: string): Promise<Appointment[]> {
  const rows = unwrapRows(
    await db().from("appointments").select(COLUMNS)
      .eq("coach_id", coachId).in("status", ["propose", "confirme", "refuse"]).gte("starts_at", daysAgo(14))
      .order("starts_at", { ascending: true }),
    "Lecture des rendez-vous impossible",
  );
  return (rows as unknown as Row[]).map(toAppointment);
}

export interface AppointmentEvent {
  id: string;
  action: "propose" | "accepte" | "refuse" | "choisit" | "reserve" | "deplace" | "annule" | "passe";
  actor_id: string | null;
  old_starts_at: string | null;
  starts_at: string;
  created_at: string;
}

export async function getAppointmentHistory(id: string): Promise<AppointmentEvent[]> {
  return unwrapRows(
    await db().from("appointment_history").select("id, action, actor_id, old_starts_at, starts_at, created_at")
      .eq("appointment_id", id).order("created_at", { ascending: true }),
    "Lecture de l'historique impossible",
  ) as AppointmentEvent[];
}

/** Ce coach laisse-t-il ses athlètes choisir un créneau ? */
export async function isBookingOpen(coachId: string): Promise<boolean> {
  return unwrap(await db().rpc("appointment_booking_open", { p_coach: coachId }), "Lecture des disponibilités impossible") === true;
}

/** Heures libres : pour ce rendez-vous (sa durée, sa place rendue), sinon pour un nouveau. */
export async function getFreeSlots(target: { appointmentId: string } | { coachId: string }): Promise<Slot[]> {
  const args = "appointmentId" in target ? { p_appointment: target.appointmentId } : { p_coach: target.coachId };
  return unwrapRows(await db().rpc("appointment_slots", args), "Lecture des créneaux impossible");
}

export interface Conflict { starts_at: string; ends_at: string; status: string; who: string | null }

/** Ce que le coach connecté a déjà à cette heure. */
export async function getConflicts(startsAt: string, minutes: number, exclude: string | null): Promise<Conflict[]> {
  return unwrapRows(
    await db().rpc("appointment_conflicts", { p_starts_at: startsAt, p_minutes: minutes, p_exclude: exclude ?? undefined }),
    "Vérification du créneau impossible",
  );
}

// ── Disponibilités du coach ──────────────────────────────────────────────────

/** Plage d'un jour : 0 = lundi, heures « HH:MM » dans le fuseau du coach. */
export interface BookingHours { dow: number; start: string; end: string }

export interface BookingSettings {
  open: boolean;
  hours: BookingHours[];
  duration_min: number;
  buffer_min: number;
  min_notice_min: number;
  horizon_days: number;
  timezone: string;
  video_mode: VideoMode;
  video_url: string | null;
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  open: false, hours: [], duration_min: 45, buffer_min: 0, min_notice_min: 240, horizon_days: 14,
  timezone: "Europe/Paris", video_mode: "lien", video_url: null,
};

/** Réglages du coach ; `null` tant qu'il n'a rien enregistré (créneaux fermés). */
export async function getBookingSettings(coachId: string): Promise<BookingSettings | null> {
  const row = unwrap(
    await db().from("coach_booking_settings")
      .select("open, hours, duration_min, buffer_min, min_notice_min, horizon_days, timezone, video_mode, video_url")
      .eq("coach_id", coachId).maybeSingle(),
    "Lecture des disponibilités impossible",
  );
  return row as unknown as BookingSettings | null;
}

export async function saveBookingSettings(coachId: string, s: BookingSettings): Promise<void> {
  check(
    await db().from("coach_booking_settings").upsert(
      { ...s, hours: s.hours as unknown as Json, coach_id: coachId, updated_at: new Date().toISOString() },
      { onConflict: "coach_id" },
    ),
    "Enregistrement des disponibilités impossible",
  );
}

// ── Coach : proposer, modifier, annuler ──────────────────────────────────────

export interface AppointmentDraft {
  startsAt: string;
  minutes: number;
  title: string;
  videoMode: VideoMode;
  videoUrl: string | null;
  note: string | null;
}

export async function proposeAppointment(athleteId: string, d: AppointmentDraft, timezone: string, weekly: boolean): Promise<void> {
  check(
    await db().rpc("appointment_propose", {
      p_athlete: athleteId, p_starts_at: d.startsAt, p_minutes: d.minutes, p_title: d.title, p_timezone: timezone,
      p_video_mode: d.videoMode, p_video_url: d.videoUrl ?? undefined, p_note: d.note ?? undefined, p_weekly: weekly,
    }),
    "Proposition impossible",
  );
}

export async function updateAppointment(id: string, d: AppointmentDraft): Promise<void> {
  check(
    await db().rpc("appointment_update", {
      p_id: id, p_starts_at: d.startsAt, p_minutes: d.minutes, p_title: d.title,
      p_video_mode: d.videoMode, p_video_url: d.videoUrl ?? undefined, p_note: d.note ?? undefined,
    }),
    "Modification impossible",
  );
}

// ── Point hebdo : une répétition et ses réglages ─────────────────────────────

export interface WeeklySeries {
  id: string;
  athlete_id: string;
  title: string;
  /** Départ du rythme « YYYY-MM-DD », heure « HH:MM », dans `timezone`. */
  first_day: string;
  local_time: string;
  timezone: string;
  duration_min: number;
  interval_weeks: number;
  /** La proposition part ce nombre de jours avant. */
  lead_days: number;
  video_mode: VideoMode;
  video_url: string | null;
  note: string | null;
  /** Reprise « YYYY-MM-DD », « infinity » = jusqu'à nouvel ordre, `null` = pas de pause. */
  paused_until: string | null;
  /** Dernière date déjà proposée : la suite vient après. */
  last_day: string | null;
  /** Reprise de l'agenda du coach : jour et heure se changent là-bas. */
  from_calendar: boolean;
}

/** Points hebdo actifs que ce coach a posés, tous athlètes confondus. */
export async function getWeeklySeries(coachId: string): Promise<WeeklySeries[]> {
  const rows = unwrapRows(
    await db().from("appointment_series")
      .select("id, athlete_id, title, first_day, local_time, timezone, duration_min, interval_weeks, lead_days, video_mode, video_url, note, paused_until, calendar_event_id, dates:appointments(series_day)")
      .eq("coach_id", coachId).eq("active", true).order("created_at", { ascending: true })
      .order("series_day", { ascending: false, referencedTable: "dates" }).limit(1, { referencedTable: "dates" }),
    "Lecture des points hebdo impossible",
  );
  return rows.map(({ calendar_event_id, local_time, dates, ...s }) => ({
    ...s, last_day: dates?.[0]?.series_day ?? null, video_mode: s.video_mode as VideoMode, local_time: local_time.slice(0, 5), from_calendar: calendar_event_id !== null,
  }));
}

export type WeeklyDraft = Pick<WeeklySeries,
  "title" | "first_day" | "local_time" | "timezone" | "duration_min" | "interval_weeks" | "lead_days" | "video_mode" | "video_url" | "note">;

/** `id` nul : nouveau point hebdo. Les dates déjà proposées ne bougent jamais. */
export async function saveWeeklySeries(athleteId: string, id: string | null, d: WeeklyDraft): Promise<void> {
  check(
    await db().rpc("appointment_series_save", {
      // Le type généré ne sait pas qu'un argument SQL accepte NULL.
      p_series: id as string, p_athlete: athleteId, p_first_day: d.first_day, p_time: d.local_time, p_minutes: d.duration_min,
      p_weeks: d.interval_weeks, p_lead_days: d.lead_days, p_title: d.title, p_timezone: d.timezone,
      p_video_mode: d.video_mode, p_video_url: d.video_url ?? undefined, p_note: d.note ?? undefined,
    }),
    "Enregistrement du point hebdo impossible",
  );
}

/** Rend le nombre de dates sans accord qui viennent d'être annulées. */
export async function pauseWeeklySeries(id: string, resume: string | null): Promise<number> {
  return unwrap(await db().rpc("appointment_series_pause", { p_series: id, p_resume: resume ?? undefined }), "Mise en pause impossible") ?? 0;
}

export async function resumeWeeklySeries(id: string): Promise<void> {
  check(await db().rpc("appointment_series_resume", { p_series: id }), "Reprise impossible");
}

export async function stopSeries(seriesId: string): Promise<void> {
  check(await db().rpc("appointment_series_stop", { p_series: seriesId }), "Arrêt de la répétition impossible");
}

export async function cancelAppointment(id: string): Promise<void> {
  check(await db().rpc("appointment_cancel", { p_id: id }), "Annulation impossible");
}

// ── Athlète : répondre ───────────────────────────────────────────────────────

export async function acceptAppointment(id: string): Promise<void> {
  check(await db().rpc("appointment_accept", { p_id: id }), "Réponse impossible");
}

export async function declineAppointment(id: string, note: string | null): Promise<void> {
  check(await db().rpc("appointment_decline", { p_id: id, p_note: note ?? undefined }), "Réponse impossible");
}

/** Autre créneau choisi, ou rendez-vous déplacé : confirmé aussitôt. */
export async function pickSlot(id: string, startsAt: string): Promise<void> {
  check(await db().rpc("appointment_pick", { p_id: id, p_starts_at: startsAt }), "Réservation impossible");
}

export async function bookAppointment(coachId: string, startsAt: string): Promise<void> {
  check(await db().rpc("appointment_book", { p_coach: coachId, p_starts_at: startsAt }), "Réservation impossible");
}

/** Message à montrer pour un refus de la base. */
export function appointmentErrorMessage(e: unknown): string {
  switch (e instanceof ApiError ? e.code : undefined) {
    case "RDV01": return "Ce créneau vient d'être pris, choisis-en un autre.";
    case "RDV02": return "Ce rendez-vous a changé entre-temps. Regarde sa nouvelle version.";
    case "RDV03": return "Tu as déjà cinq rendez-vous à venir.";
    case "RDV04": return "Cette heure est déjà passée.";
    case "RDV06": return "Ce point vient de ton agenda : change le jour et l'heure dans Google Agenda.";
    default: return "Ça n'a pas marché. Vérifie ta connexion et réessaie.";
  }
}

export const isSlotTaken = (e: unknown): boolean => e instanceof ApiError && e.code === "RDV01";

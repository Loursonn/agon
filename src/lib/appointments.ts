import type { Appointment, AppointmentStatus, BookingHours, BookingSettings, Slot } from "@/api/appointments";
import { appointmentHour, appointmentWhen, appointmentWhenShort } from "@shared/domain/appointmentTime.ts";
import { C } from "@/lib/theme";
import { localISO } from "@/lib/date";

/**
 * Règles d'affichage des rendez-vous, communes au coach et à l'athlète.
 * Heures dans le fuseau de l'appareil.
 */

export { appointmentHour, appointmentWhen, appointmentWhenShort };

export const STATUS_VIEW: Record<AppointmentStatus, { label: string; color: string }> = {
  propose:  { label: "En attente", color: C.o },
  confirme: { label: "Confirmé", color: C.g },
  refuse:   { label: "À recaler", color: C.rouge },
  annule:   { label: "Annulé", color: C.tx3 },
  passe:    { label: "Passé", color: C.tx3 },
};

/** État réel à cet instant : le passage horaire du serveur peut avoir un peu de retard. */
export function liveStatus(a: Pick<Appointment, "status" | "ends_at">, now = Date.now()): AppointmentStatus {
  return (a.status === "propose" || a.status === "confirme") && Date.parse(a.ends_at) < now ? "passe" : a.status;
}

const active = (a: Appointment, now: number) => {
  const s = liveStatus(a, now);
  return s === "propose" || s === "confirme";
};

const RESCHEDULE_MS = 14 * 86_400_000;

/** Le prochain appel ; à défaut, le dernier refusé depuis deux semaines, encore à recaler. */
export function nextAppointment(list: Appointment[], now = Date.now()): Appointment | null {
  const byStart = [...list].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  return byStart.find((a) => active(a, now)) ?? byStart.filter((a) => a.status === "refuse" && Date.parse(a.starts_at) > now - RESCHEDULE_MS).pop() ?? null;
}

/** Prochain rendez-vous de chaque athlète. */
export function nextByAthlete(list: Appointment[], now = Date.now()): Map<string, Appointment> {
  const groups = new Map<string, Appointment[]>();
  for (const a of list) groups.set(a.athlete_id, [...(groups.get(a.athlete_id) ?? []), a]);
  const out = new Map<string, Appointment>();
  for (const [id, own] of groups) {
    const next = nextAppointment(own, now);
    if (next) out.set(id, next);
  }
  return out;
}

/** Propositions auxquelles l'athlète n'a pas répondu, la plus proche d'abord. */
export function pendingProposals(list: Appointment[], now = Date.now()): Appointment[] {
  return list
    .filter((a) => a.status === "propose" && Date.parse(a.starts_at) > now)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

/** Rendez-vous d'un jour « YYYY-MM-DD » de l'appareil. */
export function appointmentsOn(list: Appointment[], day: string): Appointment[] {
  return list.filter((a) => a.status !== "annule" && localISO(new Date(a.starts_at)) === day);
}

export const minutesOf = (a: Pick<Appointment, "starts_at" | "ends_at">): number =>
  Math.round((Date.parse(a.ends_at) - Date.parse(a.starts_at)) / 60_000);

/** Lien de l'appel : seulement tant qu'il n'est ni passé ni refusé. */
export const joinUrl = (a: Appointment): string | null => {
  const s = liveStatus(a);
  return a.video_mode !== "telephone" && a.video_url && (s === "propose" || s === "confirme") ? a.video_url : null;
};

/** Durées proposées, plus celle déjà enregistrée si elle sort de la liste. */
export const durationOptions = (current: number): { value: number; label: string }[] =>
  [...new Set([15, 20, 30, 45, 60, 90, current])].sort((a, b) => a - b).map((m) => ({ value: m, label: `${m} min` }));

/** Jour et heure saisis sur cet appareil → instant. `null` si la saisie est incomplète. */
export function toInstant(day: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${day}T${time}:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Instant → « HH:MM » de l'appareil, pour un champ heure. */
export function timeInput(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Créneaux rangés par jour de l'appareil, dans l'ordre. */
export function slotsByDay(slots: Slot[]): { day: string; slots: Slot[] }[] {
  const days = new Map<string, Slot[]>();
  for (const s of slots) {
    const day = localISO(new Date(s.starts_at));
    days.set(day, [...(days.get(day) ?? []), s]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, slots: list }));
}

export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Paris";
  } catch {
    return "Europe/Paris";
  }
}

/** Lien de visio collé par le coach : https seulement. `null` = vide ou refusé. */
export function normalizeVideoUrl(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  try {
    const url = new URL(/^[a-z]+:/i.test(v) ? v : `https://${v}`);
    return url.protocol === "https:" && url.hostname.includes(".") ? url.toString() : null;
  } catch {
    return null;
  }
}

export const DAY_NAMES = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

/** Première erreur des disponibilités, ou `null`. */
export function bookingSettingsError(s: BookingSettings): string | null {
  for (let dow = 0; dow < 7; dow++) {
    const day = s.hours.filter((h) => h.dow === dow).sort((a, b) => a.start.localeCompare(b.start));
    for (const [i, h] of day.entries()) {
      if (!h.start || !h.end || h.start >= h.end) return `${DAY_NAMES[dow]} : la fin doit être après le début.`;
      if (i > 0 && h.start < day[i - 1].end) return `${DAY_NAMES[dow]} : deux plages se chevauchent.`;
    }
  }
  if (s.open && s.hours.length === 0) return "Ajoute au moins une plage pour ouvrir tes créneaux.";
  return null;
}

/** « Vendredi 16:00 - 20:00 » par plage, dans l'ordre de la semaine. */
export const sortHours = (hours: BookingHours[]): BookingHours[] =>
  [...hours].sort((a, b) => a.dow - b.dow || a.start.localeCompare(b.start));

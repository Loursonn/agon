import { MONTHS_FR } from "@/features/athlete/components/program/programConstants";
import type { WeekDay, WeekSession } from "@/features/shared/hooks/useActivePlan";
import { isUnansweredStatus, sessionDisplayStatus, type SessionDisplayStatus } from "@/lib/sessionStatus";

// ── Helpers ───────────────────────────────────────────────────────────────────

export function haptic() { if (navigator.vibrate) navigator.vibrate(10); }
export function fmtShort(iso: string): string {
  const d = new Date(iso + "T12:00:00");
  return `${d.getDate()} ${MONTHS_FR[d.getMonth()]}`;
}
// ── Helpers ───────────────────────────────────────────────────────────────────

export function isoFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
// ── Reschedule drawer ─────────────────────────────────────────────────────────

/**
 * Statut d'une séance de la semaine. Une copie hors ligne écrite par une version
 * d'avant le 22/12 n'a pas `state` : on lit alors le statut et la date. La page
 * s'affiche, puis la relecture en ligne remet la donnée complète.
 */
export function weekSessionStatus(s: WeekSession, today: string): SessionDisplayStatus {
  const state = (s.state as WeekSession["state"] | undefined) ?? { kind: s.kind, status: s.status, date: s.scheduledDate };
  return sessionDisplayStatus(state, today);
}

/** Séance ratée : jour passé sans la faire (« Manquée » ou « À confirmer »). */
export function isMissedWeekSession(s: WeekSession, today: string): boolean {
  return isUnansweredStatus(weekSessionStatus(s, today));
}
export function localMonday(): string {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

/** Lundi (YYYY-MM-DD) de la semaine d'un jour ; jamais avant `floorMonday`
 *  (une séance passée se déplace depuis la semaine en cours). */
export function mondayOfDay(day: string, floorMonday: string): string {
  const d = new Date(day + "T12:00:00");
  if (Number.isNaN(d.getTime())) return floorMonday;
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const mon = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  return mon < floorMonday ? floorMonday : mon;
}

export function weekLabel(offset: number): string {
  if (offset === 0)  return "Cette semaine";
  if (offset === 1)  return "Semaine prochaine";
  if (offset === -1) return "Semaine dernière";
  return offset > 0 ? `Dans ${offset} semaines` : `Il y a ${-offset} semaines`;
}

export function weekRangeLabel(days: WeekDay[]): string {
  if (!days.length) return "";
  return `${fmtShort(days[0].date)} → ${fmtShort(days[days.length - 1].date)}`;
}

import { addDays, type IsoDay } from "@shared/domain/dates";

/**
 * « Ma semaine type » : ce que l'athlète déclare pour chaque jour de la semaine
 * (table `athlete_week_days`). Un jour sans ligne n'est pas renseigné : il ne
 * s'affiche ni disponible, ni indisponible.
 *
 * Une indisponibilité récurrente n'excuse pas une séance manquée (choix d'Hugo,
 * 28/12/2026) : seuls les événements datés (`athlete_life_events`) excusent.
 */

export type WeekMoment = "matin" | "midi" | "soir";

export interface WeekTemplateDay {
  athlete_id: string;
  /** 0 = lundi … 6 = dimanche */
  dow: number;
  available: boolean;
  /** null = peu importe */
  moment: WeekMoment | null;
  /** Durée maximum (120 = 2 h et plus) ; null = non précisée. */
  max_minutes: number | null;
  note: string | null;
}

export type WeekDayPatch = Partial<Pick<WeekTemplateDay, "available" | "moment" | "max_minutes" | "note">>;

export const WEEK_DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;

export const MOMENTS: { value: WeekMoment | null; label: string }[] = [
  { value: "matin", label: "Matin" },
  { value: "midi", label: "Midi" },
  { value: "soir", label: "Soir" },
  { value: null, label: "Peu importe" },
];

/** Durées proposées (minutes) ; la dernière veut dire « 2 h et plus ». */
export const DURATIONS = [30, 45, 60, 90, 120] as const;

export function durationLabel(min: number): string {
  if (min >= 120) return "2 h et +";
  if (min < 60) return `${min} min`;
  const rest = min % 60;
  return rest ? `${Math.floor(min / 60)} h ${String(rest).padStart(2, "0")}` : `${min / 60} h`;
}

/** « Indispo chaque semaine », « Dispo 1 h 30 · matin », « Dispo ». */
export function weekDaySummary(d: Pick<WeekTemplateDay, "available" | "moment" | "max_minutes">): string {
  if (!d.available) return "Indispo chaque semaine";
  const head = d.max_minutes ? `Dispo ${durationLabel(d.max_minutes)}` : "Dispo";
  return d.moment ? `${head} · ${d.moment}` : head;
}

/** 0 = lundi … 6 = dimanche */
export function dowOf(day: IsoDay): number {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
}

/**
 * Semaine type appliquée à une date. `null` si le jour n'est pas renseigné, ou
 * avant la semaine en cours : on n'a que la semaine type d'aujourd'hui, elle ne
 * dit rien des semaines passées.
 */
export function templateDayOn(rows: readonly WeekTemplateDay[] | undefined, day: IsoDay, today: IsoDay): WeekTemplateDay | null {
  if (!rows?.length || day < addDays(today, -dowOf(today))) return null;
  const dow = dowOf(day);
  return rows.find((r) => r.dow === dow) ?? null;
}

/** Avertissement avant de programmer ce jour-là ; `null` si rien à signaler. */
export function unavailableNotice(d: WeekTemplateDay | null): string | null {
  if (!d || d.available) return null;
  return `L'athlète est indisponible chaque ${WEEK_DAYS[d.dow].toLowerCase()}${d.note ? ` (${d.note})` : ""}.`;
}

/** Jour complété par une saisie ; un jour indisponible n'a ni moment ni durée (contrainte en base). */
export function patchWeekDay(
  current: WeekTemplateDay | undefined,
  base: { athlete_id: string; dow: number },
  patch: WeekDayPatch,
): WeekTemplateDay {
  const next = { available: true, moment: null, max_minutes: null, note: null, ...current, ...patch, ...base };
  const note = next.note?.trim() || null;
  return next.available
    ? { ...base, available: true, moment: next.moment, max_minutes: next.max_minutes, note }
    : { ...base, available: false, moment: null, max_minutes: null, note };
}

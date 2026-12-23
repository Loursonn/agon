import { addDays, localIsoDay, type IsoDay } from "@shared/domain/dates";
import { mondayOf } from "@/lib/trainingLoadWeek";

/**
 * « Bilan de la semaine » validé par le coach (accueil coach) : la semaine
 * écoulée. Le coach la valide la veille de la suivante (Hugo, 13/12) : dès le
 * dimanche, c'est la semaine qui se termine ; du lundi au samedi, la précédente.
 */
export function reviewedWeek(today: IsoDay = localIsoDay()): IsoDay {
  const monday = mondayOf(today);
  return today === addDays(monday, 6) ? monday : addDays(monday, -7);
}

/**
 * Le bilan d'une semaine se fait dès le dimanche (voir `reviewedWeek`) : avant,
 * la semaine n'est pas finie (en cours du lundi au samedi, ou à venir).
 */
export function isWeekReviewable(week: IsoDay, today: IsoDay = localIsoDay()): boolean {
  return today >= addDays(mondayOf(week), 6);
}

/** Écart en semaines entre `week` et la semaine de `today` (négatif = passé). */
export function weekOffsetFromToday(week: IsoDay, today: IsoDay = localIsoDay()): number {
  const ms = new Date(mondayOf(week) + "T12:00:00").getTime() - new Date(mondayOf(today) + "T12:00:00").getTime();
  return Math.round(ms / (7 * 86400000));
}

/** Semaine la plus récente qu'on peut choisir : la semaine en cours. */
export function latestReviewableWeek(today: IsoDay = localIsoDay()): IsoDay {
  return mondayOf(today);
}

/** Semaine d'avant (-1) ou d'après (+1), jamais après la semaine en cours. */
export function stepReviewedWeek(week: IsoDay, delta: -1 | 1, today: IsoDay = localIsoDay()): IsoDay {
  const next = addDays(mondayOf(week), 7 * delta);
  const max = latestReviewableWeek(today);
  return next > max ? max : next;
}

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** « 7 → 13 déc. », « 30 nov. → 6 déc. ». */
export function weekRangeLabel(week: IsoDay): string {
  const end = addDays(week, 6);
  const day = (d: IsoDay) => Number(d.slice(8, 10));
  const month = (d: IsoDay) => MONTHS[Number(d.slice(5, 7)) - 1] ?? "";
  return month(week) === month(end)
    ? `${day(week)} → ${day(end)} ${month(end)}`
    : `${day(week)} ${month(week)} → ${day(end)} ${month(end)}`;
}

export interface WeekValidationRow {
  athleteId: string;
  name: string;
  validatedAt: string | null;
}

/** Un athlète par ligne : « à valider » d'abord, puis par nom. */
export function weekValidationRows(
  athletes: readonly { id: string; name: string }[],
  validations: readonly { athlete_id: string; validated_at: string | null }[],
): WeekValidationRow[] {
  const at = new Map(validations.map((v) => [v.athlete_id, v.validated_at]));
  return athletes
    .map((a) => ({ athleteId: a.id, name: a.name, validatedAt: at.get(a.id) ?? null }))
    .sort((x, y) => Number(x.validatedAt != null) - Number(y.validatedAt != null) || x.name.localeCompare(y.name, "fr"));
}

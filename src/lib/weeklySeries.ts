import { addDays } from "@shared/domain/dates.ts";
import type { BookingHours, WeeklySeries } from "@/api/appointments";

/** Rythme d'un point hebdo. Jours « YYYY-MM-DD », calculés sans fuseau. */

const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
const dowOf = (day: string): number => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
const NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

type Rhythm = Pick<WeeklySeries, "first_day" | "interval_weeks">;

/** Première date du rythme strictement après `after`. Même règle que `_series_next_day` en base. */
export function nextSeriesDay({ first_day, interval_weeks }: Rhythm, after: string): string {
  if (after < first_day) return first_day;
  const step = 7 * interval_weeks;
  return addDays(first_day, (Math.floor((dayNumber(after) - dayNumber(first_day)) / step) + 1) * step);
}

export type PauseState = { until: string | null } | null;

/** En pause aujourd'hui ? `until` nul = jusqu'à nouvel ordre. */
export function pauseState(s: Pick<WeeklySeries, "paused_until">, today: string): PauseState {
  if (!s.paused_until) return null;
  if (s.paused_until === "infinity") return { until: null };
  return s.paused_until > today ? { until: s.paused_until } : null;
}

/** « 10 h », « 10 h 30 ». */
const hourText = (time: string): string => {
  const [h, m] = time.split(":");
  return `${Number(h)}\u00a0h${m === "00" ? "" : `\u00a0${m}`}`;
};

export const frequencyText = (weeks: number): string => (weeks === 1 ? "Chaque semaine" : `Toutes les ${weeks} semaines`);

/** « Chaque samedi, 10 h », « Un samedi sur 2, 10 h ». */
export function rhythmText(s: Rhythm & Pick<WeeklySeries, "local_time">): string {
  const day = NAMES[dowOf(s.first_day)];
  return `${s.interval_weeks === 1 ? `Chaque ${day}` : `Un ${day} sur ${s.interval_weeks}`}, ${hourText(s.local_time)}`;
}

/** « 9 janvier ». */
export const dayText = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

/** Point de départ d'un nouveau point hebdo : premier jour ouvert du coach après aujourd'hui, sinon demain. */
export function firstOpenSlot(hours: BookingHours[], today: string): { day: string; time: string } {
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    const start = hours.filter((h) => h.dow === dowOf(day)).map((h) => h.start).sort()[0];
    if (start) return { day, time: start };
  }
  return { day: addDays(today, 1), time: "18:00" };
}

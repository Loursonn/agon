import type { HealthDay } from "@/api/health";
import type { HourMinute, WellnessHistory } from "@shared/domain/wellness";
import { addDays, type IsoDay } from "@shared/domain/dates";

/**
 * Onglet Santé sur une période (Jour · 7 j · 28 j · 3 mois côté coach) : nuits (montre ou
 * déclarées dans le wellness) et moyennes. Pur, testé.
 */

export type SantePeriod = "day" | "7" | "28" | "90" | "cycle";

/** Nombre de jours d'une période (« Jour » = le jour seul ; « cycle » : voir `useSanteRange`, 28 par défaut). */
export const periodDays = (p: SantePeriod): number => (p === "90" ? 90 : p === "28" || p === "cycle" ? 28 : p === "7" ? 7 : 1);

/** Les `n` jours jusqu'à `day` compris, du plus ancien au plus récent. */
export const lastDays = (day: IsoDay, n: number): IsoDay[] => Array.from({ length: n }, (_, i) => addDays(day, i - n + 1));

export interface Night {
  /** Jour du réveil. */
  day: IsoDay;
  /** Coucher et lever en minutes après 18 h la veille (23 h 30 → 330, 7 h → 780). */
  bed: number | null;
  wake: number | null;
  /** Durée dormie en minutes. */
  durMin: number | null;
  /** Qualité déclarée 1-5 (wellness), null pour la montre. */
  quality: number | null;
}

/** Heure → minutes après 18 h la veille (une heure avant 18 h est le lendemain). */
export function clockToNight(h: number, m: number): number {
  const t = h * 60 + m - 18 * 60;
  return t < 0 ? t + 24 * 60 : t;
}

/** Minutes après 18 h → « 23:30 ». */
export function nightToClock(t: number): string {
  const x = ((Math.round(t) + 18 * 60) % (24 * 60) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
}

const isoToNight = (iso: string | null): number | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : clockToNight(d.getHours(), d.getMinutes());
};
const hmToNight = (x: HourMinute | null): number | null => (x ? clockToNight(x.h, x.m) : null);

/** Nuits mesurées par la montre (Garmin avant COROS), une par jour de la période. */
export function watchNights(health: readonly HealthDay[], days: readonly IsoDay[]): Night[] {
  return days.map((day) => {
    const d = health.filter((h) => h.day === day).sort((a) => (a.source === "garmin" ? -1 : 1))[0];
    return { day, bed: isoToNight(d?.sleepStartAt ?? null), wake: isoToNight(d?.sleepEndAt ?? null), durMin: d?.sleepTotalMin ?? null, quality: null };
  });
}

/** Nuits déclarées dans le wellness (coucher, réveil, durée, qualité du sommeil). */
export function declaredNights(wh: WellnessHistory | null | undefined, days: readonly IsoDay[]): Night[] {
  return days.map((day) => {
    const e = wh?.[day] ?? null;
    const bed = hmToNight(e?.sleep.bedtime ?? null);
    const wake = hmToNight(e?.sleep.wake ?? null);
    const dur = e?.sleep.hours != null ? e.sleep.hours * 60 : bed != null && wake != null && wake > bed ? wake - bed : null;
    return { day, bed, wake, durMin: dur, quality: e?.items.sommeil ?? null };
  });
}

export const mean = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: readonly number[]): number | null => {
  const m = mean(xs);
  return m == null || xs.length < 2 ? null : Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
};
const nums = (xs: ReadonlyArray<number | null | undefined>): number[] => xs.filter((x): x is number => x != null && Number.isFinite(x));

export interface NightStats {
  /** Nuits renseignées (au moins une donnée). */
  count: number;
  bed: number | null;
  wake: number | null;
  durMin: number | null;
  quality: number | null;
  /** Écart type de l'heure de coucher, en minutes (régularité), null sous 2 nuits. */
  bedSpread: number | null;
}

export function nightStats(nights: readonly Night[]): NightStats {
  const beds = nums(nights.map((n) => n.bed));
  return {
    count: nights.filter((n) => n.bed != null || n.wake != null || n.durMin != null || n.quality != null).length,
    bed: mean(beds),
    wake: mean(nums(nights.map((n) => n.wake))),
    durMin: mean(nums(nights.map((n) => n.durMin))),
    quality: mean(nums(nights.map((n) => n.quality))),
    bedSpread: sd(beds),
  };
}

/** Moyenne d'une valeur par jour sur la période (jours sans valeur ignorés). */
export function periodMean<T>(byDay: (d: IsoDay) => T | null | undefined, pick: (x: T) => number | null | undefined, days: readonly IsoDay[]): { mean: number | null; count: number } {
  const xs = nums(days.map((d) => { const x = byDay(d); return x == null ? null : pick(x); }));
  return { mean: mean(xs), count: xs.length };
}

import { addDays, type IsoDay } from "@shared/domain/dates";
import { WEEK_SPORT_COLOR, sportRowLabel, sportRows, type CarriedView, type SportShare } from "./sports";
import type { WeekSummary } from "./index";

/**
 * Contenu de l'image « Ma semaine » à partager (story 9:16 ou post 4:5).
 * Uniquement le réalisé ; une mesure absente n'apparaît pas (jamais « 0 km »).
 * Le dessin lui-même (canvas) vit côté composant.
 */

/**
 * Couleurs de l'image (charte : obsidienne, or vif). En hexadécimal : le canvas
 * ne lit pas les variables CSS.
 */
export const SHARE_PALETTE = { bg: "#0E0C0A", glow: "#2a2219", or: "#FFC933", text: "#FFFFFF" } as const;

export type ShareFormat = "story" | "post";
export const SHARE_SIZE: Record<ShareFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  post: { w: 1080, h: 1350 },
};

export interface ShareChip {
  /** « Course », « Sports portés »… */
  label: string;
  /** « 3 h 20 ». */
  time: string;
  /** « 33,4 km », null quand la distance n'a pas de sens (muscu, portés regroupés). */
  km: string | null;
  color: string;
  /** Pour le donut de répartition. */
  minutes: number;
}

export interface ShareStat {
  /** « SÉANCES », « RPE MOYEN ». */
  label: string;
  value: string;
}

export interface ShareCardData {
  /** « MA SEMAINE ». */
  label: string;
  /** « 7 → 13 DÉC. ». */
  dates: string;
  /** Total réalisé, en très gros : « 7H30 », ou « 5 SÉANCES » sans aucune durée connue. */
  big: string;
  /** Chiffres secondaires à droite du total (séances, RPE…), sans ce que `big` dit déjà. */
  stats: ShareStat[];
  /** Une ligne par sport (ou « Sports portés » regroupés), au plus `MAX_ROWS`. */
  chips: ShareChip[];
  /** Nombre de sports pratiqués (au centre du donut), « Autres » compris. */
  sportCount: number;
}

/** Au-delà, les plus petits sports passent dans « Autres » : la légende reste lisible. */
export const MAX_ROWS = 6;

const km = (v: number) => String(v).replace(".", ",");
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

export function shareChips(sports: readonly SportShare[] | undefined, view: CarriedView = "detail"): ShareChip[] {
  const rows = sportRows(sports, view);
  const chips: ShareChip[] = rows.map((r) => ({
    label: sportRowLabel(r.family),
    time: tileDuration(r.minutes),
    km: r.km != null ? `${km(r.km)} km` : null,
    color: WEEK_SPORT_COLOR[r.family],
    minutes: r.minutes,
  }));
  if (chips.length <= MAX_ROWS) return chips;
  const kept = chips.slice(0, MAX_ROWS - 1);
  const minutes = chips.slice(MAX_ROWS - 1).reduce((a, c) => a + c.minutes, 0);
  return [...kept, { label: "Autres", time: tileDuration(minutes), km: null, color: WEEK_SPORT_COLOR.autre, minutes }];
}

export function shareCardData(summary: WeekSummary, view: CarriedView = "detail"): ShareCardData {
  const done = summary.sessions.done;
  const hasTime = summary.durationMin != null && summary.durationMin > 0;
  const stats: ShareStat[] = [];
  if (hasTime && done > 0) stats.push({ label: done > 1 ? "SÉANCES" : "SÉANCE", value: String(done) });
  if (summary.rpeAvg != null) stats.push({ label: "RPE MOYEN", value: km(summary.rpeAvg) });
  // Bilans d'avant le temps par sport : la distance reste visible.
  if (!summary.sports?.length) {
    const run = summary.runKm === undefined ? summary.distanceKm : summary.runKm;
    if (run != null && run > 0) stats.push({ label: "DISTANCE", value: `${km(run)} km` });
  }
  return {
    label: "MA SEMAINE",
    dates: shareWeekLabel(summary.weekStart),
    big: hasTime ? bigDuration(summary.durationMin!) : plural(done, "séance").toUpperCase(),
    stats,
    chips: shareChips(summary.sports, view),
    sportCount: sportRows(summary.sports, "detail").length,
  };
}

const MONTHS = ["JANV.", "FÉVR.", "MARS", "AVR.", "MAI", "JUIN", "JUIL.", "AOÛT", "SEPT.", "OCT.", "NOV.", "DÉC."];
const dayNum = (d: IsoDay) => Number(d.slice(8, 10));
const month = (d: IsoDay) => MONTHS[Number(d.slice(5, 7)) - 1] ?? "";

/** « 7 → 13 DÉC. », « 30 NOV. → 6 DÉC. ». */
export function shareWeekLabel(weekStart: IsoDay): string {
  const end = addDays(weekStart, 6);
  return month(weekStart) === month(end)
    ? `${dayNum(weekStart)} → ${dayNum(end)} ${month(end)}`
    : `${dayNum(weekStart)} ${month(weekStart)} → ${dayNum(end)} ${month(end)}`;
}

/** « 7H30 », « 2H », « 45 MIN ». */
export function bigDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} MIN`;
  return m === 0 ? `${h}H` : `${h}H${String(m).padStart(2, "0")}`;
}

/** « 4 h 30 », « 45 min ». */
export function tileDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

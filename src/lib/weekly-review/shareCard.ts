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
  /** « 3 h 20 · 33,4 km » (km seulement quand la distance a un sens). */
  value: string;
  color: string;
}

export interface ShareCardData {
  /** « MA SEMAINE · 7 → 13 DÉC. » */
  label: string;
  /** Total réalisé, mis en gras : « 7H30 », ou « 5 SÉANCES » sans aucune durée connue. */
  big: string;
  /** Suite de la ligne : « 6 séances · RPE 6,4 » (sans ce que `big` dit déjà). */
  rest: string;
  /** Une case par sport (ou « Sports portés » regroupés), retour à la ligne au dessin. */
  chips: ShareChip[];
}

const km = (v: number) => String(v).replace(".", ",");
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? "s" : ""}`;

export function shareChips(sports: readonly SportShare[] | undefined, view: CarriedView = "detail"): ShareChip[] {
  return sportRows(sports, view).map((r) => ({
    label: sportRowLabel(r.family),
    value: r.km != null ? `${tileDuration(r.minutes)} · ${km(r.km)} km` : tileDuration(r.minutes),
    color: WEEK_SPORT_COLOR[r.family],
  }));
}

export function shareCardData(summary: WeekSummary, view: CarriedView = "detail"): ShareCardData {
  const done = summary.sessions.done;
  const hasTime = summary.durationMin != null && summary.durationMin > 0;
  const rest: string[] = [];
  if (hasTime && done > 0) rest.push(plural(done, "séance"));
  if (summary.rpeAvg != null) rest.push(`RPE ${km(summary.rpeAvg)}`);
  // Bilans d'avant le temps par sport : la distance de course reste visible.
  if (!summary.sports?.length) {
    const run = summary.runKm === undefined ? summary.distanceKm : summary.runKm;
    if (run != null && run > 0) rest.push(`${km(run)} km`);
  }
  return {
    label: `MA SEMAINE · ${shareWeekLabel(summary.weekStart)}`,
    big: hasTime ? bigDuration(summary.durationMin!) : plural(done, "séance").toUpperCase(),
    rest: rest.join(" · "),
    chips: shareChips(summary.sports, view),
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

/**
 * Km de course prévus (« prévisionnel ») : ce que le coach a programmé, à côté
 * du volume réalisé (demande d'Hugo, 29/11/2026).
 *
 * Pour chaque étape d'une séance énergie de course :
 *  - une distance → cette distance ;
 *  - une durée → durée × vitesse de la cible : allure, % VMA / VC (références
 *    de l'athlète), ou zone FC convertie en vitesse de sa zone comme la charge
 *    YOXX (Z1 = 90 % S1, Z2 = S1, Z3 = VC) ;
 *  - échauffement / récup / retour au calme sans cible → vitesse de la zone 1 ;
 *  - repos → 0 km.
 * Une étape sans vitesse connue (effort sans cible, bouton tour, calories, % VMA
 * sans VMA…) n'invente pas de km : la séance est marquée « sans allure ».
 *
 * Pur, sans dépendance : front (`@shared/domain/plannedRunKm`) et Edge Functions.
 */
import type { IsoDay } from "./dates.ts";
import { targetSpeedKmh, targetZone, zoneSpeedKmh, type PlanContext, type PlanStepForLoad } from "./trainingLoad.ts";

/** Ce qu'il faut pour convertir une cible en vitesse (sous-ensemble de `PlanContext`). */
export type RunPlanContext = Omit<PlanContext, "mixed">;

export interface StepsKm {
  /** Km chiffrés (étapes sans vitesse exclues). */
  km: number;
  /** Toutes les étapes de course ont pu être chiffrées. */
  complete: boolean;
}

const EASY_ROLES = new Set(["warmup", "recovery", "cooldown"]);
const HR_TARGETS = new Set(["hr_zone", "hr_bpm", "hr_pct"]);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Vitesse (km/h) d'une étape en durée, `null` si aucune n'est connue. */
function stepSpeedKmh(s: PlanStepForLoad, ctx: PlanContext): number | null {
  const t = s.target;
  if (t && (t.kind === "pace" || t.kind === "pace_test_pct")) return targetSpeedKmh(t, ctx);
  if (t && HR_TARGETS.has(t.kind)) {
    const z = targetZone(t, ctx);
    return z !== null ? zoneSpeedKmh(z, ctx) : null;
  }
  if (EASY_ROLES.has(s.role ?? "")) return zoneSpeedKmh(1, ctx);
  return null;
}

/**
 * Km prévus d'une liste d'étapes (format `EnergyStep[]`). `null` si la liste
 * est vide ou ne contient aucune étape de course.
 */
export function plannedStepsKm(steps: readonly PlanStepForLoad[] | null | undefined, refs: RunPlanContext): StepsKm | null {
  if (!steps || steps.length === 0) return null;
  const ctx: PlanContext = { ...refs, mixed: false };
  let m = 0;
  let any = false;
  let complete = true;

  const leaf = (s: PlanStepForLoad, times: number) => {
    const d = s.duration;
    const v = num(d?.value);
    if (d?.kind === "distance" && v !== null && v > 0) {
      m += v * times;
      any = true;
      return;
    }
    // Exercice (renfo, gainage…) sans distance : hors course.
    if (s.type === "exercise") return;
    if (s.role === "rest") {
      any = true;
      return;
    }
    if (d?.kind === "time" && v !== null && v > 0) {
      any = true;
      const kmh = stepSpeedKmh(s, ctx);
      if (kmh !== null && kmh > 0) m += (v / 3600) * kmh * 1000 * times;
      else complete = false;
      return;
    }
    // Bouton tour, calories, durée absente : pas de distance devinable.
    any = true;
    complete = false;
  };

  const visit = (list: readonly PlanStepForLoad[], times: number) => {
    for (const s of list) {
      if (s.type === "group") {
        const rep = Math.max(1, Math.round(s.repeat ?? 1));
        visit(s.children ?? [], times * rep);
        // Récup entre les répétitions : (rep − 1) fois, comme `expandIntervals`.
        if (s.rest_between && rep > 1) leaf(s.rest_between, times * (rep - 1));
        continue;
      }
      leaf(s, times);
    }
  };
  visit(steps, 1);
  return any ? { km: m / 1000, complete } : null;
}

// ── Séances et semaine ───────────────────────────────────────────────────────

/** Types de séance énergie qui sont de la course (cf. `isPlannedRun`). */
const RUNNING_SESSION_KINDS = new Set(["vo2", "tempo", "seuil", "footing", "fartlek"]);

export interface PlannedRunInput {
  id: string;
  day: IsoDay;
  status: string | null;
  sessionKind: string | null;
  /** `energy_sessions.modality` : course par défaut. */
  modality: string | null;
  intervals: PlanStepForLoad[] | null;
  /** `energy_sessions.total_distance_m`, repli pour une séance sans étapes. */
  totalDistanceM: number | null;
}

/**
 * Séance programmée comptée dans le prévisionnel : sport « course » (ou non
 * renseigné), type de course (VMA, tempo, seuil, footing, fartlek) ou sport
 * explicitement « course ». Spécifique (HYROX, MetCon…) et séance passée
 * (« skipped ») exclues. C'est le plan du coach : la déclaration de l'athlète
 * en fin de séance ne compte pas.
 */
export function isPlannedRunSession(p: Pick<PlannedRunInput, "status" | "sessionKind" | "modality">): boolean {
  if (p.status === "skipped") return false;
  if (p.sessionKind === "specifique") return false;
  if (p.modality && p.modality !== "course") return false;
  return (!!p.sessionKind && RUNNING_SESSION_KINDS.has(p.sessionKind)) || p.modality === "course";
}

export interface PlannedRun {
  id: string;
  day: IsoDay;
  /** Km chiffrés de la séance (0 si rien n'est chiffrable). */
  km: number;
  /** Faux : au moins une étape sans allure, ses km ne sont pas comptés. */
  complete: boolean;
}

/** Séances de course prévues et leurs km. */
export function plannedRuns(rows: readonly PlannedRunInput[], refs: RunPlanContext): PlannedRun[] {
  const out: PlannedRun[] = [];
  for (const r of rows) {
    if (!isPlannedRunSession(r)) continue;
    const steps = plannedStepsKm(r.intervals, refs);
    if (steps) out.push({ id: r.id, day: r.day, km: steps.km, complete: steps.complete });
    else if (r.totalDistanceM != null && r.totalDistanceM > 0) out.push({ id: r.id, day: r.day, km: r.totalDistanceM / 1000, complete: true });
    else out.push({ id: r.id, day: r.day, km: 0, complete: false });
  }
  return out;
}

export interface PlannedKmSummary {
  /** Km prévus chiffrés, arrondis au dixième ; `null` si rien n'est chiffrable. */
  km: number | null;
  /** Séances de course prévues sur la plage. */
  sessions: number;
  /** Dont séances avec au moins une étape sans allure. */
  missing: number;
}

/** Prévisionnel entre deux jours inclus. */
export function plannedKmBetween(runs: readonly PlannedRun[], from: IsoDay, to: IsoDay): PlannedKmSummary {
  const inRange = runs.filter((r) => r.day >= from && r.day <= to);
  const km = inRange.reduce((a, r) => a + r.km, 0);
  return {
    km: km > 0 ? Math.round(km * 10) / 10 : null,
    sessions: inRange.length,
    missing: inRange.filter((r) => !r.complete).length,
  };
}

export interface PlannedKmText {
  /** « 32 km prévus » (« — km prévus » si rien n'est chiffrable). Affiché après le réalisé : « 18,4 / 32 km prévus ». */
  total: string;
  /** « dont 1 séance sans allure », `null` si tout est chiffré. */
  note: string | null;
}

/** Textes du prévisionnel, `null` sans séance de course prévue (rien à afficher). */
export function plannedKmText(s: PlannedKmSummary): PlannedKmText | null {
  if (s.sessions === 0) return null;
  const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return {
    total: `${s.km != null ? fmt(s.km) : "—"} km prévus`,
    note: s.missing > 0 ? `dont ${s.missing} séance${s.missing > 1 ? "s" : ""} sans allure` : null,
  };
}

/**
 * Ce que le calcul doit lire en plus des étapes : la vitesse critique (zones
 * FC, échauffement sans cible) et les bornes de zones (cible en bpm ou % FCmax).
 * Évite de lire la VC (séries de montre, coûteuses) quand tout est en allure.
 */
export function runPlanNeeds(rows: readonly PlannedRunInput[]): { speeds: boolean; bounds: boolean } {
  let speeds = false;
  let bounds = false;
  const visit = (list: readonly PlanStepForLoad[]) => {
    for (const s of list) {
      if (s.type === "group") {
        visit(s.children ?? []);
        if (s.rest_between) visit([s.rest_between]);
        continue;
      }
      if (s.duration?.kind !== "time" || s.type === "exercise") continue;
      const k = s.target?.kind;
      if (k && HR_TARGETS.has(k)) {
        speeds = true;
        if (k !== "hr_zone") bounds = true;
      } else if ((!k || k === "none" || k === "text") && EASY_ROLES.has(s.role ?? "")) speeds = true;
    }
  };
  for (const r of rows) if (isPlannedRunSession(r) && r.intervals) visit(r.intervals);
  return { speeds, bounds };
}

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
 *  - repos → 0 km ;
 *  - bloc sur un autre équipement (vélo, rameur, SkiErg…) → hors course, ignoré.
 *
 * Sans vitesse exacte, les km sont ESTIMÉS (affichés « ≈ », choix d'Hugo du
 * 29/11/2026) à partir de l'intensité disponible, dans cet ordre :
 *  1. RPE écrit dans la note du bloc, sa cible texte ou la consigne du groupe
 *     (« RPE 2-3 » → zone 2) ;
 *  2. mot-clé dans ces textes (« footing », « EF », « tempo », « seuil »…) ;
 *  3. cible FC sans vitesse critique (zone 1 à 5, % FCmax) ;
 *  4. % VMA / VC sans référence : VMA par défaut ;
 *  5. échauffement, récup, retour au calme → EF ;
 *  6. type de séance (footing → zone 2, tempo → tempo, seuil → SV1,
 *     fartlek → tempo, VMA → VO2max).
 * L'allure retenue est l'une des 7 allures nommées de l'athlète
 * (`namedPaces.ts`, milieu de sa fourchette), sinon celle d'un coureur loisir
 * (`DEFAULT_PACE_KMH`). Seules les étapes sans durée (bouton tour, calories)
 * restent « sans allure ».
 *
 * Pur, sans dépendance : front (`@shared/domain/plannedRunKm`) et Edge Functions.
 */
import type { IsoDay } from "./dates.ts";
import { fiveZoneBounds } from "./hrZones.ts";
import { isNamedPaceKey, namedPaceInputsFromRefs, namedPaces, type NamedPace, type NamedPaceKey } from "./namedPaces.ts";
import { VC_FROM_VMA_FACTOR } from "./vcEstimate.ts";
import { targetSpeedKmh, targetZone, zoneSpeedKmh, type PlanContext, type PlanStepForLoad } from "./trainingLoad.ts";

/** Ce qu'il faut pour convertir une cible en vitesse (sous-ensemble de `PlanContext`). */
export interface RunPlanContext extends Omit<PlanContext, "mixed"> {
  /** Les 7 allures nommées de l'athlète (avec celles fixées par le coach) ; absentes : calculées depuis VMA / VC / S1. */
  paces?: readonly NamedPace[];
}

/** Références de vitesse lues par les cibles en % (`pace_test_pct`). */
const SPEED_REF_KEYS = ["VMA", "VC", "Allure 10K", "Allure semi", "Allure marathon"] as const;

/**
 * Contexte du calcul depuis les références actives de l'athlète (nom canonique
 * → valeur) et sa VC retenue (test ou profil, `chooseCriticalSpeed`). Même
 * construction pour l'app (`usePlannedRunKm`) et l'API coach : les deux
 * donnent les mêmes km. La VC retenue remplace la référence « VC » brute,
 * comme sur les écrans de séance. Bornes FC absentes : les zones du profil.
 */
export function runPlanContextFromRefs(
  refs: Readonly<Record<string, number | null | undefined>> | null | undefined,
  opts: { csKmh?: number | null; s1Kmh?: number | null; bounds?: number[] | null } = {},
): RunPlanContext {
  const vals: Record<string, number> = {};
  for (const [k, v] of Object.entries(refs ?? {})) if (typeof v === "number" && Number.isFinite(v) && v > 0) vals[k] = v;
  const csKmh = opts.csKmh ?? null;
  const s1Kmh = opts.s1Kmh ?? null;
  const speedRefs: Record<string, number> = {};
  for (const k of SPEED_REF_KEYS) if (vals[k]) speedRefs[k] = vals[k];
  if (csKmh) speedRefs.VC = csKmh;
  return {
    bounds: opts.bounds ?? fiveZoneBounds(vals),
    fcmax: vals.FCmax ?? null,
    speedRefs,
    s1Kmh,
    csKmh,
    // Les 7 allures (EF, zone 2, SV1…), fixées par le coach ou calculées : base des km estimés.
    paces: namedPaces(namedPaceInputsFromRefs(vals, { csKmh, s1Kmh })),
  };
}

export interface StepsKm {
  /** Km chiffrés, estimés compris. */
  km: number;
  /** Dont km estimés (allure déduite de l'intensité, pas d'une cible chiffrée). */
  estimatedKm: number;
  /** Toutes les étapes de course ont pu être chiffrées. */
  complete: boolean;
}

/**
 * Allures d'un coureur loisir (km/h, VMA ≈ 16), quand l'athlète n'a ni VMA ni
 * vitesse critique (choix d'Hugo du 29/11/2026). Mêmes proportions que le
 * repli % VMA de `namedPaces.ts` (EF ≈ 60 %, zone 2 ≈ 66 %, SV1 ≈ 69 %…).
 */
export const DEFAULT_PACE_KMH: Record<NamedPaceKey, number> = {
  ef: 9.5,
  z2: 10.5,
  sv1: 11,
  tempo: 12,
  sv2: 13,
  vo2max: 15,
  vma: 16,
};
/** VMA supposée sans référence, pour une cible en % VMA / VC. */
export const DEFAULT_VMA_KMH = 16;

const EASY_ROLES = new Set(["warmup", "recovery", "cooldown"]);
const HR_TARGETS = new Set(["hr_zone", "hr_bpm", "hr_pct"]);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Allure nommée d'un RPE (échelle 0-10) : RPE 2-3 → zone 2. */
export function paceOfRpe(rpe: number): NamedPaceKey {
  if (rpe <= 2) return "ef";
  if (rpe <= 3.5) return "z2";
  if (rpe <= 4.5) return "sv1";
  if (rpe <= 6) return "tempo";
  if (rpe <= 7.5) return "sv2";
  if (rpe <= 9) return "vo2max";
  return "vma";
}

const RPE_RE = /\brpe\s*:?\s*(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|à|a)\s*(\d+(?:[.,]\d+)?))?/i;

/** RPE écrit dans un texte (« RPE 2-3 », « rpe : 6 », « RPE 4 à 5 ») : milieu de la fourchette. */
export function rpeInText(text: string): number | null {
  const m = RPE_RE.exec(text);
  if (!m) return null;
  const a = Number(m[1].replace(",", "."));
  const b = m[2] != null ? Number(m[2].replace(",", ".")) : a;
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b > 10) return null;
  return (a + b) / 2;
}

const plain = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** Mots-clés d'intensité ; le premier trouvé dans le texte l'emporte. */
const KEYWORDS: ReadonlyArray<[RegExp, NamedPaceKey]> = [
  [/\bendurance fondamentale\b|\bef\b|\brecup|\btrot/, "ef"],
  [/\bzone 2\b|\bz2\b|\bfooting\b|\bfacile\b|\beasy\b/, "z2"],
  [/\bsv1\b|\bseuil 1\b|\bseuil aerobie\b/, "sv1"],
  [/\btempo\b|\ballure (?:semi|marathon)\b/, "tempo"],
  [/\bsv2\b|\bseuil 2\b|\bseuil anaerobie\b|\bseuil\b|\ballure 10 ?k\b/, "sv2"],
  [/\bvo2 ?max\b|\bvo2\b/, "vo2max"],
  [/\bvma\b|\bsprint\b/, "vma"],
];

/** Allure nommée d'un mot-clé du texte, `null` sans mot reconnu. */
export function paceOfText(text: string): NamedPaceKey | null {
  const t = plain(text);
  let best: { at: number; key: NamedPaceKey } | null = null;
  for (const [re, key] of KEYWORDS) {
    const m = re.exec(t);
    if (m && (!best || m.index < best.at)) best = { at: m.index, key };
  }
  return best?.key ?? null;
}

/** Zone FC (modèle 5 zones de l'éditeur) → allure nommée. */
const HR_ZONE_PACE: Record<number, NamedPaceKey> = { 1: "ef", 2: "z2", 3: "tempo", 4: "sv2", 5: "vo2max" };

function paceOfHrPct(pct: number): NamedPaceKey {
  if (pct < 70) return "ef";
  if (pct < 80) return "z2";
  if (pct < 87) return "tempo";
  if (pct < 92) return "sv2";
  return "vo2max";
}

/** Allure d'un type de séance, pour un bloc sans aucun indice d'intensité. */
const KIND_PACE: Record<string, NamedPaceKey> = { footing: "z2", tempo: "tempo", seuil: "sv1", fartlek: "tempo", vo2: "vo2max" };

const mid = (a: unknown, b: unknown): number | null => {
  const x = num(a), y = num(b);
  return x !== null && y !== null ? (x + y) / 2 : x;
};

/** Texte attaché à une étape : note, cible texte, consigne du groupe parent. */
function stepText(s: PlanStepForLoad, parentText: string): string {
  const own = [s.notes, s.target?.kind === "text" ? String(s.target.value ?? "") : null].filter(Boolean).join(" ");
  return [own, parentText].filter(Boolean).join(" ");
}

/** Vitesse exacte (km/h) d'une étape en durée, `null` si la cible n'en donne pas. */
function exactSpeedKmh(s: PlanStepForLoad, ctx: PlanContext): number | null {
  const t = s.target;
  if (t && (t.kind === "pace" || t.kind === "pace_test_pct")) return targetSpeedKmh(t, ctx);
  if (t && HR_TARGETS.has(t.kind)) {
    const z = targetZone(t, ctx);
    return z !== null ? zoneSpeedKmh(z, ctx) : null;
  }
  if (EASY_ROLES.has(s.role ?? "") && (!t || t.kind === "none" || t.kind === "text") && !rpeInText(s.notes ?? "")) {
    return zoneSpeedKmh(1, ctx);
  }
  return null;
}

/** Allure nommée estimée d'une étape (voir l'ordre en tête de fichier). */
function estimatedPace(s: PlanStepForLoad, text: string, sessionKind: string | null, ctx: PlanContext): NamedPaceKey | null {
  // Zone d'allure écrite par le coach : la plus sûre des indications.
  if (s.target?.kind === "pace_zone" && isNamedPaceKey(s.target.zone)) return s.target.zone;
  const rpe = rpeInText(text);
  if (rpe !== null) return paceOfRpe(rpe);
  const kw = paceOfText(text);
  if (kw) return kw;
  const t = s.target;
  if (t?.kind === "hr_zone") {
    const z = num(t.zone);
    if (z !== null) return HR_ZONE_PACE[Math.max(1, Math.min(5, Math.round(z)))];
  }
  if (t?.kind === "hr_pct") {
    const p = mid(t.min, t.max);
    if (p !== null) return paceOfHrPct(p);
  }
  if (t?.kind === "hr_bpm" && ctx.fcmax) {
    const b = mid(t.min, t.max);
    if (b !== null) return paceOfHrPct((b / ctx.fcmax) * 100);
  }
  if (EASY_ROLES.has(s.role ?? "")) return "ef";
  return (sessionKind && KIND_PACE[sessionKind]) || "z2";
}

/** Vitesse (km/h) d'une allure nommée : milieu de la fourchette de l'athlète, sinon coureur loisir. */
function paceSpeedKmh(key: NamedPaceKey, paces: readonly NamedPace[]): number {
  const p = paces.find((x) => x.key === key);
  return p ? (p.minKmh + p.maxKmh) / 2 : DEFAULT_PACE_KMH[key];
}

/** % VMA / VC sans référence connue : VMA par défaut (VC ≈ 0,85 VMA). */
function defaultPctSpeedKmh(t: PlanStepForLoad["target"]): number | null {
  if (t?.kind !== "pace_test_pct") return null;
  const pct = mid(t.min, t.max);
  if (pct === null || pct <= 0) return null;
  const base = t.test_metric === "VC" ? DEFAULT_VMA_KMH * VC_FROM_VMA_FACTOR : DEFAULT_VMA_KMH;
  return (base * pct) / 100;
}

/**
 * Km prévus d'une liste d'étapes (format `EnergyStep[]`). `null` si la liste
 * est vide ou ne contient aucune étape (0 km si toutes sont sur un autre
 * équipement que la course).
 */
export function plannedStepsKm(
  steps: readonly PlanStepForLoad[] | null | undefined,
  refs: RunPlanContext,
  sessionKind: string | null = null,
): StepsKm | null {
  if (!steps || steps.length === 0) return null;
  const { paces: givenPaces, ...rest } = refs;
  const ctx: PlanContext = { ...rest, mixed: false };
  const paces = givenPaces ?? namedPaces({ vmaKmh: refs.speedRefs.VMA, csKmh: refs.csKmh, s1Kmh: refs.s1Kmh });
  let m = 0;
  let estM = 0;
  let any = false;
  let complete = true;
  let otherSport = false;

  const leaf = (s: PlanStepForLoad, times: number, parentText: string) => {
    // Bloc sur un autre équipement (vélo, rameur, SkiErg…) : pas des km de course.
    if (s.equipment && s.equipment !== "course") {
      otherSport = true;
      return;
    }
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
      // Zone d'allure : l'allure de l'athlète (fixée par le coach comprise), sinon estimée.
      const zone = s.target?.kind === "pace_zone" && isNamedPaceKey(s.target.zone) ? s.target.zone : null;
      const own = zone ? paces.find((p) => p.key === zone) : null;
      const exact = own ? (own.minKmh + own.maxKmh) / 2 : exactSpeedKmh(s, ctx);
      if (exact !== null && exact > 0) {
        m += (v / 3600) * exact * 1000 * times;
        return;
      }
      const text = stepText(s, parentText);
      const kmh = defaultPctSpeedKmh(s.target) ?? paceSpeedKmh(estimatedPace(s, text, sessionKind, ctx) ?? "z2", paces);
      const add = (v / 3600) * kmh * 1000 * times;
      m += add;
      estM += add;
      return;
    }
    // Bouton tour, calories, durée absente : pas de distance devinable.
    any = true;
    complete = false;
  };

  const visit = (list: readonly PlanStepForLoad[], times: number, parentText: string) => {
    for (const s of list) {
      if (s.type === "group") {
        const rep = Math.max(1, Math.round(s.repeat ?? 1));
        const text = [s.instructions, parentText].filter(Boolean).join(" ");
        visit(s.children ?? [], times * rep, text);
        // Récup entre les répétitions : (rep − 1) fois, comme `expandIntervals`.
        if (s.rest_between && rep > 1) leaf(s.rest_between, times * (rep - 1), text);
        continue;
      }
      leaf(s, times, parentText);
    }
  };
  visit(steps, 1, "");
  if (any) return { km: m / 1000, estimatedKm: estM / 1000, complete };
  // Que des blocs sur un autre équipement : 0 km de course (pas la distance totale de la séance).
  return otherSport ? { km: 0, estimatedKm: 0, complete: true } : null;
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
  if (p.status === "skipped" || p.status === "cancelled") return false;
  if (p.sessionKind === "specifique") return false;
  if (p.modality && p.modality !== "course") return false;
  return (!!p.sessionKind && RUNNING_SESSION_KINDS.has(p.sessionKind)) || p.modality === "course";
}

export interface PlannedRun {
  id: string;
  day: IsoDay;
  /** Km chiffrés de la séance, estimés compris (0 si rien n'est chiffrable). */
  km: number;
  /** Dont km estimés. */
  estimatedKm: number;
  /** Faux : au moins une étape sans allure, ses km ne sont pas comptés. */
  complete: boolean;
}

/** Séances de course prévues et leurs km. */
export function plannedRuns(rows: readonly PlannedRunInput[], refs: RunPlanContext): PlannedRun[] {
  const out: PlannedRun[] = [];
  for (const r of rows) {
    if (!isPlannedRunSession(r)) continue;
    const steps = plannedStepsKm(r.intervals, refs, r.sessionKind);
    if (steps) out.push({ id: r.id, day: r.day, km: steps.km, estimatedKm: steps.estimatedKm, complete: steps.complete });
    else if (r.totalDistanceM != null && r.totalDistanceM > 0) out.push({ id: r.id, day: r.day, km: r.totalDistanceM / 1000, estimatedKm: 0, complete: true });
    else out.push({ id: r.id, day: r.day, km: 0, estimatedKm: 0, complete: false });
  }
  return out;
}

export interface PlannedKmSummary {
  /** Km prévus chiffrés, arrondis au dixième ; `null` si rien n'est chiffrable. */
  km: number | null;
  /** Dont km estimés (arrondis au dixième). */
  estimatedKm: number;
  /** Séances de course prévues sur la plage. */
  sessions: number;
  /** Dont séances avec au moins une étape sans allure. */
  missing: number;
}

/** Prévisionnel entre deux jours inclus. */
export function plannedKmBetween(runs: readonly PlannedRun[], from: IsoDay, to: IsoDay): PlannedKmSummary {
  const inRange = runs.filter((r) => r.day >= from && r.day <= to);
  const km = inRange.reduce((a, r) => a + r.km, 0);
  const est = inRange.reduce((a, r) => a + r.estimatedKm, 0);
  return {
    km: km > 0 ? Math.round(km * 10) / 10 : null,
    estimatedKm: Math.round(est * 10) / 10,
    sessions: inRange.length,
    missing: inRange.filter((r) => !r.complete).length,
  };
}

export interface PlannedKmText {
  /**
   * « 32 km prévus », « ≈ 32 km prévus » si une partie est estimée (« — km
   * prévus » si rien n'est chiffrable). Affiché après le réalisé : « 18,4 / 32 km prévus ».
   */
  total: string;
  /** « dont 1 séance sans allure », `null` si tout est chiffré. */
  note: string | null;
}

/** Textes du prévisionnel, `null` sans séance de course prévue (rien à afficher). */
export function plannedKmText(s: PlannedKmSummary): PlannedKmText | null {
  if (s.sessions === 0) return null;
  const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return {
    total: s.km != null ? `${s.estimatedKm > 0 ? "≈ " : ""}${fmt(s.km)} km prévus` : "— km prévus",
    note: s.missing > 0 ? `dont ${s.missing} séance${s.missing > 1 ? "s" : ""} sans allure` : null,
  };
}

/**
 * Ce que le calcul doit lire en plus des étapes : la vitesse critique (zones
 * FC, allures nommées des blocs estimés) et les bornes de zones (cible en bpm
 * ou % FCmax). Évite de lire la VC (séries de montre, coûteuses) quand tout est
 * en allure ou en distance.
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
      if (s.duration?.kind !== "time" || s.type === "exercise" || s.role === "rest") continue;
      if (s.equipment && s.equipment !== "course") continue;
      const k = s.target?.kind;
      if (k === "pace" || k === "pace_test_pct") continue;
      speeds = true;
      if (k === "hr_bpm" || k === "hr_pct") bounds = true;
    }
  };
  for (const r of rows) if (isPlannedRunSession(r) && r.intervals) visit(r.intervals);
  return { speeds, bounds };
}

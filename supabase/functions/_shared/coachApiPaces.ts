/**
 * Allures de course d'un athlète pour l'API coach : les 7 zones d'allure
 * (EF → VMA, `domain/namedPaces.ts`) et les cibles « zone d'allure » / « % VMA
 * ou VC » des séances énergétiques, traduites en allure quand l'athlète a les
 * références nécessaires.
 *
 * Mêmes entrées que les écrans de l'app (`useAthletePaceRefs`) : références
 * actives du profil sportif, VC retenue (analyse de tests ou VC du profil, la
 * plus récente) et sa vitesse au seuil 1. Les courses de la montre ne servent
 * pas : leur VC n'est qu'une proposition, et Garmin est exclu de l'IA.
 */
import { estimateVcFromVma, VC_ESTIMATED_LABEL } from "./domain/vcEstimate.ts";
import { chooseCriticalSpeed, type CriticalSpeedCandidate, s1SpeedKmh } from "./domain/criticalSpeed.ts";
import { namedPaceDef, namedPaceInputsFromRefs, namedPaces, S1_REF_KEY } from "./domain/namedPaces.ts";
import { normalizeMetricName } from "./domain/performance.ts";
import type { EnergyStepShape, EnergyTargetShape } from "./coachApiEnergy.ts";

/** Ligne `performance_logs` active (référence du profil sportif). */
export interface PaceRefRow {
  metric_name: string | null;
  value: number | string | null;
  date?: string | null;
}

/** Ligne `hyrox_test_analyses` réduite à `outputs.scores.running`. */
export interface PaceAnalysisRow {
  date: string | null;
  running: { cs_kmh?: unknown; s1_kmh?: unknown } | null;
}

const pos = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Références de l'athlète au jour `day`, telles que les lisent les séances de
 * l'app : valeurs actives par nom canonique, VC remplacée par la VC retenue,
 * vitesse au seuil 1 sous `S1_REF_KEY`.
 */
export function paceRefsFrom(
  refRows: readonly PaceRefRow[],
  analyses: readonly PaceAnalysisRow[],
  day: string,
): Record<string, number> {
  const refs: Record<string, number> = {};
  const candidates: CriticalSpeedCandidate[] = [];
  // Seuil 1 saisi le même jour que la VC (profil rempli par un test de course),
  // comme `retainedCandidates` côté app.
  const s1ByDay = new Map<string, number>();
  for (const r of refRows) {
    const v = pos(r.value);
    if (v && r.metric_name && normalizeMetricName(r.metric_name) === "Vitesse seuil 1") s1ByDay.set(String(r.date ?? "").slice(0, 10), v);
  }
  for (const r of refRows) {
    const v = pos(r.value);
    if (!v || !r.metric_name) continue;
    const name = normalizeMetricName(r.metric_name);
    refs[name] = v;
    const d = String(r.date ?? "").slice(0, 10);
    if (name === "VC" && d && d <= day) candidates.push({ source: "reference", day: d, csKmh: v, s1Kmh: s1ByDay.get(d) ?? null });
  }
  for (const a of analyses) {
    const d = String(a.date ?? "").slice(0, 10);
    const cs = pos(a.running?.cs_kmh);
    if (cs && d && d <= day) candidates.push({ source: "test", day: d, csKmh: cs, s1Kmh: pos(a.running?.s1_kmh) });
  }
  const { current } = chooseCriticalSpeed(candidates);
  if (current) {
    refs.VC = current.csKmh;
    const s1 = s1SpeedKmh(current);
    if (s1) refs[S1_REF_KEY] = s1;
  }
  return refs;
}

const pad2 = (n: number) => String(n).padStart(2, "0");
const round1 = (v: number) => Math.round(v * 10) / 10;

/** « 4:05 » (min:s par km) pour une vitesse en km/h. */
export function paceOfKmh(kmh: number): string {
  const t = Math.round(3600 / kmh);
  return `${Math.floor(t / 60)}:${pad2(t % 60)}`;
}

/** Allure et vitesse d'une fourchette de vitesses (lente → rapide). */
function paceRange(minKmh: number, maxKmh: number) {
  const slow = paceOfKmh(minKmh), fast = paceOfKmh(maxKmh);
  return {
    allure_min_km: slow === fast ? slow : `${slow}–${fast}`,
    vitesse_kmh: { min: round1(minKmh), max: round1(maxKmh) },
  };
}

/** Une zone d'allure de l'athlète, telle que l'API la renvoie. */
export interface PaceOut {
  zone: string;
  nom: string;
  /** « 5:56–5:19 » (lente → rapide), une seule valeur si fixée par le coach. */
  allure_min_km: string;
  vitesse_kmh: { min: number; max: number };
  /** « 80–90 % du seuil 1 », « fixée par le coach ». */
  regle: string;
}

/** Les zones d'allure calculables de l'athlète, de l'EF à la VMA. */
export function athletePaces(refs: Readonly<Record<string, number>>): PaceOut[] {
  return namedPaces(namedPaceInputsFromRefs(refs)).map((p) => ({
    zone: p.key,
    nom: p.label,
    ...paceRange(p.minKmh, p.maxKmh),
    regle: p.rule,
  }));
}

/** Cible d'allure d'une séance, avec l'allure de l'athlète quand elle est connue. */
export interface PaceTargetOut {
  cible: Extract<EnergyTargetShape, { kind: "pace_zone" | "pace_test_pct" }>;
  /** « SV2 », « 90–95 % VMA ». */
  libelle: string;
  /** `null` : athlète inconnu (banque) ou sans VMA / VC. */
  allure_min_km: string | null;
  vitesse_kmh: { min: number; max: number } | null;
  /** `true` : % VC d'un athlète sans VC, allure estimée depuis sa VMA (VC ≈ 0,85 × VMA). Absent sinon. */
  estimee?: true;
}

const pctLabel = (min: number, max: number) => (min === max ? `${min}` : `${min}–${max}`).replace(/\./g, ",");

function paceTargetOut(
  t: Extract<EnergyTargetShape, { kind: "pace_zone" | "pace_test_pct" }>,
  refs: Readonly<Record<string, number>> | null,
): PaceTargetOut {
  if (t.kind === "pace_zone") {
    const p = refs ? namedPaces(namedPaceInputsFromRefs(refs)).find((x) => x.key === t.zone) : null;
    const out = { cible: t, libelle: namedPaceDef(t.zone)?.label ?? t.zone };
    return p ? { ...out, ...paceRange(p.minKmh, p.maxKmh) } : { ...out, allure_min_km: null, vitesse_kmh: null };
  }
  const libelle = `${pctLabel(t.min, t.max)} % ${t.test_metric}`;
  let ref = refs ? pos(refs[t.test_metric]) : null;
  let estimee = false;
  // % VC sans VC : estimée depuis la VMA, et signalée.
  if (!ref && t.test_metric === "VC" && refs) {
    ref = estimateVcFromVma(refs.VMA);
    estimee = !!ref;
  }
  const lo = Math.min(t.min, t.max), hi = Math.max(t.min, t.max);
  if (!ref || !(lo > 0)) return { cible: t, libelle, allure_min_km: null, vitesse_kmh: null };
  if (estimee) return { cible: t, libelle: `${libelle} (${VC_ESTIMATED_LABEL})`, ...paceRange((ref * lo) / 100, (ref * hi) / 100), estimee: true };
  return { cible: t, libelle, ...paceRange((ref * lo) / 100, (ref * hi) / 100) };
}

/**
 * Cibles « zone d'allure » et « % VMA / VC / allure de course » d'une séance
 * (une fois chacune, dans l'ordre des étapes). `refs` `null` : séance de la
 * banque, sans athlète, donc sans allure.
 */
export function paceTargetsOf(
  steps: unknown,
  refs: Readonly<Record<string, number>> | null,
): PaceTargetOut[] {
  const out: PaceTargetOut[] = [];
  const seen = new Set<string>();
  const one = (target: unknown) => {
    const t = target as EnergyTargetShape | null | undefined;
    if (!t || (t.kind !== "pace_zone" && t.kind !== "pace_test_pct")) return;
    if (t.kind === "pace_zone" && !namedPaceDef(t.zone)) return;
    if (t.kind === "pace_test_pct" && (typeof t.min !== "number" || typeof t.max !== "number" || !t.test_metric)) return;
    const key = JSON.stringify(t);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(paceTargetOut(t, refs));
  };
  const walk = (list: unknown) => {
    if (!Array.isArray(list)) return;
    for (const st of list as EnergyStepShape[]) {
      if (!st || typeof st !== "object") continue;
      if (st.type === "group") {
        walk(st.children);
        if (st.rest_between) one(st.rest_between.target);
      } else {
        one((st as { target?: unknown }).target);
      }
    }
  };
  walk(steps);
  return out;
}

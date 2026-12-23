/**
 * Profil de vitesse critique d'un athlète depuis ses tests de course (efforts
 * maximaux de 3, 6, 12 min ou d'une autre durée).
 *
 * Décisions d'Hugo (2026-12-14) :
 * - chaque effort est un résultat de test séparé (« Course 3 min »…) ; le
 *   coach peut créer d'autres durées dans sa banque ;
 * - entrent dans le calcul, sans que personne ne coche rien, le plus récent
 *   de chaque durée ; le coach coche ou décoche ensuite n'importe quel effort ;
 * - un effort est au temps (3 min…) ou à la distance (1 000 m…), décision du
 *   2026-12-22 : « le plus récent » se compte alors par test (`kind`) ;
 * - dès deux durées assez différentes (la plus longue ≥ 1,3 × la plus courte), VC, D′, facteur d'endurance et vitesse au
 *   seuil 1 mettent à jour le profil seuls (références).
 *
 * Calculs : VC et D′ = `fitCriticalSpeed` (Rivet, distance sur durée) ;
 * facteur d'endurance E = exposant de Riegel (pente de ln v sur ln t, + 1) ;
 * seuil 1 = VC × 0,82 / 0,84 / 0,85 selon E (grille des tests HYROX).
 *
 * Le même calcul existe en SQL (`recompute_cs_profile`, migrations
 * 20261214120000 et 20261222100000) : il écrit les références. Ce module sert à l'affichage et
 * aux tests ; garder les deux identiques.
 */

import { fitCriticalSpeed, linreg } from "./criticalSpeed.ts";

/** Seuil 1 selon le facteur d'endurance (GRID_SET_V1.running). */
export const S1_FACTOR_BY_E = { below: 0.82, middle: 0.84, above: 0.85 } as const;
/** Bornes de E : sous 0,90 → 0,82 ; de 0,90 à 0,93 → 0,84 ; au-dessus → 0,85. */
export const S1_E_BOUNDS: readonly [number, number] = [0.9, 0.93];

export function s1FactorForE(e: number): number {
  const [lo, hi] = S1_E_BOUNDS;
  return e > hi ? S1_FACTOR_BY_E.above : e >= lo ? S1_FACTOR_BY_E.middle : S1_FACTOR_BY_E.below;
}

/** Écart minimal entre la plus longue et la plus courte durée : en dessous, la pente ne veut rien dire. */
export const CS_MIN_DURATION_RATIO = 1.3;

export interface CsEffort {
  resultId: string;
  /** Jour du test, « YYYY-MM-DD ». */
  day: string;
  /** Pour départager deux efforts du même jour (ISO). */
  createdAt?: string | null;
  durationS: number;
  distanceM: number;
  /** Test sur distance fixe (m) : la durée est alors le résultat. Absent = test au temps. */
  fixedDistanceM?: number | null;
  /** Choix du coach : `null` = règle par défaut (le plus récent de sa durée). */
  included: boolean | null;
}

const newer = (a: CsEffort, b: CsEffort) =>
  a.day !== b.day ? a.day > b.day : (a.createdAt ?? "") > (b.createdAt ?? "");

/** Même test = même distance fixe, sinon même durée. */
const testKind = (e: CsEffort) => (e.fixedDistanceM ? -e.fixedDistanceM : e.durationS);

/** Efforts pris dans le calcul : choix du coach, sinon le plus récent de chaque test. */
export function includedEfforts(efforts: readonly CsEffort[]): CsEffort[] {
  const latest = new Map<number, CsEffort>();
  for (const e of efforts) {
    if (!(e.durationS > 0) || !(e.distanceM > 0)) continue;
    const cur = latest.get(testKind(e));
    if (!cur || newer(e, cur)) latest.set(testKind(e), e);
  }
  return efforts.filter((e) => e.durationS > 0 && e.distanceM > 0 && (e.included ?? latest.get(testKind(e)) === e));
}

export interface CsProfile {
  csKmh: number;
  dprimeM: number;
  /** Facteur d'endurance (exposant de Riegel). */
  e: number;
  s1Factor: number;
  s1Kmh: number;
  /** S de Riegel : v (km/h) = S × t^(E − 1), t en secondes. */
  riegelS: number;
  r2: number;
  /** Efforts utilisés. */
  n: number;
  /** Jour du plus récent effort utilisé : date des références écrites. */
  day: string;
}

/** Les durées sont-elles assez écartées pour calculer une VC ? */
export function durationsSpreadEnough(durations: readonly number[]): boolean {
  return durations.length > 1 && Math.max(...durations) >= CS_MIN_DURATION_RATIO * Math.min(...durations);
}

/** Profil depuis les efforts retenus ; `null` sans deux durées assez différentes. */
export function csProfile(efforts: readonly CsEffort[]): CsProfile | null {
  const used = includedEfforts(efforts);
  if (!durationsSpreadEnough(used.map((e) => e.durationS))) return null;
  const fit = fitCriticalSpeed(used.map((e) => ({ t: e.durationS, d: e.distanceM })));
  const rg = linreg(used.map((e) => [Math.log(e.durationS), Math.log((e.distanceM / e.durationS) * 3.6)] as const));
  if (!fit || !rg) return null;
  const e = rg.b + 1;
  const s1Factor = s1FactorForE(e);
  return {
    csKmh: fit.csKmh,
    dprimeM: fit.dprimeM,
    e,
    s1Factor,
    s1Kmh: fit.csKmh * s1Factor,
    riegelS: Math.exp(rg.a),
    r2: fit.r2,
    n: fit.n,
    day: used.reduce((d, x) => (x.day > d ? x.day : d), used[0].day),
  };
}

/** Distance (m) couverte en `durationS` à une allure moyenne (s/km). */
export function distanceFromPace(durationS: number, paceSPerKm: number): number | null {
  if (!(durationS > 0) || !(paceSPerKm > 0)) return null;
  return Math.round((durationS / paceSPerKm) * 1000);
}

/** VMA (km/h) d'un effort de 6 min : distance ÷ 100 (règle du Demi-Cooper). */
export function vmaFromSixMinutes(distanceM: number): number | null {
  return distanceM > 0 ? Math.round((distanceM / 100) * 10) / 10 : null;
}

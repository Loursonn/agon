/**
 * Meilleurs efforts de 3, 6 et 12 min dans une séance de course, pour proposer
 * au coach de les compter comme tests de vitesse critique (VC).
 *
 * Deux sources, de la plus fine à la plus grossière :
 * - la série seconde par seconde (`activity_streams` : temps, distance
 *   cumulée ou vitesse) : fenêtre glissante, la meilleure fenêtre exacte ;
 * - à défaut, les tours (`activity_laps` / tours de la montre) : seuls les
 *   tours (ou 2 à 4 tours consécutifs) dont la durée vaut la durée visée à
 *   ± `LAP_TOLERANCE` sont retenus. LIMITE : sans série, un effort de 3 min
 *   courus au milieu d'un tour de 10 min n'est pas détectable.
 *
 * Pur (aucun accès base) : front et tests.
 */

import { isRunningSport } from "./sportFamily.ts";

/** Durées d'effort proposées (s) : 3, 6 et 12 min, celles des tests « Course N min ». */
export const EFFORT_DURATIONS_S = [180, 360, 720] as const;
export type EffortDuration = (typeof EFFORT_DURATIONS_S)[number];

/** Au-delà, la vitesse est un artefact GPS (30 km/h = 8,33 m/s) : fenêtre écartée. */
export const MAX_PLAUSIBLE_SPEED_MS = 30 / 3.6;
/** Trou dans la série (s d'horloge) au-delà duquel on ne relie plus deux échantillons. */
export const MAX_GAP_S = 10;
/** Tolérance sur la durée d'un tour : ± 4 %, au moins 5 s. */
export const LAP_TOLERANCE = 0.04;
export const LAP_TOLERANCE_MIN_S = 5;
/** Nombre maximal de tours consécutifs regroupés pour atteindre la durée. */
const MAX_LAPS_MERGED = 4;

export interface EffortStream {
  /** Secondes depuis le départ, croissantes. */
  t: ReadonlyArray<number>;
  /** Temps du chronomètre (pauses exclues) ; `null` si la source ne le donne pas. */
  timer?: ReadonlyArray<number | null> | null;
  /** Distance cumulée depuis le départ (m). */
  dist?: ReadonlyArray<number | null> | null;
  /** Vitesse instantanée (m/s), utilisée seulement si la distance manque. */
  speed?: ReadonlyArray<number | null> | null;
}

export interface BestEffort {
  durationS: number;
  /** Début de la fenêtre, en secondes depuis le départ de l'activité (`t`). */
  startS: number;
  endS: number;
  distanceM: number;
  /** Vitesse moyenne (m/s) = distance ÷ durée. */
  speedMs: number;
  source: "stream" | "laps";
}

interface Pt { c: number; d: number; tt: number }

/** Points (horloge, distance, t) valides ; distance reconstruite depuis la vitesse si besoin. */
function toPoints(s: EffortStream): Pt[] {
  const pts: Pt[] = [];
  let integrated = 0;
  let prevC: number | null = null;
  for (let i = 0; i < s.t.length; i++) {
    const tt = s.t[i];
    const timer = s.timer?.[i];
    const c = typeof timer === "number" && Number.isFinite(timer) ? timer : tt;
    if (!Number.isFinite(c)) continue;
    let d: number | null = null;
    const raw = s.dist?.[i];
    if (typeof raw === "number" && Number.isFinite(raw)) d = raw;
    else if (!s.dist) {
      const v = s.speed?.[i];
      if (prevC !== null && typeof v === "number" && Number.isFinite(v) && c > prevC) integrated += Math.max(0, v) * (c - prevC);
      if (typeof v === "number" && Number.isFinite(v)) d = integrated;
    }
    prevC = c;
    if (d === null) continue;
    if (pts.length && c <= pts[pts.length - 1].c) continue; // horloge strictement croissante
    pts.push({ c, d, tt });
  }
  return pts;
}

/**
 * Meilleure vitesse moyenne sur une fenêtre glissante de `durationS` secondes
 * d'horloge. Une fenêtre est écartée si elle contient un trou de plus de
 * `MAX_GAP_S`, une distance qui recule, un pas à plus de 30 km/h (GPS
 * aberrant), ou si sa vitesse moyenne dépasse 30 km/h. `null` si aucune
 * fenêtre valide.
 */
export function bestEffortFromStream(stream: EffortStream, durationS: number): BestEffort | null {
  const pts = toPoints(stream);
  const n = pts.length;
  if (n < 2 || !(durationS > 0)) return null;

  // bad[k] = 1 si le pas k → k+1 est inutilisable ; somme cumulée pour tester une fenêtre en O(1).
  const badPrefix = new Array<number>(n).fill(0);
  for (let k = 0; k < n - 1; k++) {
    const dc = pts[k + 1].c - pts[k].c;
    const dd = pts[k + 1].d - pts[k].d;
    const bad = dc > MAX_GAP_S || dd < -1 || dd / dc > MAX_PLAUSIBLE_SPEED_MS;
    badPrefix[k + 1] = badPrefix[k] + (bad ? 1 : 0);
  }

  let best: BestEffort | null = null;
  let j = 0;
  for (let i = 0; i < n - 1; i++) {
    const end = pts[i].c + durationS;
    if (j < i + 1) j = i + 1;
    while (j < n && pts[j].c < end) j++;
    if (j >= n) break; // plus assez de série pour une fenêtre entière
    // pas i..j-1 doivent tous être valides (le dernier pas est interpolé)
    if (badPrefix[j] - badPrefix[i] > 0) continue;
    const a = pts[j - 1];
    const b = pts[j];
    const frac = b.c === a.c ? 1 : (end - a.c) / (b.c - a.c);
    const dEnd = a.d + (b.d - a.d) * frac;
    const dist = Math.max(0, dEnd - pts[i].d);
    const speed = dist / durationS;
    if (speed > MAX_PLAUSIBLE_SPEED_MS || speed <= 0) continue;
    if (!best || speed > best.speedMs) {
      const endT = pts[j - 1].tt + (b.tt - a.tt) * frac;
      best = { durationS, startS: pts[i].tt, endS: Math.round(endT), distanceM: dist, speedMs: speed, source: "stream" };
    }
  }
  return best;
}

export interface EffortLap {
  startS: number;
  endS: number;
  /** Durée chronométrée (s) si connue, sinon `endS − startS`. */
  durationS?: number | null;
  distanceM: number | null;
}

/**
 * Meilleur effort sur les tours : un tour (ou 2 à 4 tours qui se suivent sans
 * trou) dont la durée est la durée visée à ± 4 % (5 s au moins). La distance
 * retenue est ramenée à la durée exacte (vitesse moyenne × durée visée), pour
 * rester comparable aux autres efforts.
 */
export function bestEffortFromLaps(laps: readonly EffortLap[], durationS: number): BestEffort | null {
  const sorted = [...laps].sort((a, b) => a.startS - b.startS);
  const tol = Math.max(LAP_TOLERANCE_MIN_S, durationS * LAP_TOLERANCE);
  let best: BestEffort | null = null;
  for (let i = 0; i < sorted.length; i++) {
    let dur = 0;
    let dist = 0;
    for (let k = i; k < sorted.length && k < i + MAX_LAPS_MERGED; k++) {
      const l = sorted[k];
      if (k > i && l.startS - sorted[k - 1].endS > MAX_GAP_S) break;
      const d = l.durationS != null && l.durationS > 0 ? l.durationS : l.endS - l.startS;
      if (!(d > 0) || l.distanceM == null || !(l.distanceM >= 0)) break;
      dur += d;
      dist += l.distanceM;
      if (dur > durationS + tol) break;
      if (Math.abs(dur - durationS) <= tol) {
        const speed = dist / dur;
        if (speed > 0 && speed <= MAX_PLAUSIBLE_SPEED_MS && (!best || speed > best.speedMs)) {
          best = {
            durationS, startS: sorted[i].startS, endS: l.endS,
            distanceM: speed * durationS, speedMs: speed, source: "laps",
          };
        }
      }
    }
  }
  return best;
}

/** Les meilleurs efforts de 3, 6 et 12 min : série si elle est lisible, sinon les tours. */
export function bestEfforts(input: { stream?: EffortStream | null; laps?: readonly EffortLap[] | null }): BestEffort[] {
  const out: BestEffort[] = [];
  for (const dur of EFFORT_DURATIONS_S) {
    const e =
      (input.stream ? bestEffortFromStream(input.stream, dur) : null) ??
      (input.laps?.length ? bestEffortFromLaps(input.laps, dur) : null);
    if (e) out.push(e);
  }
  return out;
}

// ── « Effort probablement maximal » ────────────────────────────────────────────

/**
 * Part de la VC actuelle qu'un effort maximal atteint (ou dépasse) selon sa
 * durée : 3 min ≈ 105 % de la VC, 6 min ≈ 100 %, 12 min ≈ 95 % (un 12 min
 * court seulement un peu sous la VC reste un vrai effort ; un footing, non).
 */
export const MAXIMAL_SHARE_OF_CS: Record<EffortDuration, number> = { 180: 1.05, 360: 1.0, 720: 0.95 };
/**
 * Sans VC : part de la VMA. Plus l'effort est court, plus il est proche de la
 * VMA : 3 min ≥ 95 %, 6 min ≥ 90 %, 12 min ≥ 85 % (le seuil de 85 % de la
 * consigne vaut pour le 12 min, le plus lent des trois).
 */
export const MAXIMAL_SHARE_OF_VMA: Record<EffortDuration, number> = { 180: 0.95, 360: 0.9, 720: 0.85 };
/** Séance nommée test / fractionné : seuil abaissé à ce facteur (un fractionné n'est pas toujours à fond). */
export const MARKED_SESSION_RELAX = 0.95;
/** Titres qui annoncent un test ou du fractionné. */
const TEST_TITLE = /\b(test|vma|vc|vitesse critique|cooper|interval\w*|piste|track)\b|fraction|\d+\s*x\s*\d/i;

export function isTestOrIntervalTitle(title: string | null | undefined): boolean {
  return !!title && TEST_TITLE.test(title);
}

export type MaximalReason = "vc" | "vma" | "seance_test";

/**
 * L'effort a-t-il l'air maximal (donc digne d'être proposé) ?
 * - avec une VC : vitesse ≥ part de VC propre à la durée ;
 * - sinon avec une VMA : vitesse ≥ part de VMA ;
 * - sinon, seulement si la séance est nommée test / fractionné ;
 * - séance nommée test / fractionné : seuils × `MARKED_SESSION_RELAX`.
 * Renvoie la raison, ou `null` si l'effort n'est pas proposé.
 */
export function maximalReason(input: {
  durationS: number;
  speedMs: number;
  csKmh?: number | null;
  vmaKmh?: number | null;
  title?: string | null;
}): MaximalReason | null {
  const dur = input.durationS as EffortDuration;
  const kmh = input.speedMs * 3.6;
  const marked = isTestOrIntervalTitle(input.title);
  const relax = marked ? MARKED_SESSION_RELAX : 1;
  const cs = input.csKmh != null && input.csKmh > 0 ? input.csKmh : null;
  const vma = input.vmaKmh != null && input.vmaKmh > 0 ? input.vmaKmh : null;
  if (cs && MAXIMAL_SHARE_OF_CS[dur] != null) {
    return kmh >= cs * MAXIMAL_SHARE_OF_CS[dur] * relax ? "vc" : null;
  }
  if (vma && MAXIMAL_SHARE_OF_VMA[dur] != null) {
    return kmh >= vma * MAXIMAL_SHARE_OF_VMA[dur] * relax ? "vma" : null;
  }
  return marked ? "seance_test" : null;
}

// ── Propositions ───────────────────────────────────────────────────────────────

export interface EffortActivity {
  id: string;
  sport: string | null;
  title: string | null;
  /** « YYYY-MM-DD » */
  localDate: string;
  stream?: EffortStream | null;
  laps?: readonly EffortLap[] | null;
}

export interface EffortProposal extends BestEffort {
  activityId: string;
  title: string | null;
  day: string;
  reason: MaximalReason;
}

/** Efforts déjà calculés d'une activité → ceux jugés maximaux (les références changent sans recalcul des séries). */
export function proposeFromBest(
  meta: { id: string; title: string | null; localDate: string },
  best: readonly BestEffort[],
  refs: { csKmh?: number | null; vmaKmh?: number | null },
): EffortProposal[] {
  const out: EffortProposal[] = [];
  for (const e of best) {
    const reason = maximalReason({ durationS: e.durationS, speedMs: e.speedMs, csKmh: refs.csKmh, vmaKmh: refs.vmaKmh, title: meta.title });
    if (reason) out.push({ ...e, activityId: meta.id, title: meta.title, day: meta.localDate, reason });
  }
  return out;
}

/** Efforts à proposer pour une activité de course : meilleurs 3 / 6 / 12 min jugés maximaux. */
export function proposeEfforts(
  a: EffortActivity,
  refs: { csKmh?: number | null; vmaKmh?: number | null },
): EffortProposal[] {
  if (!isRunningSport(a.sport)) return [];
  return proposeFromBest({ id: a.id, title: a.title, localDate: a.localDate }, bestEfforts({ stream: a.stream, laps: a.laps }), refs);
}

/** Clé d'une décision : une activité, une durée. */
export const effortKey = (activityId: string, durationS: number) => `${activityId}:${durationS}`;

/**
 * Retire les propositions déjà tranchées par le coach et celles déjà comptées
 * (un test de la même durée existe ce jour-là). Plus récentes d'abord, puis
 * durée croissante.
 */
export function pendingProposals(
  proposals: readonly EffortProposal[],
  decided: ReadonlySet<string>,
  existing: ReadonlyArray<{ day: string; durationS: number }>,
): EffortProposal[] {
  const have = new Set(existing.map((e) => `${e.day}:${e.durationS}`));
  return proposals
    .filter((p) => !decided.has(effortKey(p.activityId, p.durationS)) && !have.has(`${p.day}:${p.durationS}`))
    .sort((a, b) => b.day.localeCompare(a.day) || a.durationS - b.durationS);
}

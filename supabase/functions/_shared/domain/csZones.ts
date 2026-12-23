/**
 * Résultats détaillés d'un test de vitesse critique (VC) : zones de vitesse en
 * % de VC, domaines d'intensité, zones de FC en % de la FC max atteinte aux
 * tests, conseil selon le facteur d'endurance, table « % de VC → allure ».
 *
 * Même démarche que les calculateurs de vitesse critique de la littérature
 * (Rémi Rivet, course à pied) ; les pourcentages sont ceux de cette méthode,
 * les textes sont ceux d'Agon.
 *
 * Pur : importé par le front et les tests. Une mesure absente vaut `null`.
 */

import { validBounds } from "./hrZones.ts";

/** Référence écrite par le profil VC (colonne `notes` de `performance_logs`). */
export const CS_REF_NOTE = "profil VC";

const pace = (kmh: number) => 3600 / kmh;

// ── Zones de vitesse (% VC) ──────────────────────────────────────────────────

export interface CsSpeedZoneDef {
  key: "z1" | "z2" | "tempo" | "seuilBas" | "seuilHaut" | "vo2max";
  label: string;
  /** Borne basse, part de la VC (0,60 = 60 %). */
  lo: number;
  /** Borne haute ; `null` = pas de plafond. */
  hi: number | null;
}

export const CS_SPEED_ZONES: readonly CsSpeedZoneDef[] = [
  { key: "z1", label: "Zone 1", lo: 0.6, hi: 0.75 },
  { key: "z2", label: "Zone 2", lo: 0.75, hi: 0.84 },
  { key: "tempo", label: "Tempo", lo: 0.84, hi: 0.9 },
  { key: "seuilBas", label: "Seuil bas", lo: 0.9, hi: 0.97 },
  { key: "seuilHaut", label: "Seuil haut", lo: 0.97, hi: 1.03 },
  { key: "vo2max", label: "VO₂max", lo: 1.03, hi: null },
];

export interface CsSpeedZone extends CsSpeedZoneDef {
  loKmh: number;
  hiKmh: number | null;
  /** Allure à la borne basse (s/km, la plus lente) et à la borne haute (la plus rapide). */
  slowPaceS: number;
  fastPaceS: number | null;
}

export function csSpeedZones(csKmh: number): CsSpeedZone[] | null {
  if (!(csKmh > 0)) return null;
  return CS_SPEED_ZONES.map((z) => {
    const loKmh = csKmh * z.lo;
    const hiKmh = z.hi == null ? null : csKmh * z.hi;
    return { ...z, loKmh, hiKmh, slowPaceS: pace(loKmh), fastPaceS: hiKmh == null ? null : pace(hiKmh) };
  });
}

// ── Domaines d'intensité ─────────────────────────────────────────────────────

export interface CsDomain {
  key: "moderate" | "heavy" | "severe";
  label: string;
  meaning: string;
  /** Part de la VC : de `lo` (inclus) à `hi` ; `null` = ouvert. */
  lo: number | null;
  hi: number | null;
  loKmh: number | null;
  hiKmh: number | null;
}

/** Modéré < 85 % VC, élevé 85–95 %, sévère > 95 %. */
export function csDomains(csKmh: number): CsDomain[] | null {
  if (!(csKmh > 0)) return null;
  const mk = (key: CsDomain["key"], label: string, meaning: string, lo: number | null, hi: number | null): CsDomain => ({
    key, label, meaning, lo, hi, loKmh: lo == null ? null : csKmh * lo, hiKmh: hi == null ? null : csKmh * hi,
  });
  return [
    mk("moderate", "Modéré", "Effort stable : le corps garde l'équilibre, on tient longtemps.", null, 0.85),
    mk("heavy", "Élevé", "Effort soutenu, en dessous de la VC : la fatigue monte lentement.", 0.85, 0.95),
    mk("severe", "Sévère", "Autour et au-dessus de la VC : la réserve D′ se vide, l'effort se paie vite.", 0.95, null),
  ];
}

// ── Conseil selon le facteur d'endurance ─────────────────────────────────────

/** En dessous : manque de « fraction d'utilisation » → intervalles longs sous la VC. */
export const ENDURANCE_ADVICE_THRESHOLD = 0.9;

export interface CsAdviceSession {
  label: string;
  /** Part de la VC visée. */
  pctLo: number;
  pctHi: number;
  loKmh: number;
  hiKmh: number;
  /** Allure visée, s/km (lente → rapide). */
  slowPaceS: number;
  fastPaceS: number;
}

export interface CsEnduranceAdvice {
  kind: "fraction" | "vitesse";
  title: string;
  text: string;
  sessions: CsAdviceSession[];
}

/**
 * Où travailler selon le facteur d'endurance `e` (0,90 = seuil) : sous 0,90,
 * l'athlète tient mal une fraction élevée de sa VC → longues répétitions
 * juste sous la VC ; à 0,90 et plus, c'est la vitesse sur courte durée qui
 * manque → répétitions courtes au-dessus de la VC.
 */
export function enduranceAdvice(e: number, csKmh: number): CsEnduranceAdvice | null {
  if (!Number.isFinite(e) || !(csKmh > 0)) return null;
  const s = (label: string, pctLo: number, pctHi: number): CsAdviceSession => ({
    label, pctLo, pctHi, loKmh: csKmh * pctLo, hiKmh: csKmh * pctHi, slowPaceS: pace(csKmh * pctLo), fastPaceS: pace(csKmh * pctHi),
  });
  if (e < ENDURANCE_ADVICE_THRESHOLD) {
    return {
      kind: "fraction",
      title: "Point faible : tenir longtemps près de la VC",
      text: "Le facteur d'endurance est bas : l'athlète décroche vite quand l'effort dure. Il gagne à travailler de longues répétitions juste sous sa VC, pour élever la part de VC qu'il sait tenir.",
      sessions: [s("6 × 1 000 m", 0.95, 0.98), s("3 × 3 000 m", 0.9, 0.92)],
    };
  }
  return {
    kind: "vitesse",
    title: "Point faible : la vitesse sur effort court",
    text: "Le facteur d'endurance est élevé : l'athlète tient bien la durée mais manque de vitesse. Il gagne à travailler de courtes répétitions au-dessus de sa VC, pour relever sa vitesse maximale aérobie.",
    sessions: [s("10 × 400 m", 1.02, 1.05)],
  };
}

// ── Table % VC → allure ──────────────────────────────────────────────────────

export interface CsPctRow { pct: number; kmh: number; paceS: number }

/** De 80 à 110 % de la VC par pas de 5 (réglable). */
export function csPctTable(csKmh: number, fromPct = 80, toPct = 110, stepPct = 5): CsPctRow[] {
  if (!(csKmh > 0) || !(stepPct > 0)) return [];
  const rows: CsPctRow[] = [];
  for (let p = fromPct; p <= toPct; p += stepPct) rows.push({ pct: p, kmh: (csKmh * p) / 100, paceS: pace((csKmh * p) / 100) });
  return rows;
}

// ── FC : zones en % de la FC max atteinte aux tests ──────────────────────────

/**
 * FC max retenue pour les zones : la plus haute entre celle atteinte pendant
 * les tests VC et celle du profil (une FC max ne peut qu'être sous-estimée).
 */
export function fcMaxForZones(
  testMax: number | null | undefined,
  profileMax: number | null | undefined,
): { value: number; from: "tests" | "profil" | "egal" } | null {
  const t = typeof testMax === "number" && testMax > 0 ? testMax : null;
  const p = typeof profileMax === "number" && profileMax > 0 ? profileMax : null;
  if (t == null && p == null) return null;
  if (t == null) return { value: p!, from: "profil" };
  if (p == null) return { value: t, from: "tests" };
  return t === p ? { value: t, from: "egal" } : t > p ? { value: t, from: "tests" } : { value: p, from: "profil" };
}

/** FC max des efforts retenus (la plus haute) ; `null` si aucun effort n'a de FC. */
export function testHrMax(efforts: ReadonlyArray<{ used: boolean; hrMax: number | null | undefined }>): number | null {
  let best: number | null = null;
  for (const e of efforts) if (e.used && typeof e.hrMax === "number" && e.hrMax > 0 && (best == null || e.hrMax > best)) best = e.hrMax;
  return best;
}

export interface CsHrZoneDef { key: "z1" | "z2" | "z3" | "z4" | "z5"; label: string; lo: number; hi: number }

/**
 * Zones de la méthode (% FC max). Elles se chevauchent : Z2 65–80 % et Z3
 * 75–85 %, Z3 et Z4 (84–94 %) sur 1 point. C'est voulu : la limite entre
 * deux zones n'est pas nette.
 */
export const CS_HR_ZONES: readonly CsHrZoneDef[] = [
  { key: "z1", label: "Zone 1", lo: 0.5, hi: 0.65 },
  { key: "z2", label: "Zone 2", lo: 0.65, hi: 0.8 },
  { key: "z3", label: "Zone 3", lo: 0.75, hi: 0.85 },
  { key: "z4", label: "Zone 4", lo: 0.84, hi: 0.94 },
  { key: "z5", label: "Zone 5", lo: 0.94, hi: 1 },
];

/**
 * Bornes basses des zones 2 à 5 en part de la FC max, **contiguës** : le reste
 * d'Agon (courbe de séance, temps par zone) range chaque battement dans une
 * seule zone. Là où la méthode se chevauche, on coupe au milieu du
 * recouvrement : Z2/Z3 à 77,5 %, Z3/Z4 à 84,5 % ; Z1/Z2 (65 %) et Z4/Z5 (94 %)
 * sont nettes.
 */
export const CS_HR_CONTIGUOUS_PCTS = [0.65, 0.775, 0.845, 0.94] as const;

export interface CsHrZone { key: CsHrZoneDef["key"]; label: string; loPct: number; hiPct: number; loBpm: number; hiBpm: number }

/** Zones de la méthode en bpm (avec chevauchement), arrondies. */
export function csHrZones(fcMax: number): CsHrZone[] | null {
  if (!(fcMax > 0)) return null;
  return CS_HR_ZONES.map((z) => ({ key: z.key, label: z.label, loPct: z.lo, hiPct: z.hi, loBpm: Math.round(fcMax * z.lo), hiBpm: Math.round(fcMax * z.hi) }));
}

/** Bornes basses (bpm) des zones 2..5 sans chevauchement, ou `null` si incohérentes. */
export function csHrContiguousBounds(fcMax: number): number[] | null {
  if (!(fcMax > 0)) return null;
  return validBounds(CS_HR_CONTIGUOUS_PCTS.map((p) => Math.round(fcMax * p)));
}

/**
 * Références `FCzone_Z1..Z5_max` (bornes hautes incluses, éditeur 5 zones)
 * pour ces bornes contiguës : borne basse − 1 ; Z5 = FC max.
 */
export function csHrFiveZoneMaxes(fcMax: number): number[] | null {
  const b = csHrContiguousBounds(fcMax);
  return b ? [...b.map((x) => x - 1), Math.round(fcMax)] : null;
}

// ── Profil locomoteur ────────────────────────────────────────────────────────

/** Vitesse de réserve = Vmax (sprint) − VC, en km/h ; `null` sans Vmax plausible. */
export function reserveSpeedKmh(vmaxKmh: number | null | undefined, csKmh: number): number | null {
  if (typeof vmaxKmh !== "number" || !(vmaxKmh > csKmh) || !(csKmh > 0)) return null;
  return vmaxKmh - csKmh;
}

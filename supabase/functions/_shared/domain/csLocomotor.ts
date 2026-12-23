/**
 * Profil locomoteur d'un coureur : ce qu'il a sous sa vitesse critique (VC),
 * entre VC et vitesse maximale (Vmax), et l'orientation d'entraînement qui en
 * découle. Démarche du calculateur de vitesse critique de Rémi Rivet (seuils
 * et recommandations relevés le 2026-12-22) ; textes d'Agon.
 *
 * Pur : une mesure absente vaut `null`.
 */

/** Facteur d'endurance au-dessus duquel l'endurance est un point fort. */
export const LOCO_E_STRONG = 0.85;
/** Vmax (km/h) au-dessus de laquelle la vitesse est un point fort : sport linéaire / intermittent. */
export const LOCO_VMAX_FAST = { linear: 27, intermittent: 28 } as const;

export type LocomotorKind = "complet" | "vitesse" | "endurance" | "moyen";

export interface LocomotorProfile {
  kind: LocomotorKind;
  label: string;
  /** Ce que ça veut dire, en une phrase. */
  meaning: string;
  /** Type de travail à privilégier. */
  recommendation: string;
  detail: string;
}

const TEXT: Record<LocomotorKind, { label: string; meaning: string; linear: [string, string]; intermittent: [string, string] }> = {
  complet: {
    label: "Profil complet",
    meaning: "Rapide et endurant : aucune des deux qualités ne limite l'autre.",
    linear: ["HIIT long + HIIT court", "Garder les deux : répétitions de 2 à 5 min près de la VC, et fractions courtes au-dessus."],
    intermittent: ["HIIT long + HIIT court, avec quelques rappels de sprint", "Garder les deux, et entretenir la vitesse par quelques sprints."],
  },
  vitesse: {
    label: "Profil vitesse",
    meaning: "Rapide, mais l'allure baisse vite quand l'effort dure.",
    linear: ["HIIT long + travail au seuil", "Répétitions de 2 à 5 min près de la VC, et blocs continus juste en dessous."],
    intermittent: ["HIIT long + HIIT court", "Répétitions de 2 à 5 min près de la VC, complétées par des fractions courtes."],
  },
  endurance: {
    label: "Profil endurance",
    meaning: "Tient bien la durée, mais manque de vitesse maximale.",
    linear: ["HIIT court + côtes", "Fractions de 10 à 60 s au-dessus de la VC, et sprints en côte pour la force."],
    intermittent: ["Sprints répétés + HIIT court", "Séries de sprints courts avec récupération incomplète, et fractions de 10 à 60 s."],
  },
  moyen: {
    label: "Profil moyen",
    meaning: "Vitesse et endurance sont toutes les deux à construire.",
    linear: ["HIIT court + HIIT long", "Alterner fractions de 10 à 60 s et répétitions de 2 à 5 min."],
    intermittent: ["HIIT court + sprint", "Fractions de 10 à 60 s et sprints avec récupération complète."],
  },
};

export function locomotorProfile(e: number, vmaxKmh: number | null | undefined, intermittent = false): LocomotorProfile | null {
  if (!Number.isFinite(e) || typeof vmaxKmh !== "number" || !(vmaxKmh > 0)) return null;
  const fast = vmaxKmh > (intermittent ? LOCO_VMAX_FAST.intermittent : LOCO_VMAX_FAST.linear);
  // Arrondi au centième, comme l'affichage : un facteur lu « 0,85 » compte comme 0,85.
  const strong = Math.round(e * 100) / 100 >= LOCO_E_STRONG;
  const kind: LocomotorKind = fast ? (strong ? "complet" : "vitesse") : strong ? "endurance" : "moyen";
  const t = TEXT[kind];
  const [recommendation, detail] = intermittent ? t.intermittent : t.linear;
  return { kind, label: t.label, meaning: t.meaning, recommendation, detail };
}

// ── Vmax depuis un 100 m ─────────────────────────────────────────────────────

/** Temps plausibles sur 100 m (s). */
export const SPRINT_100M_RANGE = [9.5, 30] as const;

/**
 * Vmax (km/h) estimée depuis un temps sur 100 m départ arrêté. La vitesse
 * moyenne du 100 m est plus basse que la vitesse de pointe (accélération).
 * Droite calée sur deux points du calculateur de Rémi Rivet : 12 s → 9,59 m/s,
 * 15 s → 7,58 m/s. C'est une estimation : une Vmax mesurée (GPS, cellules)
 * reste préférable.
 */
export function vmaxFrom100m(timeS: number | null | undefined): number | null {
  if (typeof timeS !== "number" || !(timeS >= SPRINT_100M_RANGE[0]) || !(timeS <= SPRINT_100M_RANGE[1])) return null;
  const mps = 1.206 * (100 / timeS) - 0.46;
  return Math.round(mps * 3.6 * 10) / 10;
}

// ── FC au seuil depuis les FC moyennes ───────────────────────────────────────

/** Part de la pente retenue comme FC au seuil (GRID_SET_V1.running.chr_factor). */
export const HR_THRESHOLD_FACTOR = 0.98;

/**
 * FC au seuil (bpm) depuis la FC moyenne d'au moins deux efforts : pente des
 * battements totaux sur la durée, × 0,98 — même méthode que l'analyse HYROX.
 * Repère seulement : les zones restent en % de la FC max. `null` si le
 * résultat n'est pas plausible (hors 100-220, ou au-dessus de la FC max).
 */
export function hrThresholdFromAverages(
  efforts: ReadonlyArray<{ durationS: number; hrAvg: number | null | undefined }>,
  hrMax?: number | null,
): number | null {
  const pts = efforts.flatMap((e) => (typeof e.hrAvg === "number" && e.hrAvg > 0 && e.durationS > 0 ? [[e.durationS / 60, e.hrAvg * (e.durationS / 60)] as const] : []));
  if (pts.length < 2) return null;
  const durations = pts.map((p) => p[0]);
  if (Math.max(...durations) < 1.3 * Math.min(...durations)) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const slope = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx;
  const v = Math.round(slope * HR_THRESHOLD_FACTOR);
  return v >= 100 && v <= 220 && !(typeof hrMax === "number" && hrMax > 0 && v > hrMax) ? v : null;
}

// ── Courbe vitesse / durée ───────────────────────────────────────────────────

export interface CsCurvePoint {
  /** Durée (s). */
  t: number;
  /** Modèle vitesse critique : v = VC + D′ / t. */
  csModel: number;
  /** Loi de puissance (Riegel) : v = S × t^(E − 1). */
  powerLaw: number;
}

/** Courbes de 2 à 60 min (échelle régulière en logarithme), en km/h. */
export function csCurve(p: { csKmh: number; dprimeM: number; e: number; riegelS: number }, fromS = 120, toS = 3600, steps = 48): CsCurvePoint[] {
  if (!(p.csKmh > 0) || !(p.riegelS > 0) || !(toS > fromS) || steps < 2) return [];
  return Array.from({ length: steps }, (_, i) => {
    const t = Math.round(fromS * Math.pow(toS / fromS, i / (steps - 1)));
    return { t, csModel: p.csKmh + (p.dprimeM / t) * 3.6, powerLaw: p.riegelS * Math.pow(t, p.e - 1) };
  });
}

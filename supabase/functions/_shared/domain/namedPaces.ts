/**
 * Les 7 allures de course d'un athlète : endurance fondamentale, zone 2, SV1,
 * tempo, SV2, VO2max, VMA / sprint.
 *
 * Calcul (validé par Hugo le 2026-11-29) : ancré sur les seuils quand la
 * vitesse critique est connue, VMA pour VO2max et sprint.
 *
 *   EF            80–90 % de la vitesse au seuil 1
 *   Zone 2        90–100 % de la vitesse au seuil 1
 *   SV1           98–102 % de la vitesse au seuil 1
 *   Tempo         entre seuil 1 et VC (du quart aux trois quarts de l'écart)
 *   SV2           98–102 % de la VC
 *   VO2max        95–100 % de la VMA
 *   VMA / sprint  100–110 % de la VMA
 *
 * Sans VC, les cinq premières se replient en % VMA (60–68, 68–75, 75–80,
 * 80–87, 87–92). Seuil 1 inconnu : VC × 0,84 (`DEFAULT_S1_FACTOR`).
 * Sources : Seiler (modèle à 3 zones), Rivet (seuil 1 ≈ 0,82–0,85 VC),
 * Jones & Vanhatalo (VC ≈ limite haute du domaine lourd, proche de SV2),
 * Billat (VO2max ≈ 95–100 % VMA).
 *
 * Le coach peut fixer une allure pour un athlète : référence « Allure SV1 »
 * (km/h) du profil sportif, prioritaire sur le calcul.
 */

import { DEFAULT_S1_FACTOR } from "./criticalSpeed.ts";
import { isVcEstimated } from "./vcEstimate.ts";

export type NamedPaceKey = "ef" | "z2" | "sv1" | "tempo" | "sv2" | "vo2max" | "vma";

export interface NamedPaceDef {
  key: NamedPaceKey;
  /** « Endurance fondamentale ». */
  label: string;
  /** « EF », pour les repères courts (« ≈ allure EF »). */
  short: string;
  /** Nom de la référence qui fixe l'allure à la main (km/h). */
  refName: string;
}

export const NAMED_PACES: readonly NamedPaceDef[] = [
  { key: "ef", label: "Endurance fondamentale", short: "EF", refName: "Allure EF" },
  { key: "z2", label: "Zone 2", short: "zone 2", refName: "Allure Z2" },
  { key: "sv1", label: "SV1", short: "SV1", refName: "Allure SV1" },
  { key: "tempo", label: "Tempo", short: "tempo", refName: "Allure tempo" },
  { key: "sv2", label: "SV2", short: "SV2", refName: "Allure SV2" },
  { key: "vo2max", label: "VO2max", short: "VO2max", refName: "Allure VO2max" },
  { key: "vma", label: "VMA / sprint", short: "VMA", refName: "Allure VMA" },
];

/** Noms des 7 références d'allure fixée (à ne pas lister en métriques personnalisées). */
export const NAMED_PACE_REF_NAMES: ReadonlySet<string> = new Set(NAMED_PACES.map((p) => p.refName));

export interface NamedPaceInputs {
  vmaKmh?: number | null;
  csKmh?: number | null;
  /** Vitesse au seuil 1 ; absente : VC × 0,84. */
  s1Kmh?: number | null;
  /** Allures fixées par le coach (km/h). */
  overrides?: Partial<Record<NamedPaceKey, number | null>>;
}

export type NamedPaceSource = "seuils" | "vma" | "coach";

export interface NamedPace extends NamedPaceDef {
  /** Fourchette de vitesse (km/h) ; égales quand le coach a fixé une valeur. */
  minKmh: number;
  maxKmh: number;
  source: NamedPaceSource;
  /** « 80–90 % du seuil 1 », « fixée par le coach ». */
  rule: string;
}

const pos = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/** Bornes en % VMA du repli sans VC. */
const VMA_FALLBACK: Record<"ef" | "z2" | "sv1" | "tempo" | "sv2", [number, number]> = {
  ef: [60, 68],
  z2: [68, 75],
  sv1: [75, 80],
  tempo: [80, 87],
  sv2: [87, 92],
};

/**
 * Les allures calculables, dans l'ordre (EF → VMA). Une allure sans donnée
 * suffisante est absente de la liste.
 */
export function namedPaces(inp: NamedPaceInputs): NamedPace[] {
  const vma = pos(inp.vmaKmh);
  const cs = pos(inp.csKmh);
  const s1 = cs ? (pos(inp.s1Kmh) ?? cs * DEFAULT_S1_FACTOR) : null;

  const computed = (key: NamedPaceKey): Omit<NamedPace, keyof NamedPaceDef> | null => {
    if (key === "vo2max") return vma ? { minKmh: vma * 0.95, maxKmh: vma, source: "vma", rule: "95–100 % VMA" } : null;
    if (key === "vma") return vma ? { minKmh: vma, maxKmh: vma * 1.1, source: "vma", rule: "100–110 % VMA" } : null;
    if (cs && s1) {
      switch (key) {
        case "ef": return { minKmh: s1 * 0.8, maxKmh: s1 * 0.9, source: "seuils", rule: "80–90 % du seuil 1" };
        case "z2": return { minKmh: s1 * 0.9, maxKmh: s1, source: "seuils", rule: "90–100 % du seuil 1" };
        case "sv1": return { minKmh: s1 * 0.98, maxKmh: s1 * 1.02, source: "seuils", rule: "98–102 % du seuil 1" };
        case "tempo": {
          const gap = cs - s1;
          return { minKmh: s1 + gap * 0.25, maxKmh: s1 + gap * 0.75, source: "seuils", rule: "entre seuil 1 et VC" };
        }
        case "sv2": return { minKmh: cs * 0.98, maxKmh: cs * 1.02, source: "seuils", rule: "98–102 % VC" };
      }
    }
    if (vma) {
      const [a, b] = VMA_FALLBACK[key as keyof typeof VMA_FALLBACK];
      return { minKmh: (vma * a) / 100, maxKmh: (vma * b) / 100, source: "vma", rule: `${a}–${b} % VMA` };
    }
    return null;
  };

  const out: NamedPace[] = [];
  for (const def of NAMED_PACES) {
    const fixed = pos(inp.overrides?.[def.key]);
    if (fixed) {
      out.push({ ...def, minKmh: fixed, maxKmh: fixed, source: "coach", rule: "fixée par le coach" });
      continue;
    }
    const c = computed(def.key);
    if (c) out.push({ ...def, ...c });
  }
  return out;
}

/**
 * Clé interne (jamais une référence du profil) : vitesse au seuil 1 (km/h) de
 * la VC retenue, glissée dans la map des références par `useAthletePaceRefs`
 * pour que tous les écrans calculent les allures comme le profil sportif.
 */
export const S1_REF_KEY = "__s1_kmh";

/** Entrées du calcul tirées des références actives (VMA, VC, « Allure … »). */
export function namedPaceInputsFromRefs(
  refs: Readonly<Record<string, number>> | null | undefined,
  extra?: { csKmh?: number | null; s1Kmh?: number | null },
): NamedPaceInputs {
  const r = refs ?? {};
  const overrides: Partial<Record<NamedPaceKey, number>> = {};
  for (const p of NAMED_PACES) {
    const v = pos(r[p.refName]);
    if (v) overrides[p.key] = v;
  }
  return {
    vmaKmh: pos(r.VMA),
    // Une VC estimée depuis la VMA n'ancre pas les seuils : repli % VMA, comme sans VC.
    csKmh: pos(extra?.csKmh) ?? (isVcEstimated(r) ? null : pos(r.VC)),
    s1Kmh: pos(extra?.s1Kmh) ?? pos(r[S1_REF_KEY]),
    overrides,
  };
}

/** Écart toléré autour d'une fourchette pour nommer une allure (3 %). */
const NEAR = 0.03;

/**
 * Allure nommée d'une vitesse (km/h) : celle dont la fourchette la contient
 * (la plus proche de son milieu si plusieurs), sinon la plus proche à moins
 * de 3 %. `null` hors de toutes les fourchettes.
 */
export function namedPaceOfSpeed(kmh: number | null | undefined, paces: readonly NamedPace[]): NamedPace | null {
  const v = pos(kmh);
  if (!v || paces.length === 0) return null;
  let best: NamedPace | null = null;
  let bestScore = Infinity;
  for (const p of paces) {
    const lo = Math.min(p.minKmh, p.maxKmh);
    const hi = Math.max(p.minKmh, p.maxKmh);
    const outside = v < lo ? (lo - v) / v : v > hi ? (v - hi) / v : 0;
    if (outside > NEAR) continue;
    // Dedans d'abord (score < 1), puis au plus près du milieu.
    const score = (outside > 0 ? 1 + outside : 0) + Math.abs(v - (lo + hi) / 2) / v / 10;
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/**
 * Intensité usuelle de chaque allure en % VMA (milieu du repli sans VC, 102 %
 * pour VMA / sprint) : sert quand l'athlète n'a ni VMA ni VC (charge, couleur).
 */
export const NAMED_PACE_VMA_PCT: Readonly<Record<NamedPaceKey, number>> = {
  ef: 64, z2: 72, sv1: 78, tempo: 84, sv2: 90, vo2max: 97, vma: 105,
};

/** Vrai pour une clé d'allure connue (« sv2 »…), utile pour lire une cible enregistrée. */
export function isNamedPaceKey(v: unknown): v is NamedPaceKey {
  return typeof v === "string" && NAMED_PACES.some((p) => p.key === v);
}

/** Définition d'une allure (libellés), `null` pour une clé inconnue. */
export function namedPaceDef(key: string | null | undefined): NamedPaceDef | null {
  return NAMED_PACES.find((p) => p.key === key) ?? null;
}

/**
 * Fourchette de vitesse (km/h) d'une allure nommée pour un athlète : cible
 * « zone d'allure » d'une séance (« SV2 »). `null` sans donnée suffisante :
 * l'écran affiche alors le nom seul, jamais une allure inventée.
 */
export function namedPaceSpeedRange(
  key: string | null | undefined,
  refs: Readonly<Record<string, number>> | null | undefined,
): NamedPace | null {
  if (!isNamedPaceKey(key)) return null;
  return namedPaces(namedPaceInputsFromRefs(refs)).find((p) => p.key === key) ?? null;
}

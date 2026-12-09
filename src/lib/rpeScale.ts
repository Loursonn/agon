import { C } from "@/lib/theme";

/**
 * Une seule règle de couleur pour les notes d'effort (audit ERGON A10).
 * Vert, orange, rouge des feux (tokens), jamais d'autre teinte.
 * - RPE 1-10 : du vert (facile) au rouge (dur) — 1-4 vert, 5-7 orange, 8-10 rouge.
 * - Forme 1-5 : du rouge (très dure) au vert (excellente) — 1-2 rouge, 3 orange, 4-5 vert.
 */
export type FeuLevel = "vert" | "orange" | "rouge";

const FEU_COLOR: Record<FeuLevel, string> = { vert: C.g, orange: C.o, rouge: C.r };
const FEU_BG: Record<FeuLevel, string> = { vert: C.gS, orange: C.oS, rouge: C.rS };

export function feuColor(level: FeuLevel): string { return FEU_COLOR[level]; }
export function feuBg(level: FeuLevel): string { return FEU_BG[level]; }

export function rpeLevel(v: number): FeuLevel { return v <= 4 ? "vert" : v <= 7 ? "orange" : "rouge"; }
export function rpeColor(v: number): string { return feuColor(rpeLevel(v)); }
export function rpeBg(v: number): string { return feuBg(rpeLevel(v)); }

export function formeLevel(v: number): FeuLevel { return v <= 2 ? "rouge" : v === 3 ? "orange" : "vert"; }
export function formeColor(v: number): string { return feuColor(formeLevel(v)); }

/** Mot sous chaque note de RPE : échelle de Foster, jeu unique (décision 2026-12-09). */
export const RPE_LABELS: Record<number, string> = {
  1: "Repos total", 2: "Très facile", 3: "Facile", 4: "Assez difficile",
  5: "Difficile", 6: "Difficile+", 7: "Difficile++", 8: "Très difficile",
  9: "Très difficile+", 10: "Maximal",
};

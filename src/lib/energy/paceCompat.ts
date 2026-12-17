import type { EnergyTarget } from "@/types/energy";
import { namedPaceSpeedRange } from "@shared/domain/namedPaces";

export type PaceTarget = Extract<EnergyTarget, { kind: "pace" }>;

/**
 * Bornes d'une cible d'allure, en secondes par km.
 *
 * L'éditeur d'intervalles a longtemps écrit `{ min, max }` alors que le format
 * canonique (et tous les consommateurs) attendent `{ min_s_per_unit,
 * max_s_per_unit }` : les allures saisies ne s'affichaient jamais et les durées
 * estimées tombaient à NaN. On lit donc les deux formes pour rester compatible
 * avec les séances déjà enregistrées.
 */
export function paceBounds(target: PaceTarget): { min: number; max: number } {
  const legacy = target as unknown as { min?: number; max?: number };
  return {
    min: target.min_s_per_unit ?? legacy.min ?? 0,
    max: target.max_s_per_unit ?? legacy.max ?? 0,
  };
}

export type PaceZoneTarget = Extract<EnergyTarget, { kind: "pace_zone" }>;

/**
 * Cible « zone d'allure » (« SV2 ») traduite en allure de l'athlète (s/km),
 * pour que durées, zones de couleur, km et charge la traitent comme une allure.
 * `null` sans référence suffisante (VMA / VC) : jamais d'allure inventée.
 */
export function paceZoneAsPace(
  target: PaceZoneTarget,
  refs: Readonly<Record<string, number>> | null | undefined,
): PaceTarget | null {
  const p = namedPaceSpeedRange(target.zone, refs);
  if (!p) return null;
  return { kind: "pace", unit: "min_per_km", min_s_per_unit: 3600 / p.maxKmh, max_s_per_unit: 3600 / p.minKmh };
}

/** La cible telle que les calculs la lisent : une zone d'allure devient l'allure de l'athlète. */
export function concreteTarget<T extends EnergyTarget | null | undefined>(
  target: T,
  refs: Readonly<Record<string, number>> | null | undefined,
): T | PaceTarget {
  if (target && target.kind === "pace_zone") return paceZoneAsPace(target, refs) ?? target;
  return target;
}

/**
 * Allure chiffrée d'une cible exprimée sans allure : zone (« Allure EF ») ou
 * % d'une vitesse de référence autre que la VMA (« 60–70 % VC »), avec les
 * références de l'athlète. `null` si la cible est déjà une allure, en % VMA
 * (équivalences propres) ou si la référence manque.
 */
export function paceOfRelativeTarget(
  target: EnergyTarget | null | undefined,
  refs: Readonly<Record<string, number>> | null | undefined,
): PaceTarget | null {
  if (!target) return null;
  if (target.kind === "pace_zone") return paceZoneAsPace(target, refs);
  if (target.kind !== "pace_test_pct" || /vma/i.test(target.test_metric ?? "")) return null;
  const ref = target.test_metric ? refs?.[target.test_metric] : undefined;
  if (!ref || !Number.isFinite(ref) || ref <= 0 || !(target.min > 0) || !(target.max > 0)) return null;
  return { kind: "pace", unit: "min_per_km", min_s_per_unit: 3600 / ((ref * target.max) / 100), max_s_per_unit: 3600 / ((ref * target.min) / 100) };
}

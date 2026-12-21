/**
 * Repli « % VC » sans vitesse critique : on l'estime depuis la VMA.
 *
 * Littérature : la vitesse critique (VC) vaut environ 80 à 90 % de la VMA
 * (Jones & Vanhatalo ; Billat). On retient le milieu, 0,85 — même valeur que
 * le repli du km prévisionnel (`plannedRunKm.ts`).
 *
 * L'estimation est toujours signalée : `withEstimatedVc` pose le marqueur
 * `VC_ESTIMATED_KEY` dans la map des références, les écrans affichent alors
 * « ≈ » et « VC estimée depuis la VMA ». Les 7 allures nommées l'ignorent
 * (elles ont déjà leur propre repli en % VMA, `namedPaces.ts`).
 */

/** VC ≈ 0,85 × VMA (fourchette de la littérature : 0,80–0,90). */
export const VC_FROM_VMA_FACTOR = 0.85;

/** Libellé affiché partout où une allure en % VC repose sur cette estimation. */
export const VC_ESTIMATED_LABEL = "VC estimée depuis la VMA";

/** Clé interne (jamais une référence du profil) : la VC de la map vient de la VMA. */
export const VC_ESTIMATED_KEY = "__vc_estimated";

const pos = (v: number | null | undefined): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;

/** VC estimée (km/h) depuis la VMA, `null` sans VMA. */
export function estimateVcFromVma(vmaKmh: number | null | undefined): number | null {
  const vma = pos(vmaKmh);
  return vma ? vma * VC_FROM_VMA_FACTOR : null;
}

/**
 * Références avec une VC : celle de l'athlète si elle existe, sinon estimée
 * depuis sa VMA (marqueur posé). Sans VC ni VMA : inchangées.
 */
export function withEstimatedVc<T extends Readonly<Record<string, number>>>(refs: T): T {
  if (pos(refs.VC)) return refs;
  const vc = estimateVcFromVma(refs.VMA);
  if (!vc) return refs;
  return { ...refs, VC: vc, [VC_ESTIMATED_KEY]: 1 };
}

/** La VC de ces références est une estimation depuis la VMA. */
export function isVcEstimated(refs: Readonly<Record<string, number>> | null | undefined): boolean {
  return !!refs && pos(refs[VC_ESTIMATED_KEY]) !== null && pos(refs.VC) !== null;
}

/** Cette cible est un % de VC dont la vitesse de référence est estimée. */
export function usesEstimatedVc(
  testMetric: string | null | undefined,
  refs: Readonly<Record<string, number>> | null | undefined,
): boolean {
  return /^vc$/i.test(String(testMetric ?? "").trim()) && isVcEstimated(refs);
}

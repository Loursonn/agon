/**
 * Source des valeurs de FC (FC max, FC repos, SV1, SV2) et règle de priorité.
 *
 * Aujourd'hui, ces valeurs vivent à plusieurs endroits ; l'app n'en utilise
 * qu'une par grandeur. Règle (identique côté coach et côté athlète) :
 *
 * - **FC max** : la référence active `FCmax` (la dernière enregistrée, par le
 *   coach, un test, ou le profil VC une fois validée par le coach). La FC max
 *   atteinte aux tests VC n'est qu'une *proposition* tant que le coach ne la
 *   valide pas ; on la signale quand elle est plus haute.
 * - **FC repos** : la moyenne des 7 dernières nuits de la montre ; à défaut,
 *   la référence active `FCrepos`. C'est ce que montre l'écran athlète.
 * - **SV1 / SV2** : le modèle « 3 zones » actif (saisi par le coach ou venu
 *   d'un test) ; à défaut, les références `SV1` / `SV2`.
 *
 * Pur : ne lit rien, ne fait que classer des candidats.
 */

export type HrMetric = "fcmax" | "fcrep" | "sv1" | "sv2";
/** D'où vient une valeur. */
export type HrOrigin = "test_vc" | "test" | "coach" | "athlete" | "watch" | "reference";
/** Où elle est stockée : détermine la priorité. */
export type HrStore = "reference" | "watch" | "zone_model" | "test_vc_proposal";

export interface HrCandidate {
  store: HrStore;
  origin: HrOrigin;
  value: number;
  /** « YYYY-MM-DD » si connu. */
  day?: string | null;
}

export type HrCandidateStatus = "used" | "overridden" | "proposal";

export interface HrResolved {
  /** Valeur utilisée par l'app, ou `null`. */
  used: (HrCandidate & { status: "used" }) | null;
  /** Les autres candidats : écartés (une source prioritaire existe) ou propositions. */
  others: Array<HrCandidate & { status: Exclude<HrCandidateStatus, "used"> }>;
}

/** Ordre de priorité des lieux de stockage, par grandeur. Un lieu absent n'est jamais utilisé. */
export const HR_PRIORITY: Readonly<Record<HrMetric, readonly HrStore[]>> = {
  fcmax: ["reference"],
  fcrep: ["watch", "reference"],
  sv1: ["zone_model", "reference"],
  sv2: ["zone_model", "reference"],
};

/** La règle en une phrase, affichée à l'écran. */
export const HR_RULE_TEXT: Readonly<Record<HrMetric, string>> = {
  fcmax: "La FC max enregistrée dans le profil est utilisée partout. Celle des tests VC est proposée : tu la valides, ou non.",
  fcrep: "La moyenne de la montre (7 dernières nuits) passe avant la valeur saisie, comme sur l'écran de l'athlète.",
  sv1: "Le modèle à 3 zones en cours (saisi ou venu d'un test) passe avant la valeur saisie au profil.",
  sv2: "Le modèle à 3 zones en cours (saisi ou venu d'un test) passe avant la valeur saisie au profil.",
};

export function resolveHrValue(metric: HrMetric, candidates: ReadonlyArray<HrCandidate | null | undefined>): HrResolved {
  const order = HR_PRIORITY[metric];
  const valid = candidates.filter((c): c is HrCandidate => !!c && Number.isFinite(c.value) && c.value > 0);
  const rank = (c: HrCandidate) => { const i = order.indexOf(c.store); return i < 0 ? Infinity : i; };
  const sorted = [...valid].sort((a, b) => rank(a) - rank(b));
  const first = sorted[0];
  if (!first || rank(first) === Infinity) {
    return { used: null, others: sorted.map((c) => ({ ...c, status: "proposal" as const })) };
  }
  return {
    used: { ...first, status: "used" },
    others: sorted.slice(1).map((c) => ({ ...c, status: rank(c) === Infinity ? ("proposal" as const) : ("overridden" as const) })),
  };
}

export const HR_ORIGIN_LABEL: Readonly<Record<HrOrigin, string>> = {
  test_vc: "Test VC", test: "Test", coach: "Saisie coach", athlete: "Saisie athlète", watch: "Montre", reference: "Référence",
};

/** Origine d'une référence active : profil VC (`notes`), test, athlète, coach. */
export function referenceOrigin(ref: { notes?: string | null; testSessionId?: string | null; createdBy?: string | null }, athleteId: string): HrOrigin {
  if (ref.notes === "profil VC") return "test_vc";
  if (ref.testSessionId) return "test";
  if (ref.createdBy && ref.createdBy === athleteId) return "athlete";
  if (ref.createdBy) return "coach";
  return "reference";
}

/**
 * Onglets de la fiche athlète côté coach (chantier 5 de l'audit UI du 29/11) :
 * les mêmes cinq onglets sur ordinateur et sur téléphone, et les sous-vues
 * de « Suivi » et « Profil » (paramètre `?view=`).
 *
 * Les anciennes adresses (`retours`, `wellness`, `sante`, `donnees`, `review`,
 * `tests`, `profil-sportif`, `fiches`, `staff`) redirigent vers l'onglet et la
 * sous-vue qui les remplacent : `legacyAthleteTabTarget`.
 */

export type AthleteTabKey = "planning" | "programmation" | "suivi" | "profil" | "hyrox";

// Chantier ergo 1 (13/12) : HYROX n'est plus un onglet, c'est une sous-vue de Suivi.
export const ATHLETE_TABS: { key: AthleteTabKey; label: string; hyroxOnly?: boolean }[] = [
  { key: "planning", label: "Planning" },
  { key: "programmation", label: "Programmation" },
  { key: "suivi", label: "Suivi" },
  { key: "profil", label: "Profil" },
];

/** Onglets affichés : HYROX seulement si l'athlète est suivi en HYROX. */
export function visibleAthleteTabs(isHyroxAthlete: boolean | null | undefined) {
  return ATHLETE_TABS.filter((t) => !t.hyroxOnly || !!isHyroxAthlete);
}

// Chantier ergo 1 (13/12) : Wellness fusionné dans Santé, Historique dans Profil, HYROX ici.
export const SUIVI_VIEWS = [
  { key: "retours", label: "Retours" },
  { key: "sante", label: "Santé" },
  { key: "hyrox", label: "HYROX", hyroxOnly: true },
  { key: "bilan", label: "Bilan de la semaine", short: "Bilan" },
] as const;
export type SuiviView = (typeof SUIVI_VIEWS)[number]["key"];

/** Sous-vues de Suivi affichées : HYROX seulement si l'athlète est suivi en HYROX. */
export function visibleSuiviViews(isHyroxAthlete: boolean | null | undefined) {
  return SUIVI_VIEWS.filter((v) => !("hyroxOnly" in v) || !!isHyroxAthlete);
}

export const PROFIL_VIEWS = [
  { key: "sportif", label: "Profil sportif" },
  { key: "general", label: "Profil général" },
  { key: "testing", label: "Tests" },
  { key: "fiches", label: "Fiches" },
  { key: "staff", label: "Coachs & staff" },
  { key: "historique", label: "Historique" },
] as const;
export type ProfilView = (typeof PROFIL_VIEWS)[number]["key"];

/** Sous-vue de Suivi lue dans `?view=` (Retours par défaut). */
export function suiviView(raw: string | null | undefined): SuiviView {
  if (raw === "wellness") return "sante";
  return SUIVI_VIEWS.some((v) => v.key === raw) ? (raw as SuiviView) : "retours";
}

/** Sous-vue de Profil lue dans `?view=` (Profil sportif par défaut ; l'ancien `strategie` vit dans Profil général). */
export function profilView(raw: string | null | undefined): ProfilView {
  if (raw === "strategie") return "general";
  return PROFIL_VIEWS.some((v) => v.key === raw) ? (raw as ProfilView) : "sportif";
}

/** Sous-vues de l'onglet (vide pour Planning, Programmation, HYROX : ils gardent les leurs). */
/** `short` : libellé au téléphone, quand le libellé complet ne tient pas. */
export function subViewsOf(tab: string, isHyroxAthlete?: boolean | null): readonly { key: string; label: string; short?: string }[] {
  if (tab === "suivi") return visibleSuiviViews(isHyroxAthlete);
  if (tab === "profil") return PROFIL_VIEWS;
  return [];
}

export const LEGACY_ATHLETE_SEGMENTS = [
  "retours", "wellness", "sante", "donnees", "review", "tests", "profil-sportif", "fiches", "staff",
] as const;
export type LegacyAthleteSegment = (typeof LEGACY_ATHLETE_SEGMENTS)[number];

/**
 * Adresse (relative à `/coach/athletes/:id/`) qui remplace une ancienne
 * adresse de la fiche, en gardant ses autres paramètres (`week`, `detail`…).
 * Ex. `retours?vue=wellness` → `suivi?view=wellness`.
 */
export function legacyAthleteTabTarget(segment: LegacyAthleteSegment, search: string): string {
  const params = new URLSearchParams(search);
  const vue = params.get("vue");
  const oldView = params.get("view");
  params.delete("vue");
  params.delete("view");

  let tab: "suivi" | "profil";
  let view: string;
  switch (segment) {
    case "retours":
      tab = "suivi";
      view = vue === "wellness" || vue === "sante" ? "sante" : "retours";
      break;
    case "wellness": tab = "suivi"; view = "sante"; break;
    case "sante": tab = "suivi"; view = "sante"; break;
    case "donnees": tab = "profil"; view = "historique"; break;
    case "review": tab = "suivi"; view = "bilan"; break;
    case "tests": tab = "profil"; view = "testing"; break;
    case "profil-sportif": tab = "profil"; view = profilView(oldView); break;
    case "fiches": tab = "profil"; view = "fiches"; break;
    case "staff": tab = "profil"; view = "staff"; break;
  }

  const rest = params.toString();
  const defaultView = tab === "suivi" ? "retours" : "sportif";
  const query = [view === defaultView ? "" : `view=${view}`, rest].filter(Boolean).join("&");
  return query ? `${tab}?${query}` : tab;
}

/**
 * Onglets de la fiche athlète côté coach (chantier 5 de l'audit UI du 29/11) :
 * les mêmes cinq onglets sur ordinateur et sur téléphone, et les sous-vues
 * de « Suivi » et « Profil » (paramètre `?view=`).
 *
 * Les anciennes adresses (`retours`, `wellness`, `sante`, `donnees`, `review`,
 * `tests`, `profil-sportif`, `fiches`, `staff`) redirigent vers l'onglet et la
 * sous-vue qui les remplacent : `legacyAthleteTabTarget`.
 */

export type AthleteTabKey = "planning" | "programmation" | "suivi" | "profil" | "dossier" | "hyrox";

// Chantier ergo 1 (13/12) : HYROX n'est plus un onglet, c'est une sous-vue de Suivi.
// Ergo (16/12) : Dossier quitte Profil et devient un onglet à part, rangé à
// droite à l'ordinateur (`right`) : le sportif à gauche, le dossier à droite.
export const ATHLETE_TABS: { key: AthleteTabKey; label: string; hyroxOnly?: boolean; right?: boolean }[] = [
  { key: "planning", label: "Planning" },
  { key: "programmation", label: "Programmation" },
  { key: "suivi", label: "Suivi" },
  { key: "profil", label: "Profil" },
  { key: "dossier", label: "Paramètres de l'athlète", right: true },
];

/** Onglets affichés : HYROX seulement si l'athlète est suivi en HYROX. */
export function visibleAthleteTabs(isHyroxAthlete: boolean | null | undefined) {
  return ATHLETE_TABS.filter((t) => !t.hyroxOnly || !!isHyroxAthlete);
}

// Chantier ergo 1 (13/12) : Wellness fusionné dans Santé, Historique dans Profil, HYROX ici.
// Calendrier unique (16/12) : Retours devient la vue par défaut de l'onglet Planning.
export const SUIVI_VIEWS = [
  { key: "performance", label: "Performance" },
  { key: "sante", label: "Santé" },
  { key: "hyrox", label: "Hyrox", hyroxOnly: true },
  { key: "bilan", label: "Bilan de la semaine", short: "Bilan" },
  { key: "periode", label: "Bilan 4 semaines", short: "4 semaines" },
] as const;
export type SuiviView = (typeof SUIVI_VIEWS)[number]["key"];

/** Sous-vues de Suivi affichées : HYROX seulement si l'athlète est suivi en HYROX. */
export function visibleSuiviViews(isHyroxAthlete: boolean | null | undefined) {
  return SUIVI_VIEWS.filter((v) => !("hyroxOnly" in v) || !!isHyroxAthlete);
}

// Chantier ergo 3 (13/12) : 6 sous-vues → 3. Athlète remplace Profil général
// et Profil sportif ; Performance a son sommaire à gauche ; Dossier regroupe
// Fiches, Coachs & staff et Historique.
export const PROFIL_VIEWS = [
  { key: "athlete", label: "Athlète" },
  { key: "performance", label: "Performance" },
] as const;
export type ProfilView = (typeof PROFIL_VIEWS)[number]["key"];

/** Sections de Performance (`?s=`), sommaire à gauche. */
export const PERF_SECTIONS = [
  { key: "cardio", label: "Cardio", sub: "Seuils, zones FC, allures" },
  { key: "force", label: "Force", sub: "1RM et records" },
  { key: "puissance", label: "Puissance", sub: "Explosivité, vitesse" },
  { key: "tests", label: "Tests", sub: "À remplir, historique" },
  { key: "metriques", label: "Mes métriques", sub: "Métriques personnalisées" },
] as const;
export type PerfSection = (typeof PERF_SECTIONS)[number]["key"];

/** Sous-vues de l'onglet Dossier (`?view=`) : Historique est coupé en deux. */
export const DOSSIER_VIEWS = [
  { key: "fiches", label: "Fiches" },
  { key: "staff", label: "Coachs & staff", short: "Staff" },
  { key: "entrainements", label: "Historique d'entraînement", short: "Entraînements" },
  { key: "wellness", label: "Historique wellness", short: "Wellness" },
] as const;
export type DossierView = (typeof DOSSIER_VIEWS)[number]["key"];

/** Anciennes sous-vues de Profil → nouvelle sous-vue et section. */
const OLD_PROFIL_VIEWS: Record<string, { view: ProfilView; s?: string }> = {
  general: { view: "athlete" },
  strategie: { view: "athlete" },
  sportif: { view: "performance", s: "cardio" },
  testing: { view: "performance", s: "tests" },
};

/** Ancienne sous-vue de Profil (`?view=`) : sa nouvelle place, sinon null. */
export function oldProfilTarget(raw: string | null | undefined): { view: ProfilView; s?: string } | null {
  return raw ? OLD_PROFIL_VIEWS[raw] ?? null : null;
}

/**
 * Ancienne adresse Profil du dossier (`?view=dossier&s=…`, `?view=fiches`,
 * `staff`, `historique`) → sous-vue de l'onglet Dossier, sinon null.
 */
export function oldProfilDossierTarget(view: string | null | undefined, s: string | null | undefined): DossierView | null {
  const key = view === "dossier" ? s ?? "fiches" : view;
  if (key === "fiches" || key === "staff") return key;
  if (key === "historique") return "entrainements";
  return view === "dossier" ? "fiches" : null;
}

export function perfSection(raw: string | null | undefined): PerfSection {
  return PERF_SECTIONS.some((v) => v.key === raw) ? (raw as PerfSection) : "cardio";
}

/** Sous-vue de Dossier lue dans `?view=` (Fiches par défaut). */
export function dossierView(raw: string | null | undefined): DossierView {
  if (raw === "historique") return "entrainements";
  return DOSSIER_VIEWS.some((v) => v.key === raw) ? (raw as DossierView) : "fiches";
}

/** Sous-vue de Suivi lue dans `?view=` (Performance par défaut, 17/12 ; Retours est passé dans Planning le 16/12). */
export function suiviView(raw: string | null | undefined): SuiviView {
  if (raw === "wellness") return "sante";
  return SUIVI_VIEWS.some((v) => v.key === raw) ? (raw as SuiviView) : "performance";
}

/** Sous-vue de Profil lue dans `?view=` (Athlète par défaut ; les anciennes sont converties). */
export function profilView(raw: string | null | undefined): ProfilView {
  const old = oldProfilTarget(raw);
  if (old) return old.view;
  return PROFIL_VIEWS.some((v) => v.key === raw) ? (raw as ProfilView) : "athlete";
}

/** Sous-vues de l'onglet (vide pour Planning, Programmation, HYROX : ils gardent les leurs). */
/** `short` : libellé au téléphone, quand le libellé complet ne tient pas. */
export function subViewsOf(tab: string, isHyroxAthlete?: boolean | null): readonly { key: string; label: string; short?: string }[] {
  if (tab === "suivi") return visibleSuiviViews(isHyroxAthlete);
  if (tab === "profil") return PROFIL_VIEWS;
  if (tab === "dossier") return DOSSIER_VIEWS;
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

  let tab: "planning" | "suivi" | "profil" | "dossier";
  let view: string;
  let section: string | undefined;
  switch (segment) {
    case "retours":
      // Calendrier unique (16/12) : Retours est la vue par défaut de Planning.
      if (vue === "wellness" || vue === "sante") { tab = "suivi"; view = "sante"; }
      else { tab = "planning"; view = "retours"; }
      break;
    case "wellness": tab = "suivi"; view = "sante"; break;
    case "sante": tab = "suivi"; view = "sante"; break;
    case "donnees": tab = "dossier"; view = "entrainements"; break;
    case "review": tab = "suivi"; view = "bilan"; break;
    case "tests": tab = "profil"; view = "performance"; section = "tests"; break;
    case "profil-sportif": {
      const dossier = oldProfilDossierTarget(oldView, null);
      if (dossier) { tab = "dossier"; view = dossier; break; }
      const old = oldProfilTarget(oldView ?? "sportif");
      tab = "profil"; view = old?.view ?? profilView(oldView); section = old?.s;
      break;
    }
    case "fiches": tab = "dossier"; view = "fiches"; break;
    case "staff": tab = "dossier"; view = "staff"; break;
  }

  if (section) params.set("s", section);
  const rest = params.toString();
  const defaultView = tab === "planning" ? "retours" : tab === "suivi" ? "performance" : tab === "dossier" ? "fiches" : "athlete";
  const query = [view === defaultView ? "" : `view=${view}`, rest].filter(Boolean).join("&");
  return query ? `${tab}?${query}` : tab;
}

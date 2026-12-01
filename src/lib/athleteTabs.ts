/** Règles de navigation de l'app athlète : onglets affichés et onglet actif. */

/** Nutrition : stratégie posée par le coach, ou repas déjà saisis (décision d'Hugo, 01/12/2026). */
export function showNutritionTab(strategy: unknown, log: Record<string, unknown> | null | undefined): boolean {
  return !!strategy || Object.keys(log ?? {}).length > 0;
}

export type AthleteTab = "" | "program" | "progres" | "alim" | "profil";

/** Pages ouvertes depuis un onglet : l'onglet parent reste actif. */
const PARENT: Record<string, AthleteTab> = {
  zones: "progres", sante: "progres", test: "progres", hyrox: "progres", "cycle-bilan": "progres",
  montres: "profil",
};

/** Onglet actif d'après l'adresse (/athlete/program/activity/:id → program). */
export function activeAthleteTab(pathname: string): AthleteTab {
  const seg = pathname.split("/").filter(Boolean)[1] ?? "";
  if (seg === "program" || seg === "progres" || seg === "alim" || seg === "profil") return seg;
  return PARENT[seg] ?? "";
}

export type ProgresView = "tendances" | "tests" | "hyrox";

/** Vue de Progrès demandée par l'adresse ; HYROX seulement si le suivi est activé. */
export function progresView(param: string | null, hyrox: boolean): ProgresView {
  if (param === "tests") return "tests";
  if (param === "hyrox" && hyrox) return "hyrox";
  return "tendances";
}

/** Anciennes adresses (/athlete/test?valeur=…, /athlete/hyrox?race=…) → Progrès, paramètres gardés. */
export function progresRedirect(view: ProgresView, search: string): string {
  const p = new URLSearchParams(search);
  p.set("onglet", view);
  return `/athlete/progres?${p.toString()}`;
}

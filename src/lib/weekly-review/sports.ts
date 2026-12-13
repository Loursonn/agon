import {
  SPORT_FAMILIES,
  SPORT_FAMILY_LABEL,
  familyLabel,
  groupCarried,
  isBikeSport,
  sportFamilyOf,
  type FamilyVolume,
  type SportFamily,
} from "@shared/domain/sportFamily";

/**
 * Répartition de la semaine par sport (bilan de la semaine, Hugo 13/12/2026).
 * Le classement des sports vit dans `@shared/domain/sportFamily` ; ici,
 * seulement ce que l'affichage du bilan ajoute (couleurs, réglage).
 */
export { isBikeSport };
export const WEEK_SPORTS = SPORT_FAMILIES;
export type WeekSport = SportFamily;
export const WEEK_SPORT_LABEL = SPORT_FAMILY_LABEL;
export const weekSportOf = sportFamilyOf;

/** Temps réalisé d'un sport dans la semaine (`km` absent des bilans d'avant le 13/12). */
export interface SportShare {
  sport: WeekSport;
  minutes: number;
  km?: number | null;
}

/**
 * Réglage de l'athlète (Paramètres) : sports portés en un seul total, ou sport
 * par sport. Le coach voit toujours le détail.
 */
export type CarriedView = "group" | "detail";

/** Lignes à afficher : familles (détail) ou sports portés fondus en un total. */
export function sportRows(sports: readonly SportShare[] | null | undefined, view: CarriedView): FamilyVolume[] {
  const rows: FamilyVolume[] = (sports ?? []).map((s) => ({ family: s.sport, minutes: s.minutes, km: s.km ?? null }));
  return view === "group" ? groupCarried(rows) : rows;
}

export const sportRowLabel = familyLabel;

/** « 4 h 30 course · 2 h muscu · 1 h vélo » (minutes arrondies, les plus longues d'abord). */
export function sportsLine(sports: readonly SportShare[] | null | undefined, fmt: (min: number) => string, view: CarriedView = "detail"): string {
  return sportRows(sports, view).map((s) => `${fmt(s.minutes)} ${familyLabel(s.family).toLowerCase()}`).join(" · ");
}

/**
 * Couleur de chaque famille (charte : muscu = or, course = ardoise, HYROX /
 * spécifique = ocre, sports portés = verts). En hexadécimal parce que l'image
 * de partage est dessinée dans un canvas, qui ne lit pas les variables CSS.
 */
export const WEEK_SPORT_COLOR: Record<WeekSport | "porte", string> = {
  course: "#33B5FF",
  muscu: "#FFC933",
  specifique: "#FF9500",
  porte: "#1FF0B0",
  velo: "#1FF0B0",
  natation: "#2EE6C5",
  rameur: "#FF7A45",
  skierg: "#F060C0",
  ski: "#E7D3A8",
  elliptique: "#66F03C",
  rando: "#A67C52",
  autre: "#8E8780",
};

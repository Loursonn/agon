/**
 * Matériel auquel l'athlète a accès (table `athlete_equipment`). Pas de ligne =
 * « non renseigné », jamais « non ». `key` est enregistré en base : ne pas le
 * renommer ; ajouter un équipement ne demande pas de migration.
 */

export interface EquipmentRow {
  athlete_id: string;
  item: string;
  has_access: boolean;
  note: string | null;
}

export const EQUIPMENT: { key: string; label: string }[] = [
  { key: "barre_disques", label: "Barre et disques" },
  { key: "rack", label: "Rack à squat" },
  { key: "halteres", label: "Haltères" },
  { key: "kettlebells", label: "Kettlebells" },
  { key: "rameur", label: "Rameur" },
  { key: "skierg", label: "SkiErg" },
  { key: "bikeerg", label: "BikeErg" },
  { key: "assault_bike", label: "Assault Bike" },
  { key: "tapis", label: "Tapis de course" },
  { key: "sled", label: "Sled" },
  { key: "sandbag", label: "Sandbag" },
  { key: "wall_ball", label: "Wall ball" },
  { key: "box", label: "Box" },
  { key: "elastiques", label: "Élastiques" },
  { key: "piste", label: "Piste" },
  { key: "piscine", label: "Piscine" },
];

/** Ligne du champ libre : le texte est dans `note`. */
export const OTHER_EQUIPMENT = "autre";

export interface EquipmentSummary {
  missing: string[];
  has: string[];
  unknown: string[];
  other: string | null;
}

/** Résumé pour le coach : ce qui manque, ce qu'il a, ce qu'on ne sait pas. */
export function equipmentSummary(rows: readonly EquipmentRow[]): EquipmentSummary {
  const by = new Map(rows.map((r) => [r.item, r]));
  const labels = (keep: (r: EquipmentRow | undefined) => boolean) =>
    EQUIPMENT.filter((e) => keep(by.get(e.key))).map((e) => e.label);
  return {
    missing: labels((r) => r?.has_access === false),
    has: labels((r) => r?.has_access === true),
    unknown: labels((r) => !r),
    other: by.get(OTHER_EQUIPMENT)?.note ?? null,
  };
}

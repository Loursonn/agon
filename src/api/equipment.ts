import type { QueryClient } from "@tanstack/react-query";
import type { EquipmentRow } from "@/lib/equipment";
import { check, db, unwrapRows } from "./client";

/** Matériel accessible à l'athlète (`athlete_equipment`), écrit par lui ou ses coachs. */

export const equipmentKeys = {
  athlete: (athleteId: string) => ["equipment", athleteId] as const,
};

export function invalidateEquipment(qc: QueryClient, athleteId: string): Promise<unknown> {
  return qc.invalidateQueries({ queryKey: equipmentKeys.athlete(athleteId) });
}

export async function listEquipment(athleteId: string): Promise<EquipmentRow[]> {
  return unwrapRows(
    await db().from("athlete_equipment").select("athlete_id, item, has_access, note").eq("athlete_id", athleteId),
    "Matériel non chargé",
  );
}

export async function saveEquipment(row: EquipmentRow): Promise<void> {
  check(await db().from("athlete_equipment").upsert(row, { onConflict: "athlete_id,item" }), "Matériel non enregistré");
}

/** L'équipement redevient « non renseigné ». */
export async function clearEquipment(athleteId: string, item: string): Promise<void> {
  check(await db().from("athlete_equipment").delete().eq("athlete_id", athleteId).eq("item", item), "Matériel non effacé");
}

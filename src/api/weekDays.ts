import type { QueryClient } from "@tanstack/react-query";
import type { WeekTemplateDay } from "@/lib/weekTemplate";
import { check, db, unwrapRows } from "./client";

/**
 * Semaine type de l'athlète (`athlete_week_days`) : une ligne par jour
 * renseigné, écrite par l'athlète ou ses coachs.
 */

export const weekDayKeys = {
  athlete: (athleteId: string) => ["weekDays", athleteId] as const,
};

export function invalidateWeekDays(qc: QueryClient, athleteId: string): Promise<unknown> {
  return qc.invalidateQueries({ queryKey: weekDayKeys.athlete(athleteId) });
}

export async function listWeekDays(athleteId: string): Promise<WeekTemplateDay[]> {
  const rows = unwrapRows(
    await db().from("athlete_week_days").select("athlete_id, dow, available, moment, max_minutes, note")
      .eq("athlete_id", athleteId).order("dow", { ascending: true }),
    "Semaine type non chargée",
  );
  return rows as unknown as WeekTemplateDay[];
}

export async function saveWeekDay(day: WeekTemplateDay): Promise<void> {
  check(await db().from("athlete_week_days").upsert(day, { onConflict: "athlete_id,dow" }), "Jour non enregistré");
}

/** Le jour redevient « non renseigné ». */
export async function clearWeekDay(athleteId: string, dow: number): Promise<void> {
  check(await db().from("athlete_week_days").delete().eq("athlete_id", athleteId).eq("dow", dow), "Jour non effacé");
}

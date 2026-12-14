import type { QueryClient } from "@tanstack/react-query";
import { addDays, type IsoDay } from "@shared/domain/dates";
import { isStepSport } from "@shared/activityFiles/stream";
import {
  chooseCriticalSpeed,
  criticalSpeedFromRuns,
  RUN_WINDOW_DAYS,
  s1SpeedKmh,
  type ChosenCriticalSpeed,
  type CriticalSpeedCandidate,
  type RunStream,
} from "@shared/domain/criticalSpeed";
import { db, unwrapRows } from "./client";

/**
 * Vitesse critique de l'athlète (calcul : `_shared/domain/criticalSpeed.ts`).
 *
 * Lit les trois sources : analyses de tests HYROX (`hyrox_test_analyses`,
 * VC et seuil 1 calculés par le moteur des tests), VC active du profil
 * sportif (`performance_logs`, métrique « VC », et « Vitesse seuil 1 » du même
 * jour quand le profil VC l'a écrite), courses des 90 derniers
 * jours (séries seconde par seconde, meilleurs efforts 3 / 6 / 12 min).
 * Lecture seule : rien n'est écrit, la VC des courses reste une proposition.
 */

export const criticalSpeedKeys = {
  all: (aid: string) => ["criticalSpeed", aid] as const,
  current: (aid: string, day: IsoDay) => ["criticalSpeed", aid, day] as const,
  retained: (aid: string, day: IsoDay) => ["criticalSpeed", aid, "retained", day] as const,
};

/** Après un test, une VC saisie ou une nouvelle course. */
export function invalidateCriticalSpeed(qc: QueryClient, athleteId: string): Promise<void> {
  return qc.invalidateQueries({ queryKey: criticalSpeedKeys.all(athleteId) });
}

export interface AthleteCriticalSpeed extends ChosenCriticalSpeed {
  /** Vitesse au seuil 1 (km/h) de la VC retenue, `null` sans VC. */
  s1Kmh: number | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/** VC d'une analyse de tests (sorties stockées du moteur). */
export function candidateFromAnalysis(row: { date: string; outputs: unknown }): CriticalSpeedCandidate | null {
  const running = (row.outputs as { scores?: { running?: { cs_kmh?: unknown; s1_kmh?: unknown } } } | null)?.scores?.running;
  const cs = num(running?.cs_kmh);
  if (!cs) return null;
  return { source: "test", day: row.date.slice(0, 10), csKmh: cs, s1Kmh: num(running?.s1_kmh) };
}

/** Analyses de tests et VC du profil : les sources de la VC retenue. */
async function retainedCandidates(athleteId: string, day: IsoDay): Promise<CriticalSpeedCandidate[]> {
  const [analyses, refs] = await Promise.all([
    unwrapRows(
      await db().from("hyrox_test_analyses").select("date, outputs").eq("athlete_id", athleteId).lte("date", day),
      "analyses de tests",
    ),
    unwrapRows(
      await db()
        .from("performance_logs")
        .select("metric_name, value, date")
        .eq("athlete_id", athleteId)
        .in("metric_name", ["VC", "Vitesse seuil 1"])
        .eq("is_active_reference", true)
        .lte("date", day),
      "vitesse critique du profil",
    ),
  ]);
  const out: CriticalSpeedCandidate[] = [];
  for (const a of analyses) {
    const c = candidateFromAnalysis(a);
    if (c) out.push(c);
  }
  // Seuil 1 écrit le même jour que la VC (profil VC rempli par les tests de course).
  const s1ByDay = new Map<string, number>();
  for (const r of refs) {
    const s1 = r.metric_name === "Vitesse seuil 1" ? num(r.value) : null;
    if (s1) s1ByDay.set(String(r.date).slice(0, 10), s1);
  }
  for (const r of refs) {
    const cs = r.metric_name === "VC" ? num(r.value) : null;
    const refDay = String(r.date).slice(0, 10);
    if (cs) out.push({ source: "reference", day: refDay, csKmh: cs, s1Kmh: s1ByDay.get(refDay) ?? null });
  }
  return out;
}

/**
 * VC retenue seule (test ou profil, la plus récente) et sa vitesse au seuil 1,
 * sans lire les séries des courses : assez léger pour chaque écran de séance.
 */
export async function getAthleteRetainedCriticalSpeed(
  athleteId: string,
  day: IsoDay,
): Promise<{ csKmh: number | null; s1Kmh: number | null }> {
  const { current } = chooseCriticalSpeed(await retainedCandidates(athleteId, day));
  return { csKmh: current?.csKmh ?? null, s1Kmh: s1SpeedKmh(current) };
}

/** VC retenue au jour `day` (sources datées au plus tard ce jour-là). */
export async function getAthleteCriticalSpeed(athleteId: string, day: IsoDay): Promise<AthleteCriticalSpeed> {
  const from = addDays(day, -RUN_WINDOW_DAYS);
  const [candidates, runs] = await Promise.all([
    retainedCandidates(athleteId, day),
    (async () =>
      unwrapRows(
        await db()
          .from("provider_activities")
          .select("id, sport")
          .eq("athlete_id", athleteId)
          .gte("local_date", from)
          .lte("local_date", day),
        "courses récentes",
      ))(),
  ]);

  const runIds = runs.filter((r) => isStepSport(r.sport) && !/walk|hik/i.test(r.sport ?? "")).map((r) => r.id as string);
  if (runIds.length > 0) {
    const streams = unwrapRows(
      await db().from("activity_streams").select("t, dist").in("activity_id", runIds),
      "séries des courses",
    );
    const usable: RunStream[] = streams
      .filter((s) => Array.isArray(s.t) && Array.isArray(s.dist))
      .map((s) => ({ t: s.t as number[], dist: s.dist as Array<number | null> }));
    const fit = criticalSpeedFromRuns(usable);
    if (fit) candidates.push({ source: "runs", day, csKmh: fit.csKmh });
  }

  const chosen = chooseCriticalSpeed(candidates);
  return { ...chosen, s1Kmh: s1SpeedKmh(chosen.current) };
}

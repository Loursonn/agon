/**
 * Bilan d'une période de coaching (P45) : lecture partagée avec l'API coach
 * (`@shared/bilanRead`) et calcul commun (`@shared/domain/bilan`).
 *
 * L'app ajoute ce que l'IA n'a pas le droit de lire : la durée et les km de la
 * sortie de montre rattachée à une séance d'endurance, et la nutrition. La montre
 * ne change ni les séances faites ni les séances dues.
 *
 * Lecture seule. Le partage avec l'athlète (chiffres figés) : `src/api/bilanShares.ts`.
 */
import type { QueryClient } from "@tanstack/react-query";
import { readBilanInput, readCoachingStart } from "@shared/bilanRead";
import type { Db } from "@shared/coachApiDb";
import { bilanPeriod, computeBilan, energySessionOf, type Bilan, type BilanInput } from "@shared/domain/bilan";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { runPlanContextFromRefs, runPlanNeeds, type PlannedRunInput } from "@shared/domain/plannedRunKm";
import { isRunningSport } from "@shared/domain/sportFamily";
import { ApiError, db, unwrap, unwrapRows } from "./client";
import { getAthleteCriticalSpeed } from "./criticalSpeed";
import { getLog, getStrategy } from "./nutrition";
import { listPlanLinks } from "./plannedVsDone";
import { getActiveReferences, referenceValues } from "./references";
import { getBoundsAt } from "./zoneModels";

export const bilanKeys = {
  athlete: (aid: string) => ["bilan", aid] as const,
  period: (aid: string, from: IsoDay | null, to: IsoDay | null, today: IsoDay) => ["bilan", aid, from, to, today] as const,
};

export function invalidateBilan(qc: QueryClient, athleteId: string) {
  return qc.invalidateQueries({ queryKey: bilanKeys.athlete(athleteId) });
}

/** Sorties de montre rattachées à des séances d'endurance (coach seulement, jamais vers l'IA). */
async function readLinkedRuns(athleteId: string, from: IsoDay, to: IsoDay): Promise<NonNullable<BilanInput["watch"]>> {
  const links = (await listPlanLinks(athleteId, from, to)).filter((l) => l.plannedKind === "energy" && l.status !== "rejected");
  if (links.length === 0) return new Map();
  const rows = unwrapRows(
    await db().from("provider_activities").select("id, sport, distance_m, duration_s")
      .eq("athlete_id", athleteId).in("id", links.map((l) => l.activityId)),
    "Lecture des sorties impossible",
  );
  const byId = new Map(rows.map((r) => [r.id as string, r]));
  return new Map(links.flatMap((l) => {
    const a = byId.get(l.activityId);
    return a
      ? [[l.plannedId, {
        durationS: a.duration_s == null ? null : Number(a.duration_s),
        distanceM: a.distance_m == null ? null : Number(a.distance_m),
        running: isRunningSport(a.sport),
      }] as const]
      : [];
  }));
}

/** Contexte des km prévus, le même que la carte « Course à pied » (`usePlannedRunKm`). */
async function runContext(athleteId: string, energy: BilanInput["energy"], today: IsoDay) {
  const rows: PlannedRunInput[] = energy.map((r) => {
    const s = energySessionOf(r, today) as Record<string, unknown> | null;
    return {
      id: r.id, day: r.scheduled_date, status: "planned",
      sessionKind: (s?.session_kind as string | null) ?? null, modality: (s?.modality as string | null) ?? null,
      intervals: Array.isArray(s?.intervals) ? (s!.intervals as PlannedRunInput["intervals"]) : null,
      totalDistanceM: s?.total_distance_m == null ? null : Number(s.total_distance_m),
    };
  });
  const needs = runPlanNeeds(rows);
  const [refs, cs, bounds] = await Promise.all([
    getActiveReferences(athleteId),
    needs.speeds ? getAthleteCriticalSpeed(athleteId, today) : null,
    needs.bounds ? getBoundsAt(athleteId, today) : null,
  ]);
  return runPlanContextFromRefs(referenceValues(refs), {
    csKmh: cs?.current?.csKmh ?? null, s1Kmh: cs?.s1Kmh ?? null, bounds: bounds?.bounds ?? null,
  });
}

async function readNutrition(athleteId: string): Promise<BilanInput["nutrition"]> {
  const strategy = await getStrategy(athleteId);
  if (!strategy) return null;
  const [log, me] = await Promise.all([
    getLog(athleteId),
    db().from("profiles").select("base_metabolism").eq("id", athleteId).maybeSingle(),
  ]);
  return { strategy, log, bmr: unwrap(me, "Lecture du profil impossible")?.base_metabolism ?? null };
}

export interface BilanViews {
  bilan: Bilan;
  /** Le même sans aucune valeur de montre ; `null` si aucune n'a servi. */
  declared: Bilan | null;
}

/**
 * Bilan d'un athlète. Sans dates : les 4 semaines qui suivent le « Début du
 * coaching » ; `null` si aucun début n'est connu.
 */
export async function getBilan(
  athleteId: string,
  dates: { from?: IsoDay | null; to?: IsoDay | null } = {},
  today: IsoDay = localIsoDay(),
): Promise<BilanViews | null> {
  const shared = db() as unknown as Db;
  const coachingStart = await readCoachingStart(shared, athleteId);
  if (!dates.from && !dates.to && !coachingStart) return null;
  const p = bilanPeriod(dates.from, dates.to, coachingStart);
  if (p.ok === false) throw new ApiError("Période du bilan invalide", { message: p.error });
  const { period } = p;
  const [read, watch, nutrition] = await Promise.all([
    readBilanInput(shared, athleteId, { period, today, coachingStart, runContext: runPlanContextFromRefs(null) }),
    readLinkedRuns(athleteId, period.from, period.to),
    readNutrition(athleteId),
  ]);
  const input = { ...read, nutrition, runContext: await runContext(athleteId, read.energy, today) };
  return { bilan: computeBilan({ ...input, watch }), declared: watch.size ? computeBilan(input) : null };
}

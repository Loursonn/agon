import type { QueryClient } from "@tanstack/react-query";
import { bestEfforts, type BestEffort, type EffortLap, type EffortStream } from "@shared/domain/bestEfforts";
import { isRunningSport } from "@shared/domain/sportFamily";
import { check, db, unwrap, unwrapRows } from "./client";
import { invalidateCsProfile } from "./csProfile";
import { saveTestResult } from "./tests";

/**
 * Efforts de 3, 6 et 12 min détectés dans les séances de course (montre
 * COROS / Garmin ou fichier importé), proposés au coach comme tests de
 * vitesse critique. Détection côté navigateur du coach : la série seconde
 * par seconde (`activity_streams`) est lisible par lui (RLS) ; calcul dans
 * `@shared/domain/bestEfforts`.
 *
 * Rien ne devient un test sans clic du coach (`countEffortAsTest`). Ce qu'il
 * décide (compté / ignoré) est mémorisé dans `cs_effort_decisions` (migration
 * 20261221160000) pour ne jamais reproposer le même effort.
 *
 * LIMITE : une activité sans ligne `activity_streams` (ancien import sans
 * série) n'est pas analysée ; sans distance ni vitesse par seconde, on se
 * rabat sur les tours de la montre (durée ≈ 3 / 6 / 12 min seulement).
 */

/** Fenêtre d'analyse : les 60 derniers jours. */
export const DETECTION_DAYS = 60;
/** Séances de course analysées au plus (chacune télécharge sa série). */
const MAX_ACTIVITIES = 40;
/** Séries lues en parallèle (Mac et réseau modestes). */
const CONCURRENCY = 3;

export const effortDetectionKeys = {
  all: (athleteId: string) => ["effortDetection", athleteId] as const,
  detected: (athleteId: string) => ["effortDetection", athleteId, "detected"] as const,
  decisions: (athleteId: string) => ["effortDetection", athleteId, "decisions"] as const,
};

export interface DetectedActivity {
  id: string;
  localDate: string;
  title: string | null;
  sport: string | null;
  efforts: BestEffort[];
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const col = (v: unknown): Array<number | null> | null => (Array.isArray(v) ? v.map(num) : null);

/** Tours de la montre (`activity_streams.watch_laps`) utilisables pour la détection. */
function lapsFromWatch(raw: unknown): EffortLap[] {
  if (!Array.isArray(raw)) return [];
  const out: EffortLap[] = [];
  for (const l of raw as Array<Record<string, unknown>>) {
    const w = (l.watch ?? null) as Record<string, unknown> | null;
    const startS = num(l.startS);
    const endS = num(l.endS);
    if (startS === null || endS === null) continue;
    out.push({ startS, endS, durationS: num(w?.timerS), distanceM: num(w?.distanceM) });
  }
  return out;
}

/** Meilleurs efforts d'une activité : série d'abord, tours de la montre sinon. */
export async function detectActivityEfforts(activityId: string): Promise<BestEffort[]> {
  const s = unwrap(
    await db().from("activity_streams").select("t, timer, dist, speed, watch_laps").eq("activity_id", activityId).maybeSingle(),
    "série de la séance",
  );
  if (!s) return [];
  const t = (col(s.t) ?? []).map((v) => v ?? 0);
  const stream: EffortStream | null = t.length > 1
    ? { t, timer: col(s.timer), dist: col(s.dist), speed: col(s.speed) }
    : null;
  const hasDistance = !!stream && (stream.dist?.some((v) => v != null) || stream.speed?.some((v) => v != null));
  return bestEfforts({ stream: hasDistance ? stream : null, laps: lapsFromWatch(s.watch_laps) });
}

/** Séances de course des `DETECTION_DAYS` derniers jours, avec leurs meilleurs efforts. */
export async function detectRecentEfforts(athleteId: string, fromDay: string): Promise<DetectedActivity[]> {
  const rows = unwrapRows(
    await db().from("provider_activities")
      .select("id, local_date, sport, title, duration_s")
      .eq("athlete_id", athleteId)
      .gte("local_date", fromDay)
      .gte("duration_s", 180)
      .order("local_date", { ascending: false })
      .limit(200),
    "séances de course",
  );
  const runs = rows.filter((r) => isRunningSport(r.sport)).slice(0, MAX_ACTIVITIES);
  const out: DetectedActivity[] = [];
  for (let i = 0; i < runs.length; i += CONCURRENCY) {
    const batch = runs.slice(i, i + CONCURRENCY);
    const found = await Promise.all(batch.map((r) => detectActivityEfforts(r.id)));
    batch.forEach((r, k) => {
      if (found[k].length) out.push({ id: r.id, localDate: r.local_date, title: r.title ?? null, sport: r.sport ?? null, efforts: found[k] });
    });
  }
  return out;
}

// ── Décisions du coach ───────────────────────────────────────────────────────

export type EffortDecision = "counted" | "ignored";

// Table absente des types générés tant que la migration n'est pas régénérée.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const untyped = () => db() as any;

/** Clés `activité:durée` déjà tranchées (comptées ou ignorées). */
export async function listEffortDecisions(athleteId: string): Promise<Array<{ activityId: string; durationS: number; decision: EffortDecision }>> {
  const rows = unwrapRows(
    await untyped().from("cs_effort_decisions").select("activity_id, duration_s, decision").eq("athlete_id", athleteId),
    "décisions sur les efforts détectés",
  ) as Array<{ activity_id: string; duration_s: number; decision: EffortDecision }>;
  return rows.map((r) => ({ activityId: r.activity_id, durationS: Number(r.duration_s), decision: r.decision }));
}

async function recordDecision(
  athleteId: string, activityId: string, durationS: number, decision: EffortDecision, resultId: string | null,
): Promise<void> {
  const me = (await db().auth.getSession()).data.session?.user.id ?? null;
  check(
    await untyped().from("cs_effort_decisions").upsert(
      {
        athlete_id: athleteId, activity_id: activityId, duration_s: durationS, decision,
        result_id: resultId, decided_by: me, decided_at: new Date().toISOString(),
      },
      { onConflict: "activity_id,duration_s" },
    ),
    "décision sur l'effort",
  );
}

/** « Ignorer » : l'effort ne sera plus proposé. */
export function ignoreEffort(athleteId: string, activityId: string, durationS: number): Promise<void> {
  return recordDecision(athleteId, activityId, durationS, "ignored", null);
}

/** Tests « Course N min » de la banque commune (migration 20261214120000), par durée en secondes. */
export const CS_TEST_DEFINITION_BY_DURATION: Readonly<Record<number, string>> = {
  180: "00000000-0000-0000-0000-0000000000e6", // Course 3 min
  360: "00000000-0000-0000-0000-0000000000d9", // Course 6 min
  720: "00000000-0000-0000-0000-0000000000d3", // Course 12 min
};

export interface CountEffortInput {
  athleteId: string;
  activityId: string;
  durationS: number;
  /** « YYYY-MM-DD » */
  day: string;
  distanceM: number;
  title?: string | null;
}

/**
 * « Compter comme test » : crée le résultat « Course N min » (distance sur la
 * durée) pour l'athlète ; le déclencheur SQL recalcule alors le profil VC.
 * Appelé uniquement sur clic du coach. Renvoie l'id du résultat.
 */
export async function countEffortAsTest(input: CountEffortInput): Promise<string> {
  const definitionId = CS_TEST_DEFINITION_BY_DURATION[input.durationS];
  if (!definitionId) throw new Error("Durée d'effort non gérée");
  const v = unwrap(
    await db().from("test_variables").select("id").eq("test_definition_id", definitionId).eq("key", "distance_m").maybeSingle(),
    "variable du test",
  );
  if (!v) throw new Error("Test « Course N min » introuvable dans la banque");
  const label = input.title?.trim() ? ` « ${input.title.trim().slice(0, 60)} »` : "";
  const resultId = await saveTestResult(input.athleteId, {
    test_definition_id: definitionId,
    performed_at: input.day,
    notes: `Effort détecté automatiquement dans la séance${label}, validé par le coach.`,
    values: { [v.id]: Math.round(input.distanceM) },
  });
  await recordDecision(input.athleteId, input.activityId, input.durationS, "counted", resultId);
  return resultId;
}

export function invalidateEffortDetection(qc: QueryClient, athleteId: string): Promise<unknown> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: effortDetectionKeys.decisions(athleteId) }),
    invalidateCsProfile(qc, athleteId),
  ]);
}

/**
 * Ce qu'il faut lire pour appliquer la règle d'état des séances
 * (`@shared/domain/sessionState`) : « Début du coaching », jours qui excusent une
 * annulation, séances d'une période. Aucune table de montre.
 */
import type { QueryClient } from "@tanstack/react-query";
import { addDays, localIsoDay, type IsoDay } from "@shared/domain/dates";
import {
  attendanceOf, energyFacts, excuseFinder, judge, workoutFacts,
  type Attendance, type Judged, type SessionFacts, type StateContext,
} from "@shared/domain/sessionState";
import { check, db, unwrap, unwrapRows } from "./client";
import { listEntries } from "./injuries";
import { listLifeEvents } from "./lifeEvents";
import { getWellnessHistory } from "./wellness";
import { STATE_COLS } from "./workouts";

type RawRow = Record<string, unknown>;

export const assiduityKeys = {
  athlete: (aid: string) => ["assiduity", aid] as const,
  context: (aid: string, from: IsoDay, to: IsoDay) => ["assiduity", aid, "context", from, to] as const,
  judged: (aid: string, from: IsoDay, to: IsoDay) => ["assiduity", aid, "judged", from, to] as const,
  coachingStart: (aid: string) => ["assiduity", aid, "coaching-start"] as const,
};

export function invalidateAssiduity(qc: QueryClient, athleteId: string) {
  return qc.invalidateQueries({ queryKey: assiduityKeys.athlete(athleteId) });
}

// ── « Début du coaching » ─────────────────────────────────────────────────────

/** Date choisie par le coach, sinon la 1re séance prévue après l'activation du compte. */
export async function getCoachingStart(athleteId: string): Promise<IsoDay | null> {
  const d = unwrap<string>(
    (await db().rpc("coaching_start", { p_athlete: athleteId })) as never,
    "Lecture du début du coaching impossible",
  );
  return d ? String(d).slice(0, 10) : null;
}

/** Coach seulement ; `null` revient à la date calculée. */
export async function setCoachingStart(athleteId: string, date: IsoDay | null): Promise<void> {
  check(
    await db().rpc("set_coaching_start", { p_athlete: athleteId, p_date: date as string }),
    "Enregistrement du début du coaching impossible",
  );
}

// ── Contexte ──────────────────────────────────────────────────────────────────

/** Jour, excuses et début du coaching d'un athlète sur une période. */
export async function getSessionContext(
  athleteId: string,
  from: IsoDay,
  to: IsoDay,
  today: IsoDay = localIsoDay(),
): Promise<StateContext> {
  const [coachingStart, wellness, injuries, events] = await Promise.all([
    getCoachingStart(athleteId),
    getWellnessHistory(athleteId, { from, to }),
    listEntries(athleteId),
    listLifeEvents(athleteId),
  ]);
  return { today, coachingStart, excused: excuseFinder({ wellness: Object.values(wellness), injuries, events }) };
}

// ── Séances et assiduité d'une période ────────────────────────────────────────

/** Une séance repoussée au-delà de la période est signalée à part. */
const POSTPONED_DAYS = 60;

/** Toutes les séances prévues, annulées comprises (une annulation reste due). */
export async function listSessionFacts(athleteId: string, from: IsoDay, to: IsoDay): Promise<SessionFacts[]> {
  const until = addDays(to, POSTPONED_DAYS);
  const [workouts, energy] = await Promise.all([
    db().from("workout_logs").select(STATE_COLS)
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", until),
    db().from("energy_session_assignments")
      .select("scheduled_date, status, rpe_score, validation_source, cancel_kind, cancel_reason, moved_to, original_scheduled_date, block_logs, energy_sessions(intervals)")
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", until),
  ]);
  const w = unwrapRows<RawRow>(workouts as never, "Lecture des séances impossible");
  const e = unwrapRows<RawRow>(energy as never, "Lecture des séances énergie impossible");
  return [...w.map((r) => workoutFacts(r as never)), ...e.map((r) => energyFacts(r as never))];
}

/** Chaque séance de la période avec son verdict ; `attendanceOf` en fait le compte. */
export async function getJudgedSessions(
  athleteId: string,
  from: IsoDay,
  to: IsoDay,
  today: IsoDay = localIsoDay(),
): Promise<Judged[]> {
  const [facts, ctx] = await Promise.all([
    listSessionFacts(athleteId, from, to),
    getSessionContext(athleteId, from, to, today),
  ]);
  return judge(facts, ctx);
}

export async function getAttendance(
  athleteId: string,
  from: IsoDay,
  to: IsoDay,
  today: IsoDay = localIsoDay(),
): Promise<Attendance> {
  return attendanceOf(await getJudgedSessions(athleteId, from, to, today), from, to);
}

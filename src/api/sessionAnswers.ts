/**
 * « Ta semaine » (weekly review) : les séances de la semaine restées sans
 * réponse, et la réponse de l'athlète (faite, pas faite, déplacée).
 *
 * L'état vient de la seule règle (`@shared/domain/sessionState`). L'écriture
 * passe par la RPC atomique `answer_session` ; chaque réponse est absolue (elle
 * repart du jour prévu), donc la dernière suffit et peut être rejouée.
 */
import type { QueryClient } from "@tanstack/react-query";
import { addDays, localIsoDay, type IsoDay } from "@shared/domain/dates";
import {
  energyFacts, sessionVerdict, workoutFacts, type CancelReason, type SessionFacts, type SessionVerdict,
} from "@shared/domain/sessionState";
import { mondayOfDay } from "@/lib/weekly-review";
import { getSessionContext } from "./assiduity";
import { ApiError, db, unwrap, unwrapRows } from "./client";
import { invalidateEnergy } from "./energy";
import { invalidateWorkouts, STATE_COLS } from "./workouts";

type RawRow = Record<string, unknown>;

export type AnswerKind = "workout" | "energy";
export type SessionAnswer = "done" | "missed" | "moved" | "undo";

export interface WeekSession {
  id: string;
  kind: AnswerKind;
  /** Séance spécifique (rangée en base avec l'énergie). */
  specific: boolean;
  name: string;
  /** Jour prévu à l'ouverture : départ de toutes les réponses. */
  date: IsoDay;
  /** Réponse déjà donnée ; `null` = sans réponse. */
  answer: Exclude<SessionAnswer, "undo"> | null;
  reason: CancelReason | null;
  /** « Déplacée » : le jour choisi (connu seulement juste après la réponse). */
  movedTo?: IsoDay | null;
}

/** La séance telle qu'elle s'affiche une fois la réponse donnée. */
export function withAnswer(s: WeekSession, p: Pick<SessionAnswerInput, "answer" | "reason" | "date">): WeekSession {
  return {
    ...s,
    answer: p.answer === "undo" ? null : p.answer,
    reason: p.answer === "missed" ? p.reason ?? null : null,
    movedTo: p.answer === "moved" ? p.date ?? null : null,
  };
}

/** « Déplacée » dans la semaine du bilan = faite ce jour-là ; la semaine d'après = à faire. */
export const movedMeansDone = (from: IsoDay, date: IsoDay) => date < addDays(mondayOfDay(from), 7);

export const sessionAnswerKeys = {
  athlete: (aid: string) => ["assiduity", aid, "week"] as const,
  // Sous « assiduity » : rafraîchi par les écritures de séance, sans autre liste à tenir.
  week: (aid: string, from: IsoDay, to: IsoDay) => ["assiduity", aid, "week", from, to] as const,
};

/** Réponse déjà donnée dans ce bilan, ou séance sans réponse ; sinon hors liste. */
export function weekAnswerOf(f: SessionFacts, v: SessionVerdict): { listed: boolean; answer: WeekSession["answer"] } {
  if (!v.counted) return { listed: false, answer: null };
  if (v.state === "missed" || v.state === "to_confirm") return { listed: true, answer: null };
  if (v.state === "cancelled" && f.cancelReason) return { listed: true, answer: "missed" };
  if (f.validation === "review" && f.rpe == null) return { listed: true, answer: "done" };
  return { listed: false, answer: null };
}

const ENERGY_COLS =
  "id, scheduled_date, status, rpe_score, validation_source, cancel_kind, cancel_reason, moved_to, original_scheduled_date, block_logs, energy_sessions(name, session_kind, intervals)";

/** Séances passées de la semaine à demander (ou déjà répondues), par jour. */
export async function listWeekSessions(
  athleteId: string,
  from: IsoDay,
  to: IsoDay,
  today: IsoDay = localIsoDay(),
): Promise<WeekSession[]> {
  const [workouts, energy, ctx] = await Promise.all([
    db().from("workout_logs").select(`id, session_name, ${STATE_COLS}`)
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", to),
    db().from("energy_session_assignments").select(ENERGY_COLS)
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", to),
    getSessionContext(athleteId, from, to, today),
  ]);
  const rows = [
    ...unwrapRows<RawRow>(workouts as never, "Lecture des séances impossible").map((r) => ({
      r, kind: "workout" as const, specific: false, name: String(r.session_name ?? ""), facts: workoutFacts(r as never),
    })),
    ...unwrapRows<RawRow>(energy as never, "Lecture des séances énergie impossible").map((r) => {
      const s = (r.energy_sessions ?? {}) as RawRow;
      return {
        r, kind: "energy" as const, specific: s.session_kind === "specifique",
        name: String(s.name ?? "Séance"), facts: energyFacts(r as never),
      };
    }),
  ];
  return rows
    .filter((x) => x.facts.date < today)
    .flatMap((x) => {
      const { listed, answer } = weekAnswerOf(x.facts, sessionVerdict(x.facts, ctx));
      return listed
        ? [{ id: String(x.r.id), kind: x.kind, specific: x.specific, name: x.name, date: x.facts.date, answer, reason: x.facts.cancelReason }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export interface SessionAnswerInput {
  id: string;
  kind: AnswerKind;
  answer: SessionAnswer;
  /** Jour prévu avant toute réponse. */
  from: IsoDay;
  /** « Pas faite ». */
  reason?: CancelReason | null;
  /** « Déplacée » : jour passé = faite ce jour-là, jour à venir = à faire. */
  date?: IsoDay | null;
}

export interface SessionAnswerResult { id: string; status: string; date: IsoDay }

export const isDayTaken = (e: unknown) => (e as { code?: string } | null)?.code === "23505";

export async function answerSession(p: SessionAnswerInput): Promise<SessionAnswerResult> {
  const what = "Réponse non enregistrée";
  const row = unwrap<RawRow>(
    (await db().rpc("answer_session", {
      p_kind: p.kind, p_id: p.id, p_answer: p.answer, p_from: p.from,
      p_reason: (p.reason ?? null) as string, p_date: (p.date ?? null) as string,
    })) as never,
    what,
  );
  if (!row?.id) throw new ApiError(what, { message: "réponse vide", code: "P0002" });
  return { id: String(row.id), status: String(row.status), date: String(row.date).slice(0, 10) };
}

export function invalidateSessionAnswer(qc: QueryClient, athleteId: string, kind: AnswerKind, id: string) {
  return kind === "workout" ? invalidateWorkouts(qc, { athleteId, logId: id }) : invalidateEnergy(qc, athleteId);
}

/**
 * Série et total de séances réalisées d'un athlète, calculés depuis
 * `workout_logs` (la seule source des séances depuis le lot 2).
 *
 * Avant : calculés sur `asp:completed` (ancien stockage abandonné en juin),
 * donc ≈ 0 pour tout le monde.
 *
 * Pur, sans dépendance : front (`@shared/domain/workoutStats`) et Edge Functions.
 */
import { addDays, isIsoDay, type IsoDay } from "./dates.ts";
import { sessionVerdict, type SessionFacts, type StateContext } from "./sessionState.ts";

/** Lundi (ISO) de la semaine d'un jour "YYYY-MM-DD". */
export function mondayOf(day: IsoDay): IsoDay {
  const [y, m, d] = day.split("-").map(Number);
  const dow = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // lundi = 0
  return addDays(day, -dow);
}

export interface WorkoutStats {
  /** Séances faites, depuis toujours. */
  totalDone: number;
  /**
   * Semaines consécutives où toutes les séances dues ont été faites (règle de
   * `sessionVerdict`), au moins une séance faite.
   * - On remonte depuis la semaine dernière ; une semaine sans aucune séance
   *   prévue (vacances, coupure) ne casse pas la série et ne la prolonge pas.
   * - La semaine en cours s'ajoute si toutes les séances déjà dues sont
   *   faites ; sinon elle ne casse rien (elle n'est pas finie).
   */
  streak: number;
}

export function workoutStats(sessions: readonly SessionFacts[], today: IsoDay, ctx: Omit<StateContext, "today"> = {}): WorkoutStats {
  const weeks = new Map<IsoDay, { due: number; done: number }>();
  let totalDone = 0;
  let oldest: IsoDay | null = null;
  for (const f of sessions) {
    if (!isIsoDay(f.date)) continue;
    const v = sessionVerdict(f, { ...ctx, today });
    if (v.done) totalDone++;
    if (!v.counted || !v.due || f.date > today) continue;
    const wk = mondayOf(f.date);
    const w = weeks.get(wk) ?? { due: 0, done: 0 };
    w.due++;
    if (v.done) w.done++;
    weeks.set(wk, w);
    if (!oldest || wk < oldest) oldest = wk;
  }

  const held = (w: { due: number; done: number } | undefined) => !!w && w.done > 0 && w.done === w.due;
  const thisWeek = mondayOf(today);
  let streak = held(weeks.get(thisWeek)) ? 1 : 0;
  if (!oldest) return { totalDone, streak };
  for (let wk = addDays(thisWeek, -7); wk >= oldest; wk = addDays(wk, -7)) {
    const w = weeks.get(wk);
    if (!w || w.due === 0) continue;
    if (!held(w)) break;
    streak++;
  }
  return { totalDone, streak };
}

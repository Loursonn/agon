/**
 * Lecture des données du bilan (`domain/bilan.ts`), la même pour l'app
 * (`src/api/bilan.ts`, droits RLS du coach) et pour l'API coach (clé de service,
 * athlètes qui ont donné leur accord). Mêmes lignes, même calcul, mêmes nombres.
 *
 * AUCUNE table de montre ici. Ce que l'app peut montrer en plus (sorties
 * rattachées, nutrition) est ajouté par `src/api/bilan.ts` ; ce que l'API doit
 * retirer (nuits et efforts de montre) l'est par `coachApiBilan.ts`.
 *
 * Une lecture en erreur lève : jamais de liste vide à la place.
 */
import { check, type Db, type Row } from "./coachApiDb.ts";
import { BILAN_POSTPONED_DAYS, type BilanInput, type BilanPeriod, type BilanTestResult } from "./domain/bilan.ts";
import { COMPETITION_SESSION_TYPES, competitionSessionFilled } from "./domain/competitions.ts";
import { addDays, type IsoDay } from "./domain/dates.ts";
import type { RunPlanContext } from "./domain/plannedRunKm.ts";
import { WELLNESS_ROW_COLUMNS, wellnessEntries, wellnessRowsToHistory, type WellnessRow } from "./domain/wellness.ts";

const STATE = "scheduled_date, status, rpe_score, validation_source, cancel_kind, cancel_reason, moved_to, original_scheduled_date";
export const BILAN_WORKOUT_COLUMNS =
  `id, session_id, session_name, ${STATE}, added_by_athlete, sets_total, sets_done, has_entries, duration_s, run_distance_km, criterion_met, prescribed, athlete_modifications`;
export const BILAN_ENERGY_COLUMNS =
  `id, ${STATE}, block_logs, actual_duration_min, distance_km, activity_type, planned_fields, criterion_met, prescribed, energy_sessions(name, session_kind, modality, total_duration_s, total_distance_m, intervals, classique_structure, notes, success_criterion)`;

const obj = (v: unknown): Row => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Row) : {});
const day = (v: unknown): IsoDay => String(v ?? "").slice(0, 10);

/** « Début du coaching » : choisi par le coach, sinon calculé en base. */
export async function readCoachingStart(db: Db, athleteId: string): Promise<IsoDay | null> {
  const d = check<string | null>(await db.rpc("coaching_start", { p_athlete: athleteId }), "coaching_start");
  return d ? day(d) : null;
}

/** Toutes les places (hors annulées) des séances dont une ligne n'a pas de prévu figé. */
export async function readOccurrenceLogs(
  db: Db, athleteId: string, rows: readonly Row[], to: IsoDay,
): Promise<BilanInput["occurrenceLogs"]> {
  const ids = [...new Set(rows.filter((r) => r.prescribed == null && typeof r.session_id === "string").map((r) => r.session_id as string))];
  if (ids.length === 0) return [];
  return (check<Row[] | null>(
    await db.from("workout_logs").select("id, session_id, scheduled_date")
      .eq("athlete_id", athleteId).in("session_id", ids).neq("status", "skipped").lte("scheduled_date", to)
      .order("scheduled_date").limit(1000),
    "workout_logs",
  ) ?? []).map((r) => ({ id: String(r.id), session_id: r.session_id as string, scheduled_date: day(r.scheduled_date) }));
}

/** Résultat de test → valeurs numériques, nommées par le test et sa mesure. */
function testResult(r: Row): BilanTestResult {
  return {
    id: String(r.id),
    day: day(r.performed_at),
    test: String(obj(r.test_definitions).name ?? "Test"),
    values: (Array.isArray(r.athlete_test_values) ? r.athlete_test_values : []).flatMap((x) => {
      const v = obj(x), def = obj(v.test_variables);
      const n = Number(v.value);
      if (v.value == null || !Number.isFinite(n) || typeof def.key !== "string") return [];
      return [{
        key: def.key, label: String(def.label ?? def.key), unit: typeof def.unit === "string" && def.unit ? def.unit : null,
        value: n, lowerIsBetter: def.better_when === "lower",
      }];
    }),
  };
}

/** Tout ce que le calcul lit, sauf le contexte d'allures, donné par l'appelant. */
export async function readBilanInput(
  db: Db,
  athleteId: string,
  p: { period: BilanPeriod; today: IsoDay; coachingStart: IsoDay | null; runContext: RunPlanContext },
): Promise<BilanInput> {
  const { from, to } = p.period;
  const until = addDays(to, BILAN_POSTPONED_DAYS);
  // Une semaine de review commence jusqu'à 6 jours avant son dimanche.
  const weekFrom = addDays(from, -6);
  const [workouts, energy, app, tests, comps, wellness, injuries, events, reviews, replies, prs, results, profile, habits, habitLogs] = await Promise.all([
    db.from("workout_logs").select(BILAN_WORKOUT_COLUMNS)
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", until).order("scheduled_date").limit(500),
    db.from("energy_session_assignments").select(BILAN_ENERGY_COLUMNS)
      .eq("athlete_id", athleteId).gte("scheduled_date", from).lte("scheduled_date", until).order("scheduled_date").limit(500),
    db.from("app_data").select("key, value").eq("athlete_id", athleteId).in("key", ["asp:prog", "asp:goals"]),
    db.from("test_sessions").select("id, date, title, completed")
      .eq("athlete_id", athleteId).gte("date", from).lte("date", to).order("date").limit(200),
    db.from("competitions").select("id, date, name, type, athlete_comment, result_text, result_url, rpe_score")
      .eq("athlete_id", athleteId).gte("date", from).lte("date", to).is("cancelled_at", null).order("date").limit(100),
    db.from("wellness_entries").select(WELLNESS_ROW_COLUMNS)
      .eq("athlete_id", athleteId).gte("day", from).lte("day", to).order("day").limit(500),
    db.from("medical_entries").select("kind, status, date, return_date")
      .eq("athlete_id", athleteId).eq("kind", "blessure").order("date", { ascending: false }).limit(200),
    db.from("athlete_life_events").select("date_start, date_end, unavailable")
      .eq("athlete_id", athleteId).lte("date_start", to).gte("date_end", from).order("date_start").limit(100),
    // Statuts des engagements seulement : ni les phrases, ni les notes.
    db.from("weekly_reviews").select("week_start, kept:answers->kept")
      .eq("athlete_id", athleteId).eq("status", "submitted").gte("week_start", weekFrom).lte("week_start", to).order("week_start").limit(100),
    // Un retour vide n'est qu'une validation : ce n'est pas une réponse.
    db.from("weekly_retours").select("week_start")
      .eq("athlete_id", athleteId).neq("comment", "").gte("week_start", weekFrom).lte("week_start", to).order("week_start").limit(100),
    db.from("exercise_pr_logs").select("exercise_ref, kg, date").eq("athlete_id", athleteId).lte("date", to).order("date", { ascending: false }).limit(1000),
    db.from("athlete_test_results")
      .select("id, performed_at, test_definitions(name), athlete_test_values(value, test_variables(key, label, unit, better_when))")
      .eq("athlete_id", athleteId).lte("performed_at", `${to}T23:59:59`).order("performed_at", { ascending: false }).limit(500),
    db.from("profiles").select("habit_tracker_enabled, home_hidden_sections").eq("id", athleteId).maybeSingle(),
    db.from("habits").select("id, name, created_by, created_at, sort_order").eq("athlete_id", athleteId).eq("is_active", true).order("sort_order"),
    db.from("habit_logs").select("habit_id, date").eq("athlete_id", athleteId).gte("date", from).lte("date", to).order("date").limit(1000),
  ]);

  const rows = (res: unknown, what: string) => check<Row[] | null>(res as never, what) ?? [];
  const workoutRows = rows(workouts, "workout_logs");
  const values = new Map(rows(app, "app_data").map((r) => [String(r.key), r.value]));
  const me = obj(check<Row | null>(profile as never, "profiles"));
  const hidden = Array.isArray(me.home_hidden_sections) ? me.home_hidden_sections : [];
  const sleepTarget = Number(obj(values.get("asp:goals")).sleepTarget);
  const history = wellnessEntries(wellnessRowsToHistory(rows(wellness, "wellness_entries") as unknown as WellnessRow[]));

  return {
    period: p.period,
    today: p.today,
    coachingStart: p.coachingStart,
    runContext: p.runContext,
    workouts: workoutRows as never,
    energy: rows(energy, "energy_session_assignments") as never,
    program: values.get("asp:prog") ?? null,
    occurrenceLogs: await readOccurrenceLogs(db, athleteId, workoutRows.filter((r) => day(r.scheduled_date) <= to), to),
    tests: rows(tests, "test_sessions") as never,
    competitions: rows(comps, "competitions")
      .filter((c) => COMPETITION_SESSION_TYPES.has(String(c.type)))
      .map((c) => ({ id: String(c.id), date: day(c.date), name: (c.name as string | null) ?? null, filled: competitionSessionFilled(c) })),
    excuses: {
      wellness: history,
      injuries: rows(injuries, "medical_entries") as never,
      events: rows(events, "athlete_life_events") as never,
    },
    wellness: history,
    sleepTargetH: Number.isFinite(sleepTarget) && sleepTarget > 0 && sleepTarget <= 24 ? sleepTarget : null,
    // Section « + » de l'accueil : la weekly review est activée athlète par athlète.
    reviewsEnabled: hidden.includes("+weekly_review"),
    reviews: rows(reviews, "weekly_reviews").map((r) => ({
      weekStart: day(r.week_start),
      kept: (Array.isArray(r.kept) ? r.kept : []).map((k) => (typeof obj(k).status === "string" ? (obj(k).status as string) : null)),
    })),
    coachReplies: rows(replies, "weekly_retours").map((r) => day(r.week_start)),
    habits: {
      enabled: me.habit_tracker_enabled === true,
      list: rows(habits, "habits").map((h) => ({
        id: String(h.id), name: String(h.name ?? ""), byCoach: h.created_by != null, since: h.created_at ? day(h.created_at) : null,
      })),
      logs: rows(habitLogs, "habit_logs").map((l) => ({ habit_id: String(l.habit_id), date: day(l.date) })),
    },
    nutrition: null,
    records: rows(prs, "exercise_pr_logs") as never,
    testResults: rows(results, "athlete_test_results").map(testResult),
  };
}

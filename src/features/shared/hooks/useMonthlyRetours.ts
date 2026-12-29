import { ADDED_BY_ATHLETE_LABEL, addedExercisesOf } from "@/lib/addedExercises";
import { useQuery } from "@tanstack/react-query";
import { formatReps, hasIso } from "@/lib/formatSetsReps";
import { readAppDataKeys } from "@/api/appData";
import { listWorkoutLogs } from "@/api/workouts";
import { listEnergyAssignments } from "@/api/energy";
import { listInjuryFollowups } from "@/api/injuries";
import { sessionPainBySession, sessionPainKey } from "@/lib/sessionPain";
import { listTestSessionsWithResults } from "@/api/tests";
import { listCompetitionsBetween } from "@/api/competitions";
import { listExerciseComments } from "@/api/coachRetours";
import { getExerciseNames } from "@/api/exercises";
import { QK } from "@/lib/queryKeys";
import type { VideoRequestStatus,
  MonthlyRetourData, DailyData, WorkoutDetail,
  PerformedExercise, PerformedSet, PlannedExercise,
  EnergySessionDetail, WorkoutExerciseComment, FreeActivityDetail,
} from "@/features/shared/types/retours.types";
import type { SetRow, Exercise, BlockConfig, ArchivedBlock, AthleteModifications, SessionSetLog } from "@/features/shared/types/athlete";
import type { ProgSession, Exercice, Bloc } from "@/features/coach/components/programmation/types";
import { resolveExerciceParams, resolveVideoRequest } from "@/lib/sessionOccurrence";
import { workoutPlanSource } from "@/lib/prescribed";
import { energyCriterion } from "@shared/domain/sessionEntry";
import { fetchOccurrencesForSessions } from "./useSessionOccurrence";
import { startOfMonth, endOfMonth, format, eachDayOfInterval, addDays } from "date-fns";
import { averageWellness, toWellnessDay } from "@/lib/retoursWellness";
import { wellnessScore } from "@shared/domain/wellness";
import { getWellnessHistory } from "@/api/wellness";
import { getDays as getNutritionDays, getStrategy as getNutritionStrategy } from "@/api/nutrition";


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useMonthlyRetours(athleteId: string, monthStart: Date) {
  const monthKey = format(monthStart, "yyyy-MM");
  return useQuery({
    queryKey: QK.monthlyRetours(athleteId, monthKey),
    queryFn: () => fetchMonthData(athleteId, monthStart),
    staleTime: 1000 * 60 * 5,
    enabled: !!athleteId,
  });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function calcWeekNum(dateStr: string, blockStartDate: string | null | undefined): number {
  if (!blockStartDate) return 1;
  const d = new Date(dateStr + "T12:00:00").getTime();
  const s = new Date(blockStartDate + "T12:00:00").getTime();
  const n = Math.floor((d - s) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return n >= 1 ? n : 1;
}

function findBlockForDate(
  dateStr: string,
  currentBlockConfig: BlockConfig,
  currentExos: Record<string, Exercise[]>,
  currentSets: Record<string, SetRow[]>,
  blockHistory: ArchivedBlock[],
): { exos: Record<string, Exercise[]>; sets: Record<string, SetRow[]>; blockConfig: BlockConfig } {
  if (currentBlockConfig.startDate && dateStr >= currentBlockConfig.startDate) {
    return { exos: currentExos, sets: currentSets, blockConfig: currentBlockConfig };
  }
  for (const block of [...blockHistory].reverse()) {
    const bc = block.blockConfig;
    if (!bc?.startDate) continue;
    const endDate = format(
      addDays(new Date(bc.startDate + "T12:00:00"), bc.totalWeeks * 7),
      "yyyy-MM-dd",
    );
    if (dateStr >= bc.startDate && dateStr <= endDate) {
      return { exos: block.exos ?? {}, sets: block.sets ?? {}, blockConfig: bc };
    }
  }
  return { exos: currentExos, sets: currentSets, blockConfig: currentBlockConfig };
}

// ── Core fetch ────────────────────────────────────────────────────────────────

export async function fetchMonthData(athleteId: string, monthStart: Date): Promise<MonthlyRetourData> {
  const start = format(startOfMonth(monthStart), "yyyy-MM-dd");
  const end   = format(endOfMonth(monthStart),   "yyyy-MM-dd");

  // ── 1. Load app_data + DB tables in parallel ─────────────────────────────
  const [appDataRes, mergedWH, workoutList, energyRows, testRows, compRows, nutritionLogs, nutritionStrategy, painFollowups] = await Promise.all([
    readAppDataKeys(athleteId, ["asp:sets", "asp:exos", "asp:blockConfig", "asp:blockHistory", "asp:freesess", "asp:prog"]),
    // Wellness du bloc courant + blocs archivés, en jours ISO (table `wellness_entries`)
    getWellnessHistory(athleteId),
    listWorkoutLogs({ athleteIds: [athleteId], from: start, to: end, excludeStatuses: ["skipped"] }),
    listEnergyAssignments({ athleteIds: [athleteId], from: start, to: end, join: "summary" }),
    listTestSessionsWithResults(athleteId, start, end),
    listCompetitionsBetween(athleteId, start, end),

    // Nutrition : `app_data` via la couche API (les tables `nutrition_*` n'existent pas).
    getNutritionDays(athleteId, start, end),
    getNutritionStrategy(athleteId),
    // Douleurs de fin de séance (blessures déclarées / suivis), affichées sur la séance.
    listInjuryFollowups(athleteId, { from: start, to: end }),
  ]);
  const painBySession = sessionPainBySession(painFollowups);

  // Extract app_data
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const appDataMap: Record<string, any> = appDataRes;
  const currentExos: Record<string, Exercise[]> = appDataMap["asp:exos"]      ?? {};
  const currentSets: Record<string, SetRow[]>   = appDataMap["asp:sets"]       ?? {};
  const currentBlockConfig: BlockConfig         = appDataMap["asp:blockConfig"] ?? {};
  const blockHistory: ArchivedBlock[]           = appDataMap["asp:blockHistory"] ?? [];
  const progSessions: ProgSession[]             = appDataMap["asp:prog"]        ?? [];

  // ── 2. Exercise comments ─────────────────────────────────────────────────
  const workoutIds = workoutList.map((w) => w.id as string);

  // Occurrence de chaque séance (1re, 2e… fois planifiée) → params prévus
  const occurrences = await fetchOccurrencesForSessions(
    athleteId, workoutList.map((w) => w.session_id as string), end,
  ).catch(() => new Map<string, number>());

  const commentsData = await listExerciseComments(workoutIds).catch((e) => {
    console.warn("[retours] commentaires non chargés", e);
    return [];
  });

  const commentsByWorkout: Record<string, WorkoutExerciseComment[]> = {};
  for (const c of commentsData as WorkoutExerciseComment[]) {
    if (!commentsByWorkout[c.workout_log_id]) commentsByWorkout[c.workout_log_id] = [];
    commentsByWorkout[c.workout_log_id].push(c);
  }

  // ── Pre-resolve exercise names ───────────────────────────────────────────
  const globalExNameMap = new Map<string, string>();
  for (const ps of progSessions) {
    for (const b of ps.blocs) {
      for (const ex of b.exercices) globalExNameMap.set(ex.id, ex.exercise_name);
    }
  }
  const allUnknownIds = new Set<string>();
  for (const w of workoutList) {
    const mods = (w.athlete_modifications as AthleteModifications | null) ?? null;
    if (mods?.customExercises) {
      for (const ce of mods.customExercises) {
        if (ce.exerciseId) globalExNameMap.set(ce.exerciseId, ce.name);
        globalExNameMap.set(ce.tempId, ce.name);
      }
    }
    // Exercices ajoutés par l'athlète pendant la séance (ids propres à la séance).
    for (const a of addedExercisesOf(mods)) globalExNameMap.set(a.id, `${a.name} (${ADDED_BY_ATHLETE_LABEL.toLowerCase()})`);
    const ss = mods?.sessionSets;
    if (ss) {
      for (const id of Object.keys(ss)) {
        if (!globalExNameMap.has(id)) allUnknownIds.add(id);
      }
    }
  }
  // Noms de la banque (non bloquant ; les ids d'exercices perso ne sont pas des uuid).
  const bankIds = [...allUnknownIds].filter((id) => UUID_RE.test(id));
  if (bankIds.length > 0) {
    const names = await getExerciseNames(bankIds).catch((e) => {
      console.warn("[retours] noms d'exercices non chargés", e);
      return new Map<string, string>();
    });
    for (const [id, name] of names) globalExNameMap.set(id, name);
  }

  // ── 3. Build workouts ────────────────────────────────────────────────────
  const workouts: WorkoutDetail[] = workoutList.map((w) => {
    const { exos, sets, blockConfig } = findBlockForDate(
      w.scheduled_date, currentBlockConfig, currentExos, currentSets, blockHistory,
    );

    const weekNum  = calcWeekNum(w.scheduled_date, blockConfig.startDate);
    const legacyExercises: Exercise[] = exos[w.session_id] ?? [];

    // ── Planned: try asp:prog first, fallback to legacy asp:exos ──────────
    const progSession = progSessions.find((s) => s.id === w.session_id);
    const wkNum = occurrences.get(w.id) ?? (w.week_number as number | undefined) ?? 1;
    // Ce que l'athlète a eu ce jour-là : prévu figé, sinon modif ponctuelle du
    // coach, sinon programme actuel (séances d'avant le prévu figé).
    const plan = workoutPlanSource(w, progSession, wkNum);
    const sourceBlocs: Bloc[] = plan.blocs;
    // Retours vidéo demandés pour cette occurrence + suivi athlète
    const videoSent = (w.athlete_modifications as AthleteModifications | null)?.videoSent ?? {};
    const videoRequests: VideoRequestStatus[] = sourceBlocs.flatMap((b) => b.exercices.flatMap((ex) => {
      const v = resolveVideoRequest(ex, plan.occurrence);
      return v ? [{ exercise_id: ex.id, exercise_name: ex.exercise_name, note: v.note ?? null, sent: !!videoSent[ex.id] }] : [];
    }));

    let planned: PlannedExercise[];
    if ((progSession || plan.frozen) && sourceBlocs.length > 0) {
      planned = sourceBlocs.flatMap((b, blocIndex) =>
        b.exercices.map((ex: Exercice): PlannedExercise => {
          const params = resolveExerciceParams(ex.params, plan.occurrence);
          // Formateur unique : « 30 s » en iso, « 8-10 » sinon
          const repsRange = params ? formatReps(params) : null;
          const charge = params?.charge?.mode === "global" ? params.charge.value : null;
          return {
            exercise_id:   ex.id,
            exercise_name: ex.exercise_name,
            sets:          params?.nb_series ?? 0,
            reps_range:    repsRange,
            is_iso:        hasIso(params),
            kg:            typeof charge === "number" ? charge : null,
            rir:           params?.rir?.mode === "global" ? (params.rir.value ?? null) : null,
            method:        ex.mode === "methode" ? (ex.methode_id ?? "méthode") : null,
            bloc_index:    blocIndex,
            bloc_name:     b.name || null,
            bloc_color:    b.color ?? null,
          };
        })
      );
    } else {
      planned = legacyExercises.map((ex) => {
        const cfg = ex.weeks[weekNum] ?? {};
        return {
          exercise_id:   ex.id,
          exercise_name: ex.name,
          sets:          cfg.sets      ?? 0,
          reps_range:    cfg.repsRange ?? null,
          kg:            cfg.kg        ?? null,
          rir:           cfg.rir       ?? null,
          method:        cfg.method    ?? null,
        };
      });
    }

    // ── Performed: try athlete_modifications first, fallback to asp:sets ──
    const mods = (w.athlete_modifications as AthleteModifications | null) ?? null;
    const sessionSets = mods?.sessionSets ?? null;

    let performed: PerformedExercise[];
    if (sessionSets && Object.keys(sessionSets).length > 0) {
      for (const p of planned) globalExNameMap.set(p.exercise_id, p.exercise_name);

      performed = Object.entries(sessionSets)
        .map(([exId, rawSets]): PerformedExercise => {
          const allSets = rawSets as SessionSetLog[];
          return {
            exercise_id:   exId,
            exercise_name: globalExNameMap.get(exId) ?? exId,
            sets: allSets.map((s, i): PerformedSet => ({
              set_num: i + 1,
              kg:     s.kg   ?? null,
              reps:   s.reps ?? null,
              rir:    s.rir  ?? null,
              method: null,
              done:   s.done,
            })),
          };
        });
    } else {
      performed = legacyExercises
        .map((ex): PerformedExercise | null => {
          const rows = (sets[`${ex.id}_${weekNum}`] ?? [])
            .filter((r) => r.done)
            .map((r, i): PerformedSet => ({
              set_num: i + 1,
              kg:     r.kg   ?? null,
              reps:   r.reps ?? null,
              rir:    r.rir  ?? null,
              method: r.type ?? null,
              done:   r.done ?? true,
            }));
          return rows.length > 0
            ? { exercise_id: ex.id, exercise_name: ex.name, sets: rows }
            : null;
        })
        .filter((e): e is PerformedExercise => e !== null);
    }

    const sessionType: 'muscu' | 'specific' = (progSession
      ? progSession.blocs.some(b => b.category && ["halterophilie", "plio"].includes(b.category))
      : legacyExercises.some((ex) => ex.exType && ["halterophilie", "plio"].includes(ex.exType))
    ) ? "specific" : "muscu";

    return {
      id:             w.id,
      session_name:   w.session_name,
      scheduled_date: w.scheduled_date,
      status:         w.status,
      session_type:   sessionType,
      duration_s:     w.duration_s ?? null,
      notes:          w.notes      ?? null,
      rpe_score:      w.rpe_score  ?? null,
      validation_source: w.validation_source,
      sets_done:      w.sets_done,
      sets_total:     w.sets_total,
      has_entries:    w.has_entries,
      criterion:      plan.criterion,
      criterion_met:  w.criterion_met,
      plan_frozen:    plan.frozen,
      plan_changed:   plan.changed,
      pain_levels:    painBySession.get(sessionPainKey.workout(w.id))?.levels ?? {},
      pain_note:      painBySession.get(sessionPainKey.workout(w.id))?.note ?? null,
      wellness_day:   mergedWH[w.scheduled_date] ? wellnessScore(mergedWH[w.scheduled_date]) : null,
      planned_exercises:   planned,
      performed_exercises: performed,
      exercise_comments:   commentsByWorkout[w.id] ?? [],
      athlete_session_comment:   mods?.sessionComment ?? null,
      athlete_exercise_comments: mods?.exerciceComments ?? {},
      athlete_forme:             mods?.sessionForme ?? null,
      session_id:                (w.session_id as string | null) ?? null,
      occurrence:                occurrences.get(w.id) ?? null,
      video_requests:            videoRequests,
    };
  });

  // ── 4. Energy sessions ───────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const energySessions: EnergySessionDetail[] = energyRows.map((e: any) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const es = (e.energy_sessions as any) ?? {};
    // notes may be plain text or JSON step_log_v1
    let note: string | null = null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let stepLog: Record<string, any> | null = null;
    if (e.notes) {
      try {
        const parsed = JSON.parse(e.notes);
        if (parsed.__type === "step_log_v1") { stepLog = parsed.steps ?? null; note = parsed.session_comment ?? null; }
        else note = e.notes;
      } catch { note = e.notes; }
    }
    const blockLogs = (e.block_logs ?? {}) as Record<string, { done: boolean }>;
    const blVals = Object.values(blockLogs);
    const partial = blVals.length > 0 && blVals.some(b => b.done) && blVals.some(b => !b.done);
    return {
      id:            e.id,
      session_label: es.name             ?? "Session énergétique",
      date:          e.scheduled_date,
      status:        e.status            ?? "planned",
      completed:     e.status === "completed",
      validation_source: e.validation_source ?? null,
      partial,
      duration_min:  es.total_duration_s != null ? Math.round(es.total_duration_s / 60) : null,
      distance_m:    es.total_distance_m ?? null,
      actual_distance_km: e.distance_km  ?? null,
      activity_type: e.activity_type     ?? null,
      planned_fields: e.planned_fields   ?? null,
      criterion:     energyCriterion(e.energy_sessions),
      criterion_met: e.criterion_met     ?? null,
      plan_frozen:   e.plan_changed !== undefined,
      plan_changed:  e.plan_changed === true,
      session_kind:  es.session_kind     ?? null,
      note,
      rpe_score:     e.rpe_score         ?? null,
      pain_levels:   painBySession.get(sessionPainKey.energy(e.id))?.levels ?? {},
      pain_note:     painBySession.get(sessionPainKey.energy(e.id))?.note ?? null,
      intervals:     es.intervals        ?? [],
      step_log:      stepLog,
      block_logs:    e.block_logs        ?? null,
      actual_duration_min: e.actual_duration_min ?? null,
      activity_url:  e.activity_url      ?? null,
    };
  });

  // ── 5. Daily data ────────────────────────────────────────────────────────
  const allDays = eachDayOfInterval({
    start: startOfMonth(new Date(start + "T12:00:00")),
    end:   endOfMonth(new Date(start + "T12:00:00")),
  });

  const compDates  = new Set(compRows.map((c: { date: string }) => c.date));
  const testDates  = new Set(testRows.map((t: { date: string }) => t.date));
  const doneByDate: Record<string, number> = {};
  for (const w of workouts) {
    if (w.status === "completed")
      doneByDate[w.scheduled_date] = (doneByDate[w.scheduled_date] ?? 0) + 1;
  }

  // Free activities
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const allFree: any[] = appDataMap["asp:freesess"] ?? [];
  const freeActivities: FreeActivityDetail[] = allFree
    .filter((f) => f.date && f.date >= start && f.date <= end)
    .map((f) => ({
      id:         f.id,
      name:       f.name ?? f.sport ?? "Activité libre",
      date:       f.date,
      sport:      f.sport      ?? undefined,
      sportEmoji: f.sportEmoji ?? undefined,
      duration:   f.duration   ?? undefined,
      intensity:  f.intensity  ?? undefined,
      note:       f.note       ?? undefined,
    }));
  const freeByDate: Record<string, number> = {};
  for (const f of freeActivities) freeByDate[f.date] = (freeByDate[f.date] ?? 0) + 1;

  const daily_data: Record<string, DailyData> = {};
  for (const day of allDays) {
    const d = format(day, "yyyy-MM-dd");
    daily_data[d] = {
      date:                d,
      wellness:            mergedWH[d] ? toWellnessDay(mergedWH[d]) : null,
      workouts_completed:  doneByDate[d]    ?? 0,
      has_competition:     compDates.has(d),
      has_test:            testDates.has(d),
      free_activity_count: freeByDate[d]    ?? 0,
    };
  }

  // ── 6. Aggregates ────────────────────────────────────────────────────────
  const avg_wellness = averageWellness(mergedWH, start, end);

  const completed      = workouts.filter((w) => w.status === "completed");
  const energyDone     = energySessions.filter((e) => e.completed).length;

  return {
    month:      format(monthStart, "yyyy-MM"),
    start_date: start,
    end_date:   end,
    avg_wellness,
    workouts_completed: completed.length + energyDone,
    workouts_total:     workouts.length  + energySessions.length,
    workouts_by_type: {
      muscu:    completed.filter((w) => w.session_type === "muscu").length,
      specific: completed.filter((w) => w.session_type === "specific").length,
      energy:   energySessions.filter((e) => e.completed).length,
    },
    tests_completed: testRows.filter((t: { completed: boolean }) => t.completed).length,
    daily_data,
    workouts,
    energy_sessions: energySessions,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    test_sessions: testRows.map((t: any) => ({
      id:                  t.id,
      title:               t.title,
      type:                t.type,
      date:                t.date,
      completed:           t.completed,
      results_note:        t.results_note        ?? null,
      results_structured:  t.results_structured  ?? null,
      coach_validated:     t.coach_validated      ?? null,
    })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    competitions: compRows.map((c: any) => ({
      id:              c.id,
      name:            c.name,
      type:            c.type,
      date:            c.date,
      location:        c.location        ?? null,
      athlete_comment: c.athlete_comment ?? null,
      priority:        c.priority        ?? null,
      result_text:     c.result_text     ?? null,
      result_url:      c.result_url      ?? null,
      rpe_score:       c.rpe_score       ?? null,
    })),
    free_activities: freeActivities,
    nutrition_strategy: nutritionStrategy,
    nutrition_logs:     nutritionLogs,
  };
}

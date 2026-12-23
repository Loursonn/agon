/**
 * useWorkoutSession — fetches a workout_log by id and resolves the corresponding
 * ProgSession from app_data, returning workout-ready data for the athlete fill page.
 *
 * Supports two session formats:
 *   NEW: ProgSession UUID — blocs/exercices stored in app_data (key=asp:prog)
 *   LEGACY: session id like "s_TIMESTAMP_x" — exercises in app_data (key=asp:exos::cycleId)
 */
import { workoutDurationSec } from "@/lib/workoutReview";
import { STALE_MS } from "@/lib/queryCache";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { getWorkoutLog } from "@/api/workouts";
import { resolveWorkoutId } from "@/lib/offline/writes";
import { cycleKeys, getMicrocycle } from "@/api/cycles";
import { planningKeys } from "@/api/planning";
import { listLegacyCycleExercises } from "@/api/exercises";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import type { Bloc, ExerciceParams, VideoRequest } from "@/features/coach/components/programmation/types";
import type { AthleteModifications, Exercise, WeekConfig } from "../types/athlete";
import type { FicheAttachment } from "../types/fiches";
import { resolveExerciceParams, resolveVideoRequest } from "@/lib/sessionOccurrence";
import { workoutPlanSource } from "@/lib/prescribed";
import type { PrescribedWorkout } from "@shared/domain/sessionEntry";
import { fetchSessionOccurrence } from "./useSessionOccurrence";

export interface WorkoutExerciceData {
  id: string;
  exercise_id?: string;
  exercise_name: string;
  muscle?: string;
  params: ExerciceParams;
  mode: "classique" | "methode" | "libre";
  libre_text?: string;
  methode_id?: string;
  comment?: string;
  superset_with_next?: boolean;
  /** Retour vidéo demandé par le coach pour cette séance (null si aucun) */
  video_request?: VideoRequest | null;
  /** Exercice ajouté par l'athlète pendant la séance (hors programme). */
  added?: boolean;
  /** Vidéo de démo propre à la séance (passe devant celle de la banque). */
  youtube_id?: string;
}

export interface WorkoutBlocData {
  id: string;
  name: string;
  color?: string;
  series_mode: "libre" | "fixe";
  series_count?: number;
  timing_mode: "libre" | "depart" | "repos";
  timing_repos_min?: number;
  timing_repos_sec?: number;
  timing_depart_min?: number;
  timing_depart_sec?: number;
  instructions?: string;
  /** Fiches du bloc (brutes : résoudre avec resolveFicheForWeek(att, weekNumber)) */
  fiches?: FicheAttachment[];
  exercices: WorkoutExerciceData[];
}

export interface WorkoutSessionResult {
  isLoading: boolean;
  /**
   * État de la lecture du workout_log lui-même. Tant qu'il n'est pas "ready",
   * `athleteModifications` n'est PAS connu (≠ vide) : ne rien réécrire dessus.
   *  - "pending" : premier chargement en cours
   *  - "paused"  : hors ligne, React Query attend le réseau
   *  - "error"   : échec après les nouveaux essais
   */
  logStatus: "pending" | "paused" | "error" | "ready";
  refetchLog: () => void;
  workoutLogId: string | null;
  sessionId: string | null;
  sessionName: string;
  sessionShort: string;
  blocs: WorkoutBlocData[];
  status: string;
  rpeScore: number | null;
  /** Durée réelle de la séance faite (s) ; null si inconnue. */
  durationSec: number | null;
  scheduledDate: string | null;
  weekNumber: number;
  /** Fiches de la séance (brutes : résoudre avec resolveFicheForWeek) */
  sessionFiches: FicheAttachment[];
  athleteModifications: AthleteModifications | null;
  rescheduledByAthlete: boolean;
  originalScheduledDate: string | null;
  /** « Séance validée si… » et la réponse de l'athlète (null = pas de réponse). */
  criterion: string | null;
  criterionMet: boolean | null;
  /** `blocs` = le prévu figé du jour de la séance ; programme modifié depuis. */
  planFrozen: boolean;
  planChanged: boolean;
  /** Le prévu affiché, envoyé à la validation pour être gardé avec la séance. */
  prescribed: PrescribedWorkout | null;
}

// ── Legacy format helpers ─────────────────────────────────────────────────────

function parseReps(repsRange?: string): number {
  if (!repsRange) return 8;
  const match = repsRange.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : 8;
}

function weekConfigToParams(wc: WeekConfig | undefined, fallbackSets = 3): ExerciceParams {
  if (!wc) return defaultExerciceParams(fallbackSets);
  return {
    nb_series: wc.sets ?? fallbackSets,
    reps: { mode: "global", value: parseReps(wc.repsRange) },
    reps_mode: { mode: "global", value: "EC" },
    charge_unit: wc.pdc ? "PDC" : wc.pct_rm !== undefined ? "%RM" : "kg",
    charge: {
      mode: "global",
      value: wc.pdc ? null : wc.pct_rm !== undefined ? wc.pct_rm : (wc.kg ?? null),
    },
    rir: { mode: "global", value: wc.rir ?? null },
    tempo: { mode: "global", value: wc.tempo ?? "" },
  };
}

function buildLegacyBlocs(
  sessionId: string,
  rows: Array<{ key: string; value: unknown }>,
  weekNumber: number,
): WorkoutBlocData[] {
  // Find ExosMap that contains this sessionId
  let exercises: Exercise[] | null = null;
  for (const row of rows) {
    const exosMap = row.value as Record<string, Exercise[]>;
    if (exosMap && exosMap[sessionId]) {
      exercises = exosMap[sessionId];
      break;
    }
  }
  if (!exercises || exercises.length === 0) return [];

  // Group by bloc field
  const grouped = new Map<string, Exercise[]>();
  for (const ex of exercises) {
    const blocName = ex.bloc ?? "Séance";
    const arr = grouped.get(blocName) ?? [];
    arr.push(ex);
    grouped.set(blocName, arr);
  }

  return Array.from(grouped.entries()).map(([blocName, exList], idx) => ({
    id: `legacy-bloc-${idx}`,
    name: blocName,
    series_mode: "libre" as const,
    timing_mode: "libre" as const,
    exercices: exList.map((ex) => {
      // weeks keys are stored as strings in JSON
      const wc: WeekConfig | undefined =
        (ex.weeks as Record<string, WeekConfig>)?.[String(weekNumber)] ??
        (ex.weeks as Record<string, WeekConfig>)?.["1"] ??
        undefined;
      return {
        id: ex.id,
        exercise_id: ex.exercise_id,
        exercise_name: ex.name,
        muscle: ex.target,
        params: weekConfigToParams(wc, wc?.sets ?? 3),
        mode: "classique" as const,
      };
    }),
  }));
}

// ── ProgSession → WorkoutBlocData ──────────────────────────────────────────────

/**
 * Builds display-ready blocs from a ProgSession's blocs, resolving per-week
 * params to `weekNumber`. Shared by the normal template path and the coach
 * per-day override path (override passes flat single-week blocs + week 1).
 */
function buildProgBlocs(
  progBlocs: Bloc[],
  weekNumber: number,
): WorkoutBlocData[] {
  return progBlocs.map((bloc) => {
    const nbSeriesFixed =
      bloc.series_mode === "fixe" && bloc.series_count
        ? bloc.series_count
        : null;

    return {
      id: bloc.id,
      name: bloc.name,
      color: bloc.color,
      series_mode: bloc.series_mode,
      series_count: bloc.series_count,
      timing_mode: bloc.timing_mode,
      timing_repos_min: bloc.timing_repos_min,
      timing_repos_sec: bloc.timing_repos_sec,
      timing_depart_min: bloc.timing_depart_min,
      timing_depart_sec: bloc.timing_depart_sec,
      instructions: bloc.instructions,
      fiches: bloc.fiches,
      exercices: bloc.exercices.map((ex) => {
        // Params par occurrence (Record) ou plats ; une occurrence sans valeur
        // propre reprend la dernière définie avant elle.
        const params: ExerciceParams =
          resolveExerciceParams(ex.params, weekNumber) ?? defaultExerciceParams();

        // Guard against incomplete/corrupt stored params
        const def = defaultExerciceParams(params.nb_series);
        const safeParams: ExerciceParams = {
          ...def,
          ...params,
          reps: params.reps ?? def.reps,
          reps_mode: params.reps_mode ?? def.reps_mode,
          charge: params.charge ?? def.charge,
          rir: params.rir ?? def.rir,
          tempo: params.tempo ?? def.tempo,
        };

        const effectiveNbSeries = nbSeriesFixed ?? safeParams.nb_series;

        return {
          id: ex.id,
          exercise_id: ex.exercise_id,
          exercise_name: ex.exercise_name,
          muscle: (ex as { muscle?: string }).muscle,
          params: { ...safeParams, nb_series: effectiveNbSeries },
          mode: ex.mode,
          libre_text: ex.libre_text,
          methode_id: ex.methode_id,
          comment: (ex as { comment?: string }).comment,
          superset_with_next: ex.superset_with_next,
          youtube_id: ex.youtube_id,
          video_request: resolveVideoRequest(ex, weekNumber),
        };
      }),
    };
  });
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useWorkoutSession(workoutLogId: string | undefined): WorkoutSessionResult {
  const { athleteId } = useAthleteContext();

  const {
    data: wlog, isLoading: loadingLog, isPending: logPending, isError: logError,
    fetchStatus: logFetchStatus, refetch: refetchLogQuery,
  } = useQuery({
    queryKey: ["workout-log-detail", workoutLogId],
    enabled: !!workoutLogId,
    staleTime: STALE_MS,
    // L'erreur DOIT remonter : avant, elle était avalée (data = null) et la page
    // prenait « pas de saisie » pour la vérité → la 1re série envoyée au retour
    // du réseau effaçait coachOverride et commentaires. Ici React Query réessaie.
    // Séance créée hors ligne puis fusionnée par le serveur : lire la vraie.
    queryFn: () => getWorkoutLog(resolveWorkoutId(workoutLogId!)),
  });
  // `wlog === null` = log réellement absent (lu avec succès) ; `undefined` = pas encore lu.
  const logStatus: WorkoutSessionResult["logStatus"] =
    wlog !== undefined && !logPending ? "ready"
    : logError ? "error"
    : logFetchStatus === "paused" ? "paused"
    : "pending";
  const refetchLog = useCallback(() => { void refetchLogQuery(); }, [refetchLogQuery]);

  const { data: microcycle } = useQuery({
    queryKey: cycleKeys.microcycle(wlog?.microcycle_id),
    enabled: !!wlog?.microcycle_id,
    staleTime: 300_000,
    queryFn: () => getMicrocycle(wlog!.microcycle_id!),
  });

  const { data: progSessions = [], isLoading: loadingSessions } = useProgrammation(athleteId);

  // Legacy fallback: enabled once progSessions loaded and session_id not found in new format
  const needsLegacy =
    !!wlog && !loadingSessions && progSessions.every((s) => s.id !== wlog.session_id);

  const { data: legacyExosRows = [], isLoading: loadingLegacy } = useQuery({
    queryKey: ["legacy-exos", athleteId],
    enabled: needsLegacy,
    staleTime: 300_000,
    queryFn: () => listLegacyCycleExercises(athleteId),
  });

  // Occurrence de la séance = rang chronologique de ce log parmi les logs non
  // « skipped » de la même séance (1re fois = 1, 2e fois = 2…), tous cycles confondus.
  const { data: sessionRank, isLoading: loadingRank } = useQuery({
    queryKey: planningKeys.occurrence(athleteId, wlog?.session_id, wlog?.scheduled_date),
    enabled: !!athleteId && !!wlog?.session_id && !!wlog?.scheduled_date,
    staleTime: STALE_MS,
    queryFn: () => fetchSessionOccurrence(athleteId!, wlog!.session_id, wlog!.scheduled_date),
  });

  return useMemo(() => {
    // Legacy (asp:exos) : semaines de bloc, pas d'occurrences
    const legacyWeek = wlog?.week_number ?? microcycle?.week_number ?? 1;
    const weekNumber = sessionRank ?? legacyWeek;
    const isLoading = loadingLog || loadingSessions || loadingRank || (needsLegacy && loadingLegacy);

    const empty: WorkoutSessionResult = {
      isLoading,
      logStatus,
      refetchLog,
      workoutLogId: null,
      sessionId: null,
      sessionName: "",
      sessionShort: "",
      blocs: [],
      status: "planned",
      rpeScore: null,
      durationSec: null,
      scheduledDate: null,
      weekNumber: 1,
      sessionFiches: [],
      athleteModifications: null,
      rescheduledByAthlete: false,
      originalScheduledDate: null,
      criterion: null,
      criterionMet: null,
      planFrozen: false,
      planChanged: false,
      prescribed: null,
    };

    if (!wlog) return empty;

    const mods = (wlog.athlete_modifications as AthleteModifications | null) ?? null;
    const progSession = progSessions.find((s) => s.id === wlog.session_id);
    // Séance faite : prévu figé. Sinon ce que le coach a prévu aujourd'hui
    // (adaptation du jour, à défaut le programme) : c'est ce que l'athlète fait.
    const plan = workoutPlanSource(
      wlog.status === "completed" ? wlog : { ...wlog, prescribed: null }, progSession, weekNumber,
    );

    if (plan.blocs.length === 0 && !progSession) {
      // Still loading legacy data
      if (needsLegacy && loadingLegacy) {
        return { ...empty, isLoading: true };
      }

      // Build from legacy exos format
      const legacyBlocs = buildLegacyBlocs(wlog.session_id, legacyExosRows, legacyWeek);

      return {
        isLoading: false,
        logStatus,
        refetchLog,
        workoutLogId: wlog.id,
        sessionId: wlog.session_id,
        sessionName: wlog.session_name,
        sessionShort: wlog.session_name.slice(0, 3).toUpperCase(),
        blocs: legacyBlocs,
        status: wlog.status,
        rpeScore: wlog.rpe_score ?? null,
        durationSec: workoutDurationSec(wlog),
        scheduledDate: wlog.scheduled_date,
        weekNumber,
        sessionFiches: [],
        athleteModifications: (wlog.athlete_modifications as AthleteModifications | null) ?? null,
        rescheduledByAthlete: wlog.rescheduled_by_athlete ?? false,
        originalScheduledDate: wlog.original_scheduled_date ?? null,
        criterion: null,
        criterionMet: wlog.criterion_met ?? null,
        planFrozen: false,
        planChanged: false,
        prescribed: null,
      };
    }

    const override = mods?.coachOverride?.blocs?.length ? mods.coachOverride : null;
    const name = (plan.frozen ? wlog.prescribed?.name : null) ?? progSession?.name ?? wlog.session_name;

    return {
      isLoading: false,
      logStatus,
      refetchLog,
      workoutLogId: wlog.id,
      sessionId: wlog.session_id,
      sessionName: name,
      sessionShort: override || !progSession
        ? (progSession?.short ?? wlog.session_name).slice(0, 3).toUpperCase()
        : progSession.short,
      blocs: buildProgBlocs(plan.blocs, plan.occurrence),
      status: wlog.status,
      rpeScore: wlog.rpe_score ?? null,
      durationSec: workoutDurationSec(wlog),
      scheduledDate: wlog.scheduled_date,
      weekNumber,
      sessionFiches: override ? override.fiches ?? [] : progSession?.fiches ?? [],
      athleteModifications: mods,
      rescheduledByAthlete: wlog.rescheduled_by_athlete ?? false,
      originalScheduledDate: wlog.original_scheduled_date ?? null,
      criterion: plan.criterion,
      criterionMet: wlog.criterion_met ?? null,
      planFrozen: plan.frozen,
      planChanged: plan.changed,
      prescribed: plan.blocs.length === 0 ? null : {
        v: 1, name, occurrence: plan.occurrence, rank: weekNumber, blocs: plan.blocs,
        success_criterion: override?.success_criterion ?? progSession?.success_criterion ?? null,
      },
    };
  }, [wlog, progSessions, microcycle, loadingLog, loadingSessions, needsLegacy, loadingLegacy, legacyExosRows, sessionRank, loadingRank, logStatus, refetchLog]);
}

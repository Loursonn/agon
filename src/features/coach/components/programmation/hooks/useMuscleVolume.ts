import { STALE_MS } from "@/lib/queryCache";
import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { listDoneSets, listWorkoutLogs, workoutKeys, type WorkoutListParams } from "@/api/workouts"
import { computeWeeklyMuscleVolume, weekStartsBetween, type PlannedLog, type WeekVolume } from "@/lib/muscleVolume"
import { addDaysIso } from "@/lib/retoursPeriod"
import { useProgrammation } from "./useProgrammation"
import { useExerciseBankMuscles } from "./useExerciseBankMuscles"

export interface MuscleVolumeData {
  /** Lundis des semaines affichées, dans l'ordre */
  weeks: string[]
  byWeek: Record<string, WeekVolume>
  isLoading: boolean
  /** Les séries faites n'ont pas pu être lues : ne pas afficher 0. */
  isError: boolean
}

/**
 * Séries par muscle et par semaine d'un athlète sur [startISO, endISO] :
 * séances planifiées (workout_logs) × exercices de son programme × muscles
 * de la banque (ou surcharge du programme).
 *
 * `withDone: false` : prévu seul, la saisie des athlètes n'est pas lue.
 */
export function useMuscleVolume(athleteId: string | undefined, startISO: string | undefined, endISO: string | undefined, { withDone = true }: { withDone?: boolean } = {}): MuscleVolumeData {
  const { data: sessions = [], isLoading: l1 } = useProgrammation(athleteId)
  const { data: bank, isLoading: l2 } = useExerciseBankMuscles()

  // Toutes les occurrences : le rang d'une séance se compte depuis sa 1re planification,
  // pas depuis le début de la plage affichée.
  const params: WorkoutListParams = { athleteIds: athleteId ? [athleteId] : [], excludeStatuses: ["skipped"], withMods: false }
  const { data: logs = [], isLoading: l3 } = useQuery<PlannedLog[]>({
    queryKey: workoutKeys.list(params),
    enabled: !!athleteId,
    staleTime: STALE_MS,
    queryFn: () => listWorkoutLogs(params),
  })

  const weeks = useMemo(
    () => (startISO && endISO ? weekStartsBetween(startISO, endISO) : []),
    [startISO, endISO],
  )

  // Séries faites : seulement les semaines affichées (la saisie est lourde).
  const from = weeks[0] ?? ""
  const to = weeks.length ? addDaysIso(weeks[weeks.length - 1], 6) : ""
  const { data: doneSets, isLoading: l4, isError } = useQuery({
    queryKey: workoutKeys.doneSets(athleteId ?? "", from, to),
    enabled: withDone && !!athleteId && !!from,
    staleTime: STALE_MS,
    queryFn: () => listDoneSets(athleteId!, from, to),
  })

  const byWeek = useMemo(
    () => computeWeeklyMuscleVolume({ sessions, logs, bank: bank ?? new Map(), weekStarts: weeks, doneSets }),
    [sessions, logs, bank, weeks, doneSets],
  )

  return { weeks, byWeek, isLoading: l1 || l2 || l3 || l4, isError: isError && !doneSets }
}

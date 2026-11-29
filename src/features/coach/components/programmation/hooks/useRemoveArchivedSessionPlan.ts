import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { localIsoDay } from "@shared/domain/dates"
import { deletePlannedWorkouts, invalidateWorkouts } from "@/api/workouts"

/**
 * Séance du programme archivée : retire ses séances à venir du calendrier
 * (à partir de demain). Celles faites, commencées, notées ou liées à une
 * activité de montre restent (`deletePlannedWorkouts`).
 */
export function useRemoveArchivedSessionPlan(athleteId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (sessionId: string) =>
      deletePlannedWorkouts({ athleteId, sessionId, after: localIsoDay() }),
    onSuccess: () => void invalidateWorkouts(qc, { athleteId }),
    onError: () => toast.error("Séance archivée, mais ses séances à venir sont restées dans le calendrier"),
  })
}

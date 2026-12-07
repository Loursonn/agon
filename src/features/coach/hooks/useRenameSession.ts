/** Nom d'une séance changé depuis le Planning : adaptateurs React Query de `src/api/workouts.ts`. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { IsoDay } from "@shared/domain/dates";
import { invalidateWorkouts, renamePlannedWorkouts, renameWorkoutLog } from "@/api/workouts";

/** Ce jour seulement. */
export function useRenameWorkoutLog(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { logId: string; name: string }) => renameWorkoutLog(v.logId, v.name),
    onSuccess: (_d, v) => void invalidateWorkouts(qc, { athleteId, logId: v.logId }),
    onError: () => toast.error("Nom de la séance non enregistré"),
  });
}

/** Séance du programme : les séances encore prévues prennent le nouveau nom. */
export function useRenamePlannedWorkouts(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { sessionId: string; name: string; from: IsoDay }) =>
      renamePlannedWorkouts({ athleteId, ...v }),
    onSuccess: () => void invalidateWorkouts(qc, { athleteId }),
    onError: () => toast.error("Nom des séances prévues non mis à jour"),
  });
}

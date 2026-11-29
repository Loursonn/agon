import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cancelWorkoutEntries, invalidateWorkouts, isWorkoutAlreadyDone } from "@/api/workouts";
import { clearDraft, workoutDraftKey } from "@/lib/localDraft";
import { hasPendingWrite } from "@/lib/offline/writes";

/** Clé localStorage de la séance muscu en cours (minuteur, « Revenir à la séance »). */
export const ACTIVE_WORKOUT_KEY = "activeWorkoutSession";

export const CANCEL_PENDING_MESSAGE = "Saisie pas encore envoyée : attends le retour du réseau pour annuler la séance.";

/**
 * Efface sur le téléphone tout ce qui dit « séance en cours » pour `logId` :
 * brouillon des séries et séance active (bouton « Revenir à la séance »).
 */
export function forgetLocalWorkout(athleteId: string | null | undefined, logId: string): void {
  if (athleteId) clearDraft(workoutDraftKey(athleteId, logId));
  try {
    const stored = localStorage.getItem(ACTIVE_WORKOUT_KEY);
    if (stored && (JSON.parse(stored) as { id?: string }).id === logId) localStorage.removeItem(ACTIVE_WORKOUT_KEY);
  } catch {
    localStorage.removeItem(ACTIVE_WORKOUT_KEY);
  }
}

/**
 * « Annuler la séance » (muscu) : efface ce qui a été commencé et remet la
 * séance prévue « à faire ». Jamais une séance réalisée (refus du serveur).
 * Sans réseau avec une saisie en attente : refusé (la file la renverrait
 * juste après l'annulation).
 */
export function useCancelWorkout(athleteId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (logId: string) => {
      if (hasPendingWrite(logId)) throw Object.assign(new Error(CANCEL_PENDING_MESSAGE), { code: "PENDING_WRITE" });
      return cancelWorkoutEntries(logId);
    },
    onSuccess: (_row, logId) => {
      forgetLocalWorkout(athleteId, logId);
      void invalidateWorkouts(qc, { athleteId, logId });
      toast.success("Séance annulée · elle reste à faire");
    },
    onError: (e) => {
      if ((e as { code?: string }).code === "PENDING_WRITE") toast.error(CANCEL_PENDING_MESSAGE);
      else if (isWorkoutAlreadyDone(e)) toast.error("Séance déjà réalisée : elle ne peut pas être annulée");
      else toast.error("Annulation impossible, réessaie");
    },
  });
}

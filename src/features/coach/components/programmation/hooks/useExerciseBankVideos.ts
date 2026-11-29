import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { exerciseKeys, getExerciseBankVideos, invalidateExercises, setExerciseVideo } from "@/api/exercises"

/**
 * Vidéos de la banque (exercise_id → youtube_id) pour l'éditeur de séance :
 * un seul appel pour toutes les lignes d'exercice, clé partagée.
 */
export function useExerciseBankVideos() {
  return useQuery<Record<string, string>>({
    queryKey: exerciseKeys.bankVideos,
    staleTime: 5 * 60_000,
    queryFn: getExerciseBankVideos,
  })
}

/** Change la vidéo d'un exercice dans la banque (coach certifié ou admin). */
export function useSetExerciseVideo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ exerciseId, youtubeId }: { exerciseId: string; youtubeId: string | null }) =>
      setExerciseVideo(exerciseId, youtubeId),
    onSuccess: (_d, { exerciseId, youtubeId }) => {
      // Affichage immédiat dans l'éditeur, puis relecture de tout ce qui montre la banque.
      qc.setQueryData<Record<string, string>>(exerciseKeys.bankVideos, (old) => {
        const next = { ...(old ?? {}) }
        if (youtubeId) next[exerciseId] = youtubeId
        else delete next[exerciseId]
        return next
      })
      return invalidateExercises(qc)
    },
  })
}

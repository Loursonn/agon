import { useQuery } from "@tanstack/react-query";
import { listExerciseComments } from "@/api/coachRetours";
import { workoutKeys } from "@/api/workouts";

/** Mots du coach sur les exercices d'une séance (préfixe séances : rafraîchis avec elle). */
export function useCoachExerciseComments(athleteId: string | null | undefined, workoutLogId: string | null | undefined) {
  return useQuery({
    queryKey: [...workoutKeys.log(athleteId ?? "", workoutLogId ?? ""), "coach-comments"],
    enabled: !!athleteId && !!workoutLogId,
    queryFn: () => listExerciseComments([workoutLogId!]),
  });
}

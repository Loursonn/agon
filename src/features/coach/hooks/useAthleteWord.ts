import { useQuery } from "@tanstack/react-query";
import { energyKeys, getEnergyAssignment } from "@/api/energy";
import { getWorkoutLog, workoutKeys } from "@/api/workouts";
import { energyWord, workoutWord, type AthleteWord, type WordTarget } from "@/lib/athleteWord";

/** Mot de l'athlète sur une séance ; `null` si la séance n'existe plus. */
export function useAthleteWord(athleteId: string | undefined, target: WordTarget | null) {
  return useQuery<AthleteWord | null>({
    queryKey: [
      ...(target?.kind === "energy" ? energyKeys.assignment(athleteId ?? "", target.id) : workoutKeys.log(athleteId ?? "", target?.id ?? "")),
      "word",
    ],
    enabled: !!athleteId && !!target,
    queryFn: async () => {
      if (target!.kind === "energy") {
        const a = await getEnergyAssignment(target!.id);
        return a && a.athlete_id === athleteId ? energyWord(a) : null;
      }
      const log = await getWorkoutLog(target!.id);
      return log && log.athlete_id === athleteId ? workoutWord(log) : null;
    },
  });
}

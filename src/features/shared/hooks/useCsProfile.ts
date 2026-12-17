/** Profil de vitesse critique (efforts de course) : adaptateur React Query de `src/api/csProfile.ts`. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { csProfileKeys, invalidateCsProfile, listCsEfforts, setCsEffortIncluded, type CsEffortRow } from "@/api/csProfile";

export function useCsEfforts(athleteId: string | null | undefined) {
  return useQuery<CsEffortRow[]>({
    queryKey: csProfileKeys.efforts(athleteId ?? ""),
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
    queryFn: () => listCsEfforts(athleteId!),
  });
}

/** Le coach coche ou décoche un effort : le serveur recalcule VC, facteur d'endurance et seuil 1. */
export function useSetCsEffortIncluded(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ resultId, included }: { resultId: string; included: boolean | null }) => setCsEffortIncluded(resultId, included),
    onSettled: () => invalidateCsProfile(qc, athleteId),
    onError: () => toast.error("Choix non enregistré"),
  });
}

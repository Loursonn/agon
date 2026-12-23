/** Profil de vitesse critique (efforts de course) : adaptateur React Query de `src/api/csProfile.ts`. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { testHrMax } from "@shared/domain/csZones";
import { applyCsHrMax, csProfileKeys, invalidateCsProfile, listCsEfforts, listCsEffortsHr, listCsEffortsHrAvg, setCsEffortIncluded, type CsEffortRow } from "@/api/csProfile";
import { invalidateReferences } from "@/api/references";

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

/** FC max saisie sur chaque effort de test, par résultat. Une erreur (migration absente) ne bloque pas l'écran. */
export function useCsEffortsHr(athleteId: string | null | undefined) {
  return useQuery<Record<string, number>>({
    queryKey: csProfileKeys.hr(athleteId ?? ""),
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => listCsEffortsHr(athleteId!),
  });
}

/** FC moyenne saisie sur chaque effort de test, par résultat. Comme la FC max, une erreur ne bloque pas l'écran. */
export function useCsEffortsHrAvg(athleteId: string | null | undefined) {
  return useQuery<Record<string, number>>({
    queryKey: csProfileKeys.hrAvg(athleteId ?? ""),
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: () => listCsEffortsHrAvg(athleteId!),
  });
}

/** Le coach valide la FC max des tests : elle devient la référence FCmax du profil. */
export function useApplyCsHrMax(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bpm: number) => applyCsHrMax(athleteId, bpm),
    onSettled: () => invalidateReferences(qc, athleteId),
    onError: () => toast.error("FC max non enregistrée"),
  });
}

/** FC max atteinte aux efforts de test VC retenus (`null` si aucune n'est saisie). */
export function useVcHrMax(athleteId: string | null | undefined): number | null {
  const { data: efforts = [] } = useCsEfforts(athleteId);
  const { data: hr } = useCsEffortsHr(athleteId);
  return testHrMax(efforts.map((e) => ({ used: e.used, hrMax: hr?.[e.resultId] })));
}

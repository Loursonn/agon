/** Efforts de 3 / 6 / 12 min détectés dans les séances de course : adaptateur React Query de `src/api/effortDetection.ts`. */
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays, localIsoDay } from "@shared/domain/dates";
import { effortKey, pendingProposals, proposeFromBest, type EffortProposal } from "@shared/domain/bestEfforts";
import {
  countEffortAsTest,
  detectRecentEfforts,
  DETECTION_DAYS,
  effortDetectionKeys,
  ignoreEffort,
  invalidateEffortDetection,
  listEffortDecisions,
  type CountEffortInput,
} from "@/api/effortDetection";
import { useActiveReferences } from "@/features/shared/hooks/useReferences";
import { useCsEfforts } from "@/features/shared/hooks/useCsProfile";

/** Propositions en attente : efforts maximaux détectés, ni tranchés ni déjà comptés. */
export function useEffortProposals(athleteId: string | null | undefined) {
  const id = athleteId ?? "";
  const detected = useQuery({
    queryKey: effortDetectionKeys.detected(id),
    enabled: !!athleteId,
    staleTime: 10 * 60_000,
    queryFn: () => detectRecentEfforts(id, addDays(localIsoDay(), -DETECTION_DAYS)),
  });
  const decisions = useQuery({
    queryKey: effortDetectionKeys.decisions(id),
    enabled: !!athleteId,
    staleTime: 60_000,
    queryFn: () => listEffortDecisions(id),
  });
  const refs = useActiveReferences(athleteId);
  const efforts = useCsEfforts(athleteId);

  const proposals = useMemo<EffortProposal[]>(() => {
    if (!detected.data || !decisions.data) return [];
    const csKmh = refs.data?.["VC"]?.value ?? null;
    const vmaKmh = refs.data?.["VMA"]?.value ?? null;
    const all = detected.data.flatMap((a) => proposeFromBest({ id: a.id, title: a.title, localDate: a.localDate }, a.efforts, { csKmh, vmaKmh }));
    const decided = new Set(decisions.data.map((d) => effortKey(d.activityId, d.durationS)));
    return pendingProposals(all, decided, efforts.data ?? []);
  }, [detected.data, decisions.data, refs.data, efforts.data]);

  return {
    proposals,
    isLoading: detected.isLoading || decisions.isLoading,
    isError: detected.isError || decisions.isError,
  };
}

/** Clic du coach : crée le test (le profil VC se recalcule) ou ignore l'effort. */
export function useEffortDecision(athleteId: string) {
  const qc = useQueryClient();
  const count = useMutation({
    mutationFn: (p: Omit<CountEffortInput, "athleteId">) => countEffortAsTest({ ...p, athleteId }),
    onSuccess: () => toast.success("Effort compté comme test"),
    onError: () => toast.error("Test non créé"),
    onSettled: () => invalidateEffortDetection(qc, athleteId),
  });
  const ignore = useMutation({
    mutationFn: ({ activityId, durationS }: { activityId: string; durationS: number }) => ignoreEffort(athleteId, activityId, durationS),
    onError: () => toast.error("Choix non enregistré"),
    onSettled: () => invalidateEffortDetection(qc, athleteId),
  });
  return { count, ignore };
}

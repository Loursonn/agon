import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { localIsoDay } from "@shared/domain/dates";
import { bilanKeys, getBilan, type BilanViews } from "@/api/bilan";
import { bilanShareKeys, invalidateBilanShares, listBilanShares, markBilanSeen, shareBilan, unshareBilan } from "@/api/bilanShares";
import type { Dates } from "@/lib/bilanShare";
import { STALE_MS } from "@/lib/queryCache";

/** Bilan calculé d'une période (coach). */
export function useBilan(athleteId: string | undefined, dates: Dates | null) {
  const today = localIsoDay();
  return useQuery({
    queryKey: bilanKeys.period(athleteId ?? "", dates?.from ?? null, dates?.to ?? null, today),
    queryFn: () => getBilan(athleteId!, dates!, today),
    enabled: Boolean(athleteId && dates),
    staleTime: STALE_MS,
  });
}

/** Bilans partagés (chiffres figés), les plus récents d'abord. */
export function useBilanShares(athleteId: string | null | undefined) {
  return useQuery({
    queryKey: bilanShareKeys.all(athleteId ?? ""),
    queryFn: () => listBilanShares(athleteId!),
    enabled: Boolean(athleteId),
    staleTime: STALE_MS,
  });
}

export function useShareBilan(athleteId: string, coachId: string | undefined) {
  const qc = useQueryClient();
  const done = () => invalidateBilanShares(qc, athleteId);
  const share = useMutation({
    mutationFn: (a: { views: BilanViews; message: string }) => {
      if (!coachId) throw new Error("Session expirée");
      return shareBilan({ athleteId, coachId, ...a });
    },
    onSuccess: () => { toast.success("Bilan partagé"); return done(); },
    onError: () => toast.error("Bilan non partagé"),
  });
  const unshare = useMutation({
    mutationFn: unshareBilan,
    onSuccess: () => { toast.success("Partage retiré"); return done(); },
    onError: () => toast.error("Partage non retiré"),
  });
  return { share, unshare };
}

/** L'athlète a ouvert son bilan. Silencieux : un échec se rejoue à la prochaine ouverture. */
export function useMarkBilanSeen(athleteId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: markBilanSeen,
    onSuccess: () => athleteId ? invalidateBilanShares(qc, athleteId) : undefined,
  });
}

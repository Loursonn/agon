import { STALE_MS } from "@/lib/queryCache";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  coachRetourKeys, getWeeklyRetour, invalidateCoachRetours, listAthleteRetours, listWeekValidations, reactToRetour,
  setWeekValidation, upsertWeeklyRetour,
  type RetourReaction, type WeeklyRetour, type WeekValidation,
} from "@/api/coachRetours";

export type { RetourReaction, WeeklyRetour, WeekValidation } from "@/api/coachRetours";

export const RETOUR_REACTIONS: { key: RetourReaction; emoji: string; label: string }[] = [
  { key: "like",   emoji: "👍", label: "Bien reçu" },
  { key: "strong", emoji: "💪", label: "Motivé" },
  { key: "fire",   emoji: "🔥", label: "À fond" },
  { key: "heart",  emoji: "❤️", label: "Merci" },
];

export function reactionEmoji(r: string | null | undefined): string | null {
  return RETOUR_REACTIONS.find((x) => x.key === r)?.emoji ?? null;
}

export function useWeeklyCoachRetour(athleteId: string | undefined, weekStart: string | undefined) {
  return useQuery<WeeklyRetour | null>({
    queryKey: coachRetourKeys.week(athleteId, weekStart),
    queryFn: () => getWeeklyRetour(athleteId!, weekStart!),
    enabled: !!athleteId && !!weekStart,
    staleTime: STALE_MS,
  });
}

/** Tous les retours de l'athlète, du plus récent au plus ancien. */
export function useAthleteRetours(athleteId: string | undefined) {
  return useQuery<WeeklyRetour[]>({
    queryKey: coachRetourKeys.list(athleteId),
    queryFn: () => listAthleteRetours(athleteId!),
    enabled: !!athleteId,
    staleTime: STALE_MS,
  });
}

export function useReactWeeklyRetour() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ retourId, reaction }: { retourId: string; athleteId: string; reaction: RetourReaction }) =>
      reactToRetour(retourId, reaction),
    onMutate: async ({ retourId, athleteId, reaction }) => {
      const key = coachRetourKeys.list(athleteId);
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<WeeklyRetour[]>(key);
      qc.setQueryData<WeeklyRetour[]>(key, (old = []) =>
        old.map((r) => (r.id === retourId ? { ...r, athlete_reaction: reaction, reacted_at: new Date().toISOString() } : r)),
      );
      return { prev };
    },
    onError: (_err, vars, ctx) => {
      qc.setQueryData(coachRetourKeys.list(vars.athleteId), ctx?.prev);
    },
    onSettled: (_data, _err, vars) => invalidateCoachRetours(qc, vars.athleteId),
  });
}

export function useUpsertWeeklyRetour() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: upsertWeeklyRetour,
    onSuccess: (data) => {
      qc.setQueryData(coachRetourKeys.week(data.athlete_id, data.week_start), data);
      void invalidateCoachRetours(qc, data.athlete_id);
    },
  });
}

/** Coach : valide ou annule le « Bilan de la semaine » (côté coach seulement). */
export function useSetWeekValidation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ athleteId, weekStart, validated }: { athleteId: string; weekStart: string; validated: boolean }) =>
      setWeekValidation(athleteId, weekStart, validated),
    onSuccess: (data, vars) => {
      if (data) qc.setQueryData(coachRetourKeys.week(vars.athleteId, vars.weekStart), data);
      void invalidateCoachRetours(qc, vars.athleteId);
    },
  });
}

/** Validations d'une semaine pour plusieurs athlètes (accueil coach). */
export function useWeekValidations(athleteIds: readonly string[], weekStart: string) {
  return useQuery<WeekValidation[]>({
    queryKey: coachRetourKeys.validations(weekStart, athleteIds),
    queryFn: () => listWeekValidations(athleteIds, weekStart),
    enabled: athleteIds.length > 0,
    staleTime: STALE_MS,
  });
}

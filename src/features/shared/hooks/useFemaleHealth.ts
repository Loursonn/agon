/**
 * Adaptateurs React Query du suivi de la femme (`src/api/femaleHealth.ts`).
 * Calculs : `@shared/domain/cycle` (point d'attention, alertes).
 */
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { STALE_MS } from "@/lib/queryCache";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import {
  ackRefOf, cycleAttention, femaleAlerts, type FemaleAlert, type MoodDay,
} from "@shared/domain/cycle";
import { wellnessEntries } from "@shared/domain/wellness";
import {
  ackFemaleAlert, defaultCycleSince, femaleKeys, getCycleDays, getFemaleAlertAcks, getFemaleIntake, getFemaleTracking,
  invalidateFemaleHealth, saveFemaleIntake, setFemaleTracking, type IntakeAnswers,
} from "@/api/femaleHealth";
import { useWellnessHistory } from "./useWellness";

export function useFemaleTracking(athleteId: string | null | undefined) {
  return useQuery({
    queryKey: femaleKeys.tracking(athleteId ?? ""),
    queryFn: () => getFemaleTracking(athleteId!),
    enabled: !!athleteId,
    staleTime: STALE_MS,
  });
}

export function useSetFemaleTracking(athleteId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => setFemaleTracking(athleteId!, enabled),
    onSettled: () => (athleteId ? invalidateFemaleHealth(qc, athleteId) : undefined),
  });
}

export function useCycleDays(athleteId: string | null | undefined, opts: { enabled?: boolean } = {}) {
  const since = defaultCycleSince();
  return useQuery({
    queryKey: femaleKeys.days(athleteId ?? "", since),
    queryFn: () => getCycleDays(athleteId!, since),
    enabled: !!athleteId && opts.enabled !== false,
    staleTime: STALE_MS,
  });
}

export function useFemaleIntake(athleteId: string | null | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: femaleKeys.intake(athleteId ?? ""),
    queryFn: () => getFemaleIntake(athleteId!),
    enabled: !!athleteId && opts.enabled !== false,
    staleTime: STALE_MS,
  });
}

export function useSaveFemaleIntake(athleteId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: IntakeAnswers) => saveFemaleIntake(athleteId!, a),
    onSettled: () => (athleteId ? invalidateFemaleHealth(qc, athleteId) : undefined),
  });
}

/** Point d'attention du jour (sous le feu), vide si le suivi n'est pas activé. */
export function useCycleAttention(athleteId: string | null | undefined, today: IsoDay = localIsoDay()) {
  const tracking = useFemaleTracking(athleteId);
  const days = useCycleDays(athleteId, { enabled: tracking.data === true });
  return useMemo(
    () => (tracking.data === true && days.data ? cycleAttention(days.data, today) : []),
    [tracking.data, days.data, today],
  );
}

/** Alertes « à orienter » du coach, filtrées par ses « C'est fait ». */
export function useFemaleAlerts(athleteId: string | null | undefined, today: IsoDay = localIsoDay()) {
  const tracking = useFemaleTracking(athleteId);
  const on = tracking.data === true;
  const days = useCycleDays(athleteId, { enabled: on });
  const intake = useFemaleIntake(athleteId, { enabled: on });
  const wellness = useWellnessHistory(on ? athleteId : null);
  const acks = useQuery({
    queryKey: femaleKeys.acks(athleteId ?? ""),
    queryFn: () => getFemaleAlertAcks(athleteId!),
    enabled: !!athleteId && on,
    staleTime: STALE_MS,
  });
  const alerts = useMemo<FemaleAlert[]>(() => {
    if (!on || !days.data || intake.data === undefined || !acks.data) return [];
    const mood: MoodDay[] = wellness.data
      ? wellnessEntries(wellness.data).map((e) => ({ day: e.day, energie: e.items.energie, envie: e.envie }))
      : [];
    return femaleAlerts({ today, days: days.data, intake: intake.data, wellness: mood, acks: acks.data });
  }, [on, days.data, intake.data, acks.data, wellness.data, today]);
  return { alerts, isLoading: tracking.isLoading || (on && (days.isLoading || intake.isLoading || acks.isLoading)) };
}

export function useAckFemaleAlert(athleteId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: FemaleAlert) => ackFemaleAlert(athleteId!, a.key, ackRefOf(a, localIsoDay())),
    onSettled: () => (athleteId ? invalidateFemaleHealth(qc, athleteId) : undefined),
  });
}

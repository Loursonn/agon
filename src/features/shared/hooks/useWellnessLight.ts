/** Feu du matin : adaptateur React Query de `src/api/wellnessLight.ts`. */
import { STALE_MS } from "@/lib/queryCache";
import { useQuery } from "@tanstack/react-query";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import type { LightResult } from "@shared/domain/wellnessLight";
import { getAndSaveWellnessLight, getSavedWellnessLights, wellnessLightKeys, type SavedLight } from "@/api/wellnessLight";

export function useWellnessLight(athleteId: string | null | undefined, day: IsoDay = localIsoDay()) {
  return useQuery<LightResult | null>({
    queryKey: wellnessLightKeys.day(athleteId ?? "", day),
    enabled: !!athleteId,
    staleTime: STALE_MS,
    queryFn: () => getAndSaveWellnessLight(athleteId!, day),
  });
}

/** Feux enregistrés du jour pour plusieurs athlètes, en une requête (accueil coach). */
export function useSavedWellnessLights(athleteIds: readonly string[], day: IsoDay = localIsoDay()) {
  return useQuery<Record<string, SavedLight>>({
    queryKey: wellnessLightKeys.saved(day, athleteIds),
    enabled: athleteIds.length > 0,
    staleTime: STALE_MS,
    queryFn: () => getSavedWellnessLights(athleteIds, day),
  });
}

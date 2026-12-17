/**
 * Références d'un athlète pour lire ses séances de course : celles du profil
 * (`useAthleteReferences`), avec la VC retenue (test ou profil, la plus
 * récente) et sa vitesse au seuil 1. Ainsi « 90 % VC » et « Allure SV2 »
 * donnent la même allure dans la séance que sur le profil sportif.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { localIsoDay } from "@shared/domain/dates";
import { S1_REF_KEY } from "@shared/domain/namedPaces";
import { criticalSpeedKeys, getAthleteRetainedCriticalSpeed } from "@/api/criticalSpeed";
import { STALE_MS } from "@/lib/queryCache";
import { useAthleteReferences, type AthleteReferences } from "./useAthleteReferences";

export function useAthletePaceRefs(athleteId: string | null | undefined) {
  const refs = useAthleteReferences(athleteId);
  const day = localIsoDay();
  const cs = useQuery({
    queryKey: criticalSpeedKeys.retained(athleteId ?? "", day),
    queryFn: () => getAthleteRetainedCriticalSpeed(athleteId!, day),
    enabled: !!athleteId,
    staleTime: STALE_MS,
  });
  const data = useMemo<AthleteReferences | undefined>(() => {
    if (!refs.data) return refs.data;
    const out: AthleteReferences = { ...refs.data };
    if (cs.data?.csKmh) out.VC = cs.data.csKmh;
    if (cs.data?.s1Kmh) out[S1_REF_KEY] = cs.data.s1Kmh;
    return out;
  }, [refs.data, cs.data]);
  // Attendre aussi la VC retenue : sinon le seuil 1 passe un instant à VC × 0,84.
  return { data: cs.isLoading ? undefined : data, isLoading: refs.isLoading || cs.isLoading };
}

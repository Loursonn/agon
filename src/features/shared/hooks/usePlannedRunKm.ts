/**
 * Km de course prévus (« prévisionnel ») d'un athlète entre deux jours :
 * adaptateur React Query. Calcul : `@shared/domain/plannedRunKm`.
 *
 * Vitesse critique et bornes de zones ne sont lues que si une étape en a
 * besoin (bloc en durée sans allure chiffrée) : la VC lit des séries de montre.
 */
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { fiveZoneBounds } from "@shared/domain/hrZones";
import { namedPaceInputsFromRefs, namedPaces } from "@shared/domain/namedPaces";
import {
  plannedKmBetween,
  plannedRuns,
  runPlanNeeds,
  type PlannedKmSummary,
  type PlannedRun,
  type RunPlanContext,
} from "@shared/domain/plannedRunKm";
import { energyKeys, getPlannedRunRows } from "@/api/energy";
import { STALE_MS } from "@/lib/queryCache";
import { useAthleteReferences } from "./useAthleteReferences";
import { useAthleteCriticalSpeed } from "./useCriticalSpeed";
import { useZoneBoundsAt } from "./useZoneModels";

const SPEED_REFS = ["VMA", "VC", "Allure 10K", "Allure semi", "Allure marathon"];

export function usePlannedRunKm(athleteId: string | null | undefined, from: IsoDay, to: IsoDay) {
  const rows = useQuery({
    queryKey: energyKeys.plannedRuns(athleteId ?? "", from, to),
    enabled: !!athleteId,
    staleTime: STALE_MS,
    queryFn: () => getPlannedRunRows(athleteId!, from, to),
  });
  const needs = useMemo(() => runPlanNeeds(rows.data ?? []), [rows.data]);
  const refs = useAthleteReferences(athleteId);
  const today = localIsoDay();
  const cs = useAthleteCriticalSpeed(needs.speeds ? athleteId : null, today);
  const bounds = useZoneBoundsAt(needs.bounds ? athleteId : null, today);

  const runs = useMemo<PlannedRun[]>(() => {
    const vals = refs.data ?? {};
    const speedRefs: Record<string, number> = {};
    for (const k of SPEED_REFS) if (vals[k]) speedRefs[k] = vals[k];
    const s1Kmh = cs.data?.s1Kmh ?? null;
    const csKmh = cs.data?.current?.csKmh ?? null;
    const ctx: RunPlanContext = {
      bounds: bounds.data?.bounds ?? fiveZoneBounds(vals),
      fcmax: vals.FCmax ?? null,
      speedRefs,
      s1Kmh,
      csKmh,
      // Les 7 allures (EF, zone 2, SV1…), fixées par le coach ou calculées : base des km estimés.
      paces: namedPaces(namedPaceInputsFromRefs(vals, { csKmh, s1Kmh })),
    };
    return plannedRuns(rows.data ?? [], ctx);
  }, [rows.data, refs.data, cs.data, bounds.data]);

  const isLoading =
    rows.isLoading || refs.isLoading || (needs.speeds && cs.isLoading) || (needs.bounds && bounds.isLoading);

  return {
    runs,
    /** Prévisionnel entre deux jours inclus (dans la plage chargée). */
    between: (a: IsoDay, b: IsoDay): PlannedKmSummary => plannedKmBetween(runs, a, b),
    isLoading,
  };
}

import { useQuery } from "@tanstack/react-query";
import { getHealthDays, healthKeys } from "@/api/health";
import { addDays, type IsoDay } from "@shared/domain/dates";

/** Résumés montre des `back` jours (118 par défaut) jusqu'à `day` : jusqu'à 90 jours affichés (3 mois, vue coach) + 28 de zone habituelle ; plus pour un long cycle. */
export function useHealthWindow(athleteId: string | null | undefined, day: IsoDay, back = 118) {
  const from = addDays(day, -back);
  return useQuery({
    queryKey: healthKeys.days(athleteId ?? "", from, day),
    queryFn: () => getHealthDays(athleteId!, from, day),
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
  });
}

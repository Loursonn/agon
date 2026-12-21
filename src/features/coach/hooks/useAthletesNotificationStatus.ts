import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { getAthletesNotificationStatus, notificationKeys } from "@/api/notifications";

/**
 * Vue coach : nombre d'appareils où chaque athlète a activé les notifications.
 * `undefined` tant que ce n'est pas chargé (ne rien afficher plutôt qu'un faux « pas activées »).
 */
export function useAthletesNotificationStatus(athleteIds: string[]) {
  const { user } = useAuth();
  const coachId = user?.id ?? "";
  return useQuery({
    queryKey: notificationKeys.coachStatus(coachId, athleteIds),
    queryFn: () => getAthletesNotificationStatus(athleteIds),
    enabled: !!coachId && athleteIds.length > 0,
    staleTime: 5 * 60_000,
  });
}

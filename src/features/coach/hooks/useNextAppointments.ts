import { useCallback, useMemo } from "react";
import type { Appointment } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useCoachUpcoming } from "@/features/shared/hooks/useAppointments";
import { nextByAthlete } from "@/lib/appointments";

/**
 * Accueil coach : prochain rendez-vous d'un athlète. `null` = aucun ;
 * `undefined` = pas encore lu, ou le coach lui-même : rien à afficher.
 */
export function useNextAppointments(): (athleteId: string) => Appointment | null | undefined {
  const { user } = useAuth();
  const { data } = useCoachUpcoming(user?.id);
  const byAthlete = useMemo(() => (data ? nextByAthlete(data) : null), [data]);
  return useCallback(
    (id) => (!byAthlete || id === user?.id ? undefined : byAthlete.get(id) ?? null),
    [byAthlete, user?.id],
  );
}

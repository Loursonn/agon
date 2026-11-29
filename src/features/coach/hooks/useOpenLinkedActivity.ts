import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { coachSeancePath, linkedActivityId, seanceNavState, type LinkCard, type PlannedRef } from "@/lib/linkedActivity";

/**
 * Aiguillage du clic sur une séance prévue (toutes les vues coach) : si elle
 * est liée à une activité de montre, ouvre l'activité et renvoie `true` ;
 * sinon renvoie `false` et la vue garde son comportement habituel.
 * Le bouton retour de l'activité ramène à la page d'origine (`backLabel`).
 */
export function useOpenLinkedActivity(athleteId: string | null | undefined, backLabel: string) {
  const navigate = useNavigate();
  const location = useLocation();
  const back = location.pathname + location.search;
  return useCallback(
    (planned: PlannedRef, from: { cards?: readonly LinkCard[] | null; watchRun?: { activityId: string } | null }): boolean => {
      if (!athleteId) return false;
      const activityId = linkedActivityId(planned, from);
      if (!activityId) return false;
      navigate(coachSeancePath(athleteId, activityId), { state: seanceNavState({ to: back, label: backLabel }, planned.id) });
      return true;
    },
    [athleteId, navigate, back, backLabel],
  );
}

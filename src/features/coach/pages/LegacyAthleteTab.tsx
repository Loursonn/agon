import { Navigate, useLocation, useParams } from "react-router-dom";
import { legacyAthleteTabTarget, type LegacyAthleteSegment } from "@/lib/coachAthleteTabs";

/**
 * Ancienne adresse de la fiche athlète (`retours`, `review`, `tests`…) :
 * redirige vers l'onglet Suivi ou Profil et la bonne sous-vue, en gardant
 * les autres paramètres (`week`, `detail`).
 */
export default function LegacyAthleteTab({ segment }: { segment: LegacyAthleteSegment }) {
  const { athleteId } = useParams<{ athleteId: string }>();
  const { search } = useLocation();
  return <Navigate to={`/coach/athletes/${athleteId}/${legacyAthleteTabTarget(segment, search)}`} replace />;
}

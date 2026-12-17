import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { C } from "@/lib/theme";
import { isIsoDay, localIsoDay } from "@shared/domain/dates";
import { useWeeklyCoachRetour } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { ReviewReadOnly, ReviewWeekPicker } from "@/features/shared/components/weekly-review/ReviewHistory";
import { REVIEW_CARD } from "@/features/shared/components/weekly-review/reviewStyle";
import { lastReviewWeek } from "@/lib/weekly-review";

/**
 * Suivi › Bilan de la semaine (vue coach, P23) : le bilan envoyé par
 * l'athlète, en lecture. La réponse du coach (retour hebdo,
 * `weekly_retours.comment`, lu par l'athlète sur son accueil) s'écrit à un
 * seul endroit : Suivi › Retours, sous la semaine. Ici, on la montre et on y mène.
 */
export default function CoachAthleteReviewPage() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const asked = params.get("week");
  const week = asked && isIsoDay(asked) ? asked : lastReviewWeek(localIsoDay());
  const { data: retour } = useWeeklyCoachRetour(athleteId, week);

  if (!athleteId) return null;
  const goRetours = () => navigate(`/coach/athletes/${athleteId}/planning?week=${week}`);

  return (
    <>
    {/* Titre de page, comme Performance et Santé (17/12) */}
    <h1 className="agon-display m-0 text-[30px] font-medium tracking-[0.06em] text-agon-tx leading-[1.1] px-4 pt-5 md:px-7">Bilan de la semaine</h1>
    <div className="grid items-start gap-6 px-4 pb-10 pt-4 md:px-7 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <ReviewWeekPicker athleteId={athleteId} week={week} onPick={(w) => setParams({ view: "bilan", week: w }, { replace: true })} />
        <ReviewReadOnly athleteId={athleteId} week={week} />
      </div>
      <div className="lg:sticky lg:top-4" style={{ ...REVIEW_CARD, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600 }}>Ton retour de la semaine</div>
        {retour?.comment ? (
          <div style={{ fontSize: 13.5, lineHeight: 1.55, color: C.tx, whiteSpace: "pre-wrap" }}>{retour.comment}</div>
        ) : (
          <div style={{ fontSize: 12.5, color: C.tx3 }}>Pas encore de retour pour cette semaine.</div>
        )}
        <div style={{ fontSize: 12, color: C.tx3 }}>Il s'écrit dans Retours, sous la semaine. L'athlète le lit sur son accueil.</div>
        <button type="button" onClick={goRetours}
          style={{ height: 40, borderRadius: 10, border: "none", background: C.ac, color: C.bg, fontWeight: 600, cursor: "pointer" }}>
          {retour?.comment ? "Modifier dans Retours" : "Répondre dans Retours"}
        </button>
      </div>
    </div>
    </>
  );
}

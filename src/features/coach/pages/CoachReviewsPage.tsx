import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { C } from "@/lib/theme";
import { DISPLAY, KICK } from "@/features/shared/components/ordi/OrdiUi";
import { addDays, localIsoDay, fmtDay as fmtDayFr } from "@shared/domain/dates";
import { useAuth } from "@/hooks/useAuth";
import { useCoachWeekReviews } from "@/features/shared/hooks/useWeeklyReview";
import { isOptedIn } from "@/features/shared/hooks/useHomeSections";
import { LIGHT_COLOR, LIGHT_LABEL } from "@/features/shared/components/weekly-review/reviewStyle";
import { REVIEW_STATE_LABEL, lastReviewWeek, reviewState, type ReviewState } from "@/lib/weekly-review";

const fmtDay = (d: string) => fmtDayFr(d);

const STATE_COLOR: Record<ReviewState, string> = {
  received: LIGHT_COLOR.green, draft: LIGHT_COLOR.orange, waiting: LIGHT_COLOR.orange, missed: LIGHT_COLOR.red, upcoming: "",
};
const STATE_ORDER: Record<ReviewState, number> = { received: 0, waiting: 1, draft: 1, missed: 2, upcoming: 3 };

/**
 * « Reviews de la semaine » (P23) : une ligne par athlète du coach (référent ou
 * co-coach), reçue / en attente / non faite, pour tout lire le lundi.
 */
export default function CoachReviewsPage() {
  const navigate = useNavigate();
  const { athletes: allAthletes } = useAuth();
  // Weekly review activée athlète par athlète (désactivée par défaut, décision du 2026-11-15).
  const athletes = useMemo(() => allAthletes.filter((a) => isOptedIn(a.home_hidden_sections, "weekly_review")), [allAthletes]);
  const today = localIsoDay();
  const [week, setWeek] = useState(() => lastReviewWeek(today));
  const ids = useMemo(() => athletes.map((a) => a.id), [athletes]);
  const { data: reviews = [], isLoading, error } = useCoachWeekReviews(ids, week);

  const rows = useMemo(() => {
    const byAthlete = new Map(reviews.map((r) => [r.athleteId, r]));
    return athletes
      .map((a) => {
        const r = byAthlete.get(a.id) ?? null;
        return { athlete: a, review: r, state: reviewState(week, today, r) };
      })
      .sort((x, y) => STATE_ORDER[x.state] - STATE_ORDER[y.state] || (x.athlete.full_name ?? "").localeCompare(y.athlete.full_name ?? ""));
  }, [athletes, reviews, week, today]);
  const received = rows.filter((r) => r.state === "received").length;

  const nav = (d: number) => setWeek((w) => addDays(w, 7 * d));
  const btn = { width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.brd}`, background: C.s1, color: C.tx2, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" } as const;
  const th = { textAlign: "left" as const, padding: "8px 10px", fontSize: 11.5, color: C.tx3, fontWeight: 500, whiteSpace: "nowrap" as const };
  const td = { padding: "10px", fontSize: 13.5, borderTop: `1px solid ${C.brd}`, whiteSpace: "nowrap" as const };

  return (
    <div style={{ padding: "36px 40px 48px" }}>
      {/* Même en-tête que Paramètres, Communauté et Banque : petit mot en jaune, titre en grand. */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
        <span style={{ ...KICK, color: C.ac }}>Bilans</span>
        <h1 style={{ ...DISPLAY, fontSize: 32, fontWeight: 300, lineHeight: 1.1, letterSpacing: "0.06em", textTransform: "uppercase", color: C.tx, margin: 0 }}>Bilans de la semaine</h1>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button type="button" style={btn} onClick={() => nav(-1)} aria-label="Semaine précédente"><ChevronLeft size={16} /></button>
        <div style={{ fontSize: 14, minWidth: 200, textAlign: "center" }}>Semaine du {fmtDay(week)} au {fmtDay(addDays(week, 6))}</div>
        <button type="button" style={btn} onClick={() => nav(1)} disabled={week >= lastReviewWeek(today)} aria-label="Semaine suivante"><ChevronRight size={16} /></button>
        <span style={{ fontSize: 13, color: C.tx2, marginLeft: 8 }}>{received} / {rows.length} reçue{received > 1 ? "s" : ""}</span>
      </div>

      {error ? (
        <div style={{ marginTop: 20, color: C.r, fontSize: 13 }}>Bilans indisponibles : {(error as Error).message}</div>
      ) : isLoading ? (
        <div style={{ marginTop: 20, color: C.tx3, fontSize: 13 }}>Chargement…</div>
      ) : rows.length === 0 ? (
        <div style={{ marginTop: 20, color: C.tx3, fontSize: 13 }}>
          {allAthletes.length === 0
            ? "Aucun athlète."
            : "Aucun athlète n'a le bilan de la semaine activé. Active-le dans sa fiche : Profil › Identité › Accueil de l'athlète."}
        </div>
      ) : (
        <div style={{ marginTop: 18, borderRadius: 12, border: `1px solid ${C.brd}`, background: C.s1, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Athlète</th><th style={th}>Bilan</th><th style={th}>Feu</th><th style={th}>Note</th>
                <th style={th}>Séances</th><th style={th}>Douleur</th><th style={th}>Mot au coach</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ athlete, review, state }) => (
                <tr key={athlete.id} onClick={() => navigate(`/coach/athletes/${athlete.id}/suivi?view=bilan&week=${week}`)} style={{ cursor: "pointer" }}>
                  <td style={td}>{athlete.full_name ?? "—"}</td>
                  <td style={td}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      {STATE_COLOR[state] && <span style={{ width: 8, height: 8, borderRadius: "50%", background: STATE_COLOR[state] }} />}
                      {REVIEW_STATE_LABEL[state === "draft" ? "waiting" : state]}
                    </span>
                  </td>
                  <td style={td}>
                    {review?.light
                      ? <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: LIGHT_COLOR[review.light] }} />{LIGHT_LABEL[review.light]}</span>
                      : "—"}
                  </td>
                  <td style={td}>{review?.answers.feel?.note != null ? `${review.answers.feel.note}/5` : "—"}</td>
                  <td style={td}>{review?.auto ? `${review.auto.sessions.done} / ${review.auto.sessions.planned}` : "—"}</td>
                  <td style={td}>{review?.answers.pain?.level != null ? `${review.answers.pain.zone ?? ""} ${review.answers.pain.level}/10`.trim() : "—"}</td>
                  <td style={{ ...td, whiteSpace: "normal", maxWidth: 280, color: C.tx2 }}>{review?.answers.coachNote ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

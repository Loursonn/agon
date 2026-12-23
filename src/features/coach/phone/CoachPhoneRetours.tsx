import { countAddedExercises } from "@/lib/athleteChanges";
import { sessionDisplayStatus, SESSION_STATUS_LABEL, isDoneStatus, isOutStatus, isUnansweredStatus } from "@/lib/sessionStatus";
import { useAttendance } from "@/features/shared/hooks/useAttendance";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { C, alpha } from "@/lib/theme";
import { ROUGE, TYPE_COLOR } from "@/lib/peps";
import { useAuth } from "@/hooks/useAuth";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useWeeklyRetours } from "@/features/shared/hooks/useWeeklyRetours";
import { useAthleteModifications } from "@/features/shared/hooks/useAthleteModifications";
import { useWeeklyCoachRetour, useUpsertWeeklyRetour, RETOUR_REACTIONS } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { useMedicalEntries } from "@/features/shared/hooks/useMedicalEntries";
import { useRunningVolume } from "@/features/shared/hooks/useRunningVolume";
import { activeInjuries, fmtInjuryDate, injurySummary } from "@/lib/injuryDetails";
import { stageOf } from "@/lib/injuryStage";
import { RECOVERY_STAGE_SHORT } from "@/features/shared/types/medical";
import { InjuryStageTrack } from "@/features/shared/components/medical/InjuryStageTrack";
import { mondayOf } from "@/lib/trainingLoadWeek";
import { addDays, isIsoDay, localIsoDay } from "@shared/domain/dates";
import { useWeeklyReview } from "@/features/shared/hooks/useWeeklyReview";
import { plannedKmText } from "@shared/domain/plannedRunKm";
import { usePlannedRunKm } from "@/features/shared/hooks/usePlannedRunKm";
import { UnfinishedWeekBanner } from "@/features/coach/components/retours/UnfinishedWeekBanner";
import { reviewedWeek, isWeekReviewable, weekOffsetFromToday } from "@/lib/weekValidation";
import { WeekValidationCard } from "@/features/coach/components/retours/WeekValidationCard";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { planLinkIndex, retoursWatchRun } from "@/lib/manualPlanLink";
import type { LinkablePlanned } from "@/features/coach/components/retours/LinkActivityDialog";
import { PhoneLinkActivitySheet, PhoneLinkButton } from "./PhoneLinkActivity";
import { CARD, Chevron, KICKER, MONO, PhoneButton, PhonePage, Section, Tag, fmtDec, rowLine } from "./phoneUi";

const DOW = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Retours d'un athlète sur téléphone (planche CoachPhoneRetours) : une
 * semaine, wellness jour par jour avec séance faite ou non, 3 chiffres,
 * modifications de l'athlète, retour du coach (modifiable), blessures.
 */
export default function CoachPhoneRetours() {
  const { athleteId = "" } = useParams<{ athleteId: string }>();
  const { user } = useAuth();
  const { freeSessions, athleteProfile } = useAthleteContext();
  const first = (athleteProfile?.first_name || athleteProfile?.full_name?.split(" ")[0] || "l’athlète").trim();
  const today = localIsoDay();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  // `?week=AAAA-MM-JJ` (lien depuis le Bilan de la semaine) : ouvre cette semaine-là.
  const [offset, setOffset] = useState(() => {
    const w = search.get("week");
    // Sans lien : la semaine passée (le bilan se fait dès le dimanche, jamais sur une semaine pas finie).
    return weekOffsetFromToday(w && isIsoDay(w) ? w : reviewedWeek(today), today);
  });
  const monday = addDays(mondayOf(today), offset * 7);
  const sunday = addDays(monday, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);

  const weekQ = useWeeklyRetours(athleteId, new Date(monday + "T12:00:00"));
  const week = weekQ.data?.current_week ?? null;
  const { data: mods = [] } = useAthleteModifications(athleteId);
  const { data: retour } = useWeeklyCoachRetour(athleteId, monday);
  const { data: weekReview } = useWeeklyReview(athleteId, monday);
  const upsert = useUpsertWeeklyRetour();
  const { data: medical = [] } = useMedicalEntries(athleteId);
  const injuries = medical.filter((e) => e.kind === "blessure");
  const active = activeInjuries(injuries);
  const { summaryBetween, matchByPlanned } = useRunningVolume(athleteId, freeSessions, monday);
  const { km } = summaryBetween(monday, sunday);
  const planned = usePlannedRunKm(athleteId, monday, sunday);
  const plannedText = plannedKmText(planned.between(monday, sunday));
  // Liens séance ↔ activité de montre (même règle que les Retours sur ordinateur) :
  // le lien en base d'abord, sinon le rapprochement course du navigateur.
  const { data: planVsDone } = usePlannedVsDone(athleteId, monday, sunday);
  const planIndex = planVsDone ? planLinkIndex(planVsDone) : null;
  const [linking, setLinking] = useState<LinkablePlanned | null>(null);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => { setEditing(false); setDraft(retour?.comment ?? ""); }, [retour?.comment, monday]);

  // ── Chiffres ───────────────────────────────────────────────────────────────
  const sessions = [
    ...(week?.workouts ?? []).map((w) => ({
      kind: "workout" as const, id: w.id, label: w.session_name, date: w.scheduled_date,
      st: sessionDisplayStatus({ ...w, kind: "workout", date: w.scheduled_date }, today),
      linked: planIndex?.linked.has(`workout:${w.id}`) ?? false, status: w.status, rpe: w.rpe_score, color: TYPE_COLOR.muscu,
    })),
    ...(week?.energy_sessions ?? []).map((e) => ({
      kind: "energy" as const, id: e.id, label: e.session_label, date: e.date,
      st: sessionDisplayStatus({ ...e, kind: "energy", energy_sessions: { intervals: e.intervals }, watch_run: retoursWatchRun("energy", e.id, matchByPlanned.get(e.id), planIndex) }, today),
      linked: planIndex?.linked.has(`energy:${e.id}`) ?? false, status: e.status, rpe: e.rpe_score, color: TYPE_COLOR.energie,
    })),
  ].filter((s) => !isOutStatus(s.st));
  // Séances manquées ou à confirmer (Lier), ou rattachées en base à une activité (Délier).
  const linkable = sessions.filter((s) => isUnansweredStatus(s.st) || s.linked).sort((a, b) => a.date.localeCompare(b.date));
  // Faites ÷ dues, les mêmes nombres que sur ordinateur.
  const { attendance: att } = useAttendance(athleteId, monday, sunday);
  const rpes = sessions.map((s) => s.rpe).filter((r): r is number => r != null);
  const rpeAvg = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : null;
  const weekMods = mods.filter((m) => m.scheduledDate >= monday && m.scheduledDate <= sunday);

  const reaction = retour?.athlete_reaction ? RETOUR_REACTIONS.find((r) => r.key === retour.athlete_reaction) : null;

  function save() {
    if (!user) return;
    upsert.mutate(
      { athleteId, coachId: user.id, weekStart: monday, comment: draft.trim() },
      { onSuccess: () => { toast.success("Retour enregistré"); setEditing(false); }, onError: () => toast.error("Erreur d’enregistrement") },
    );
  }

  const navBtn: React.CSSProperties = { background: "none", border: "none", padding: 8, cursor: "pointer", display: "flex" };
  const weekNum = week?.week_number;

  return (
    <PhonePage gap={12} style={{ paddingTop: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 34 }}>
        <button type="button" aria-label="Semaine précédente" style={navBtn} onClick={() => setOffset((o) => o - 1)}><Chevron dir="left" color={C.tx2} size={20} /></button>
        <button type="button" onClick={() => setOffset(0)} style={{ textAlign: "center", background: "none", border: "none", color: C.tx, fontFamily: "inherit", cursor: "pointer" }}>
          <div style={{ fontSize: 14, fontWeight: 500 }}>{weekNum ? `Semaine ${weekNum}` : offset === 0 ? "Cette semaine" : "Semaine"}</div>
          <div style={{ ...MONO, fontSize: 11, color: C.tx3 }}>{Number(monday.slice(8))} → {new Date(sunday + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</div>
        </button>
        <button type="button" aria-label="Semaine suivante" disabled={offset >= 0} style={{ ...navBtn, opacity: offset >= 0 ? 0.3 : 1 }} onClick={() => setOffset((o) => Math.min(0, o + 1))}><Chevron color={C.tx2} size={20} /></button>
      </div>

      {weekQ.isError && !week ? (
        <div style={{ ...CARD, padding: 14, fontSize: 13, color: C.tx2 }}>
          Les retours de cette semaine n’ont pas pu être chargés. <button type="button" onClick={() => void weekQ.refetch()} style={{ background: "none", border: "none", color: C.ac, fontFamily: "inherit", cursor: "pointer", padding: 0 }}>Réessayer</button>
        </div>
      ) : (
        <>
          <div style={{ ...CARD, padding: "12px 10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <span style={{ ...KICKER, color: C.tx2 }}>Wellness · séance</span>
              <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}>moy. {week?.avg_wellness != null ? Math.round(week.avg_wellness) : "—"}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
              {days.map((d, i) => {
                const w = week?.daily_wellness[d]?.score ?? null;
                const daySessions = sessions.filter((s) => s.date === d);
                const dayDone = daySessions.some((s) => isDoneStatus(s.st));
                const mark = daySessions.length === 0 ? "" : dayDone ? "✓" : daySessions.some((s) => s.st === "missed") ? "✕" : daySessions.some((s) => s.st === "to_confirm") ? "?" : "";
                // Note neutre : seul le feu du matin porte une couleur.
                const col = w != null ? C.tx : C.tx3;
                return (
                  <div key={d} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "8px 0", borderRadius: 10, background: d === today ? C.s2 : "transparent" }}>
                    <span style={{ fontSize: 11, color: C.tx3 }}>{DOW[i]} <span style={{ ...MONO, color: C.tx2 }}>{Number(d.slice(8))}</span></span>
                    <span style={{ ...MONO, fontSize: 15, color: col }}>{w != null ? Math.round(w) : "—"}</span>
                    <span aria-hidden style={{ width: 26, height: 6, borderRadius: 3, background: daySessions[0]?.color ?? C.s2 }} />
                    <span aria-label={mark === "✓" ? SESSION_STATUS_LABEL.done : mark === "✕" ? SESSION_STATUS_LABEL.missed : mark === "?" ? SESSION_STATUS_LABEL.to_confirm : daySessions.length ? SESSION_STATUS_LABEL.todo : undefined} style={{
                      width: 16, height: 16, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, boxSizing: "border-box",
                      background: mark === "✓" ? C.g : mark === "✕" ? C.o : "transparent", color: C.bg,
                      border: mark ? "none" : `1px solid ${C.brdL}`,
                    }}>{mark}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
            {[
              { l: "Séances", v: att && att.due > 0 ? `${att.done}/${att.due}` : "—", c: !att || att.due === 0 ? undefined : att.done / att.due >= 0.75 ? C.g : C.o },
              { l: "RPE moyen", v: fmtDec(rpeAvg, 1) },
              { l: "Course", v: km > 0 ? `${fmtDec(km, 1)}` : "—", u: km > 0 && !plannedText ? "km" : undefined, p: plannedText },
            ].map((t) => (
              <div key={t.l} style={{ padding: "10px 12px", borderRadius: 12, background: C.s1, border: `1px solid ${C.brd}`, minWidth: 0 }}>
                <div style={{ fontSize: 11, color: C.tx3, whiteSpace: "nowrap" }}>{t.l}</div>
                <div style={{ whiteSpace: "nowrap" }}><span style={{ ...MONO, fontSize: 20, color: "c" in t && t.c ? t.c : C.tx }}>{t.v}</span>{t.u && <span style={{ ...MONO, fontSize: 10.5, color: C.tx3 }}> {t.u}</span>}</div>
                {"p" in t && t.p && (
                  <div data-testid="phone-run-planned" style={{ ...MONO, fontSize: 10.5, color: C.tx3, lineHeight: 1.3 }}>
                    / {t.p.total}
                    {t.p.note && <div style={{ fontFamily: "var(--agon-font-ui)", fontSize: 10, color: C.tx3, marginTop: 2 }}>{t.p.note}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>

          {linkable.length > 0 && (
            <Section n={1} title="Activités de montre" count={linkable.length}>
              <div style={{ ...CARD, padding: "2px 14px" }}>
                {linkable.map((s, i) => (
                  <div key={`${s.kind}-${s.id}`} data-testid="phone-link-row" style={{ padding: "10px 0", boxShadow: rowLine(i), display: "flex", alignItems: "center", gap: 10 }}>
                    <span aria-hidden style={{ width: 4, alignSelf: "stretch", flex: "none", borderRadius: 2, background: s.color }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.label}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
                        <span style={{ fontSize: 12, color: C.tx3 }}>{new Date(s.date + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" })}</span>
                        <SessionStatusBadge status={s.st} size="sm" />
                      </div>
                    </div>
                    <PhoneLinkButton linked={s.linked} onClick={() => setLinking({ kind: s.kind, id: s.id, date: s.date, label: s.label })} />
                  </div>
                ))}
              </div>
              <div style={{ fontSize: 11.5, color: C.tx3 }}>Séance manquée mais faite avec la montre : lie l’activité, la séance passe « Faite ».</div>
            </Section>
          )}

          <Section n={linkable.length > 0 ? 2 : 1} title="Modifications de l’athlète" count={weekMods.length || undefined}>
            {weekMods.length === 0 ? (
              <div style={{ ...CARD, padding: "12px 14px", fontSize: 13, color: C.tx3 }}>Aucune modification cette semaine.</div>
            ) : (
              weekMods.map((m) => {
                const moved = m.rescheduledByAthlete && m.originalScheduledDate && m.originalScheduledDate !== m.scheduledDate;
                const bonus = m.athleteModifications?.bonusSets?.reduce((n, b) => n + b.sets.length, 0) ?? 0;
                const added = countAddedExercises(m.athleteModifications);
                const parts = [
                  moved ? `Décalée du ${new Date(m.originalScheduledDate + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : null,
                  m.rescheduleReason ? `« ${m.rescheduleReason} »` : null,
                  bonus ? `+${bonus} série${bonus > 1 ? "s" : ""} bonus` : null,
                  added ? `+${added} exercice${added > 1 ? "s" : ""} ajouté${added > 1 ? "s" : ""}` : null,
                ].filter(Boolean);
                const st = sessionDisplayStatus({ status: m.status, date: m.scheduledDate, cancel_kind: m.cancelled ? "athlete" : undefined }, today);
                return (
                  <div key={m.id} style={{ ...CARD, padding: "12px 14px", display: "flex", gap: 10 }}>
                    <span aria-hidden style={{ width: 4, flex: "none", borderRadius: 2, background: TYPE_COLOR.muscu }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.sessionName}</span>
                        <SessionStatusBadge status={st} reason={m.cancelReason} />
                      </div>
                      {parts.length > 0 && <div style={{ fontSize: 12, color: C.tx2, marginTop: 3 }}>{parts.join(" · ")}</div>}
                    </div>
                  </div>
                );
              })
            )}
          </Section>

          <Section n={linkable.length > 0 ? 3 : 2} title="Ton retour de la semaine">
            <div style={{ ...CARD, padding: 14, display: "flex", flexDirection: "column", gap: 10, borderColor: retour?.comment || editing ? alpha(C.ac, 0.33) : C.brd }}>
              {editing ? (
                <>
                  <textarea
                    aria-label="Ton retour de la semaine"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={5}
                    placeholder={`Un mot pour ${first} sur sa semaine…`}
                    style={{ width: "100%", boxSizing: "border-box", resize: "vertical", padding: 10, borderRadius: 10, border: `1px solid ${C.brdL}`, background: C.s2, color: C.tx, fontSize: 14, fontFamily: "inherit" }}
                  />
                  <div style={{ fontSize: 11.5, color: C.tx3 }}>{first} le voit dans son accueil. Modifier le retour efface sa réaction.</div>
                </>
              ) : retour?.comment ? (
                <>
                  <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>{retour.comment}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: C.tx3, whiteSpace: "nowrap", overflow: "hidden" }}>
                    {reaction ? <Tag color={C.g} filled>Vu</Tag> : <Tag>Pas encore vu</Tag>}
                    {reaction && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>par {first} · réaction « {reaction.label} »{retour.reacted_at ? ` · ${new Date(retour.reacted_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}` : ""}</span>}
                  </div>
                </>
              ) : (
                <div style={{ fontSize: 13, color: C.tx3 }}>Pas encore de retour pour cette semaine.</div>
              )}
            </div>
            {editing ? (
              <div style={{ display: "flex", gap: 8 }}>
                <PhoneButton style={{ flex: 1, height: 50, borderRadius: 14 }} onClick={() => { setEditing(false); setDraft(retour?.comment ?? ""); }}>Annuler</PhoneButton>
                <PhoneButton primary style={{ flex: 1, height: 50, borderRadius: 14, fontSize: 14 }} disabled={upsert.isPending || !draft.trim()} onClick={save}>Enregistrer</PhoneButton>
              </div>
            ) : (
              <PhoneButton primary onClick={() => setEditing(true)} style={{ width: "100%", height: 50, borderRadius: 14, fontSize: 14 }}>
                {retour?.comment ? "Modifier le retour" : "Écrire un retour"}
              </PhoneButton>
            )}
            {weekReview?.status === "submitted" && (
              <PhoneButton onClick={() => navigate(`/coach/athletes/${athleteId}/suivi?view=bilan&week=${monday}`)} style={{ width: "100%", height: 44, borderRadius: 14 }}>
                Lire son bilan de la semaine
              </PhoneButton>
            )}
          </Section>

          <Section n={linkable.length > 0 ? 4 : 3} title="Blessures" count={active.length || undefined}>
            {injuries.length === 0 ? (
              <div style={{ ...CARD, padding: "12px 14px", display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: C.tx2 }}>
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: C.g }} />Aucune blessure
              </div>
            ) : (
              <div style={{ ...CARD, padding: "2px 14px" }}>
                {injuries.slice(0, 6).map((inj, i) => {
                  const ongoing = inj.status === "en_cours";
                  return (
                    <div key={inj.id} style={{ padding: "11px 0", boxShadow: rowLine(i), display: "flex", flexDirection: "column", gap: 8 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 500 }}>{inj.title || inj.zone || "Blessure"}</div>
                          <div style={{ fontSize: 12, color: C.tx2 }}>{[injurySummary(inj), fmtInjuryDate(inj.date)].filter(Boolean).join(" · ")}</div>
                        </div>
                        <Tag color={ongoing ? ROUGE : C.g} filled={ongoing}>{RECOVERY_STAGE_SHORT[stageOf(inj)]}</Tag>
                      </div>
                      {ongoing && <InjuryStageTrack entry={inj} athleteId={athleteId} canEdit compact />}
                    </div>
                  );
                })}
              </div>
            )}
          </Section>
          {/* Bilan de la semaine validé (côté coach) : tout en bas */}
          {!isWeekReviewable(monday, today) && (
            <UnfinishedWeekBanner weekStart={monday} onGoToPastWeek={() => setOffset(weekOffsetFromToday(reviewedWeek(today), today))} />
          )}
          <WeekValidationCard athleteId={athleteId} weekStart={monday} onGoToPastWeek={() => setOffset(weekOffsetFromToday(reviewedWeek(today), today))} retour={retour} draft={editing ? draft : ""} athleteFirstName={first} />
          {linking && <PhoneLinkActivitySheet athleteId={athleteId} planned={linking} onClose={() => setLinking(null)} />}
          <div style={{ fontSize: 11.5, color: C.tx3, textAlign: "center" }}>Détail des séances, vue mois et nutrition : sur ordinateur.</div>
        </>
      )}
    </PhonePage>
  );
}

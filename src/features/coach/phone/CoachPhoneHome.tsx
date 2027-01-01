import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { usePerformanceReviews, useReviewMeasurement } from "@/features/shared/hooks/useReferences";
import type { PerformanceReview } from "@/api/references";
import type { WorkoutLog } from "@/api/workouts";
import { isDoneStatus, SESSION_STATUS_LABEL, sessionDisplayStatus } from "@/lib/sessionStatus";
import { useNavigate } from "react-router-dom";
import { C, alpha } from "@/lib/theme";
import { TYPE_COLOR, ROUGE } from "@/lib/peps";
import { useAuth } from "@/hooks/useAuth";
import { CalendarLateNotice } from "@/features/coach/components/appointments/CalendarLateNotice";
import { NextAppointmentLine } from "@/features/coach/components/appointments/NextAppointment";
import { useNextAppointments } from "@/features/coach/hooks/useNextAppointments";
import { useCoachDashboard } from "@/features/shared/hooks/useCoachDashboard";
import { useWellnessAlerts } from "@/features/shared/hooks/useWellnessAlerts";
import { useUnfinishedWorkouts } from "@/features/shared/hooks/useUnfinishedWorkouts";
import { useUpcomingCompetitions } from "@/features/shared/hooks/useUpcomingCompetitions";
import { LIGHT_LABEL } from "@/features/shared/components/WellnessLightBadge";
import { localIsoDay, addDays } from "@shared/domain/dates";
import { Avatar, CARD, DISPLAY, KICKER, MONO, PhonePage, Section, Tag, dash, rowLine, shortDate } from "./phoneUi";
import { useCoachDayWorkouts, yesterdayIso } from "./useCoachPhoneDay";
import { WeekStepper } from "@/features/coach/components/retours/WeekStepper";
import { useWeekValidations } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { TODAY_GROUP_LABEL, groupTodayAthletes } from "@/lib/todayGroups";
import { reviewedWeek, weekValidationRows } from "@/lib/weekValidation";

const ICON_BTN = { background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex" } as const;

interface Todo { key: string; athleteId: string; name: string; tag: string; color: string; text: string; action: string; to: string }

function Counter({ value, label, color }: { value: number | null; label: string; color: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, padding: "10px 12px", borderRadius: 12, background: C.s1, border: `1px solid ${C.brd}` }}>
      <div style={{ ...MONO, fontSize: 24, lineHeight: 1.1, color: value ? color : C.tx3 }}>{value == null ? "—" : value}</div>
      <div style={{ fontSize: 11.5, color: C.tx2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
    </div>
  );
}

function TodoCard({ t, onOpen }: { t: Todo; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} style={{
      position: "relative", display: "flex", gap: 12, alignItems: "center", padding: "12px 14px 12px 16px", borderRadius: 14,
      background: alpha(t.color, 0.1),
      border: `1px solid ${alpha(t.color, 0.27)}`, overflow: "hidden", textAlign: "left", color: C.tx, fontFamily: "inherit", cursor: "pointer", width: "100%",
    }}>
      <span aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: t.color }} />
      <Avatar name={t.name} size={34} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span>
          <Tag color={t.color} filled>{t.tag}</Tag>
        </div>
        <div style={{ fontSize: 12, color: C.tx2, marginTop: 3 }}>{t.text}</div>
        <div style={{ fontSize: 12, color: C.ac, marginTop: 6 }}>{t.action} ›</div>
      </div>
    </button>
  );
}

/** Valeur envoyée par l'athlète (VMA, FC max…) : le coach la valide ou la refuse. */
function ReviewCard({ r, busy, onOpen, onDecide }: { r: PerformanceReview; busy: boolean; onOpen: () => void; onDecide: (approve: boolean) => void }) {
  const color = C.ame;
  const btn = { flex: 1, height: 34, borderRadius: 10, fontSize: 13, fontFamily: "inherit", cursor: busy ? "default" : "pointer", opacity: busy ? 0.5 : 1 } as const;
  return (
    <div style={{
      position: "relative", padding: "12px 14px 12px 16px", borderRadius: 14,
      background: alpha(color, 0.1), border: `1px solid ${alpha(color, 0.3)}`, overflow: "hidden", color: C.tx,
    }}>
      <span aria-hidden style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 3, background: color }} />
      <button type="button" onClick={onOpen} style={{
        display: "flex", gap: 12, alignItems: "center", width: "100%", padding: 0, border: 0, background: "transparent",
        textAlign: "left", color: C.tx, fontFamily: "inherit", cursor: "pointer",
      }}>
        <Avatar name={r.athleteName ?? "Athlète"} size={34} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.athleteName ?? "Athlète"}</span>
            <Tag color={color} filled>À valider</Tag>
          </div>
          <div style={{ fontSize: 12, color: C.tx2, marginTop: 3 }}>
            {r.metricName ?? "Mesure"} : <span style={{ ...MONO, color: C.ac }}>{r.value} {r.unit}</span>
            {r.date ? ` · ${shortDate(r.date).toLowerCase()}` : ""}
          </div>
        </div>
      </button>
      <div style={{ display: "flex", gap: 8, marginTop: 10, paddingLeft: 46 }}>
        <button type="button" disabled={busy} onClick={() => onDecide(false)} style={{ ...btn, border: `1px solid ${C.brd}`, background: "transparent", color: C.tx2 }}>Refuser</button>
        <button type="button" disabled={busy} onClick={() => onDecide(true)} style={{ ...btn, border: 0, background: C.g, color: C.ink, fontWeight: 600 }}>✓ Valider</button>
      </div>
    </div>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <div style={{ ...CARD, padding: "4px 14px" }}>{children}</div>;
}


/**
 * Accueil coach sur téléphone (planche CoachPhoneAccueil) : à traiter, hier
 * (fait / pas fait avec les retours), aujourd'hui, compétitions.
 */
/** Séance faite (validée ou RPE noté), règle commune. */
const isDoneLog = (l: WorkoutLog) => isDoneStatus(sessionDisplayStatus({ ...l, kind: "workout", date: l.scheduled_date }));

export default function CoachPhoneHome() {
  const navigate = useNavigate();
  const { profile, athletes, user } = useAuth();
  const nextOf = useNextAppointments();
  const today = localIsoDay();
  const yesterday = yesterdayIso();
  const { todayAthletes, missedSessions, upcomingTests, isLoadingToday } = useCoachDashboard();
  const { alerts, injuries } = useWellnessAlerts();
  const ids = useMemo(() => athletes.map((a) => a.id), [athletes]);
  const { data: unfinished = [] } = useUnfinishedWorkouts(ids);
  const { competitions } = useUpcomingCompetitions(45);
  const yQ = useCoachDayWorkouts(yesterday);

  const nameOf = useMemo(() => new Map(athletes.map((a) => [a.id, a.full_name])), [athletes]);
  const [lastWeek, setLastWeek] = useState(() => reviewedWeek(today));
  const { data: validations = [] } = useWeekValidations(ids, lastWeek);
  const weekRows = useMemo(
    () => weekValidationRows(athletes.map((a) => ({ id: a.id, name: a.full_name ?? "Athlète" })), validations),
    [athletes, validations],
  );
  const validatedCount = weekRows.filter((r) => r.validatedAt).length;
  const firstName = (profile?.first_name || profile?.full_name?.split(" ")[0] || "coach").trim();

  // Valeurs envoyées par les athlètes, en attente de l'accord du coach.
  const { data: reviews } = usePerformanceReviews({ coachId: user?.id ?? "" });
  const pendingReviews = useMemo(() => (reviews ?? []).filter((r) => r.status === "pending"), [reviews]);
  const reviewMeasurement = useReviewMeasurement();
  const [reviewing, setReviewing] = useState<string | null>(null);
  const decideReview = async (r: PerformanceReview, approve: boolean) => {
    setReviewing(r.id);
    try {
      await reviewMeasurement.mutateAsync({ notificationId: r.id, logId: r.performanceLogId, athleteId: r.athleteId, approve });
      toast.success(approve ? "Valeur validée : elle sert maintenant de référence" : "Valeur refusée");
    } catch {
      toast.error("Choix non enregistré : vérifie ta connexion");
    } finally {
      setReviewing(null);
    }
  };

  // ── 01 À traiter : blessé > alerte > manquée hier > à clôturer (+ valeurs à valider) ──
  const todos = useMemo<Todo[]>(() => {
    const out: Todo[] = [];
    for (const i of injuries) {
      out.push({ key: `inj-${i.athleteId}`, athleteId: i.athleteId, name: i.athleteName, tag: "Blessé", color: ROUGE, text: i.note, action: "Ouvrir et adapter", to: `/coach/athletes/${i.athleteId}/planning` });
    }
    for (const a of alerts) {
      if (out.some((o) => o.athleteId === a.athleteId && o.tag === "Blessé")) continue;
      const red = a.level === "alerte";
      out.push({
        key: `al-${a.athleteId}`, athleteId: a.athleteId, name: a.athleteName,
        tag: a.light ? LIGHT_LABEL[a.light] : red ? "Alerte" : "Vigilance", color: red ? ROUGE : C.o,
        text: a.text,
        action: "Voir le wellness", to: `/coach/athletes/${a.athleteId}/suivi?view=wellness`,
      });
    }
    for (const m of missedSessions) {
      out.push({ key: `mi-${m.athleteId}-${m.date}-${m.sessionName}`, athleteId: m.athleteId, name: m.athleteName, tag: m.state === "to_confirm" ? "À confirmer" : "Manquée", color: C.o, text: `${m.sessionName ?? "Séance"} ${m.state === "to_confirm" ? "commencée hier, jamais validée" : "non réalisée hier"}`, action: "Replanifier", to: `/coach/athletes/${m.athleteId}/planning` });
    }
    for (const w of unfinished.slice(0, 8)) {
      out.push({ key: `un-${w.id}`, athleteId: w.athleteId, name: nameOf.get(w.athleteId) ?? "—", tag: "À clôturer", color: C.o, text: `${w.sessionName || "Séance"} du ${shortDate(w.scheduledDate).toLowerCase()} jamais terminée`, action: "Clôturer", to: `/coach/athletes/${w.athleteId}/planning` });
    }
    return out;
  }, [injuries, alerts, missedSessions, unfinished, nameOf]);

  // ── 02 Hier : une ligne par athlète (sa première séance), repos sinon ───────
  const yesterdayRows = useMemo(() => {
    const logs = yQ.data ?? [];
    const rows = athletes.map((a) => {
      const mine = logs.filter((l) => l.athlete_id === a.id && l.status !== "skipped");
      const done = mine.find(isDoneLog) ?? null;
      return { athlete: a, log: done ?? mine[0] ?? null };
    });
    // Faites d'abord, puis non faites, puis repos.
    const rank = (r: (typeof rows)[number]) => (!r.log ? 2 : isDoneLog(r.log) ? 0 : 1);
    return rows.sort((x, y) => rank(x) - rank(y));
  }, [yQ.data, athletes]);
  const withSession = yesterdayRows.filter((r) => r.log).length;
  const doneCount = yesterdayRows.filter((r) => r.log && isDoneLog(r.log)).length;

  // ── 03 Aujourd'hui ─────────────────────────────────────────────────────────
  // Tous les athlètes, rangés par urgence comme sur l'ordinateur.
  const todayGroups = useMemo(
    () => groupTodayAthletes(todayAthletes, { injuries, alerts, missed: missedSessions, unfinished }),
    [todayAthletes, injuries, alerts, missedSessions, unfinished],
  );

  const weekEnd = addDays(today, 7);
  const todoCount = todos.length + pendingReviews.length;
  const testsWeek = upcomingTests.filter((t) => t.date <= weekEnd).length;
  const open = (to: string) => navigate(to);

  return (
    <PhonePage>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 28 }}>
        <span style={KICKER}>{shortDate(today)} · {athletes.length} athlète{athletes.length > 1 ? "s" : ""}</span>
        <span style={{ display: "flex", gap: 16 }}>
          <button type="button" aria-label="Rechercher un athlète" onClick={() => open("/coach/athletes")} style={ICON_BTN}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.tx2} strokeWidth="1.5" strokeLinecap="square"><circle cx="11" cy="11" r="6.5" /><path d="M16 16L21 21" /></svg>
          </button>
          <button type="button" aria-label="Nouveautés" onClick={() => open("/coach/nouveautes")} style={ICON_BTN}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={C.tx2} strokeWidth="1.5" strokeLinecap="square"><path d="M6 16V11A6 6 0 0 1 18 11V16L20 18H4Z" /><path d="M10 21H14" /></svg>
          </button>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <h1 style={{ margin: 0, ...DISPLAY, fontSize: 22, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>Bonjour, {firstName}</h1>
        {/* Bascule vers l'espace athlète (même condition que l'onglet Plus) */}
        {(profile?.role === "coach" || profile?.role === "coach_athlete") && (
          <button type="button" aria-label="Passer en mode athlète" onClick={() => open("/athlete")} style={{
            display: "flex", alignItems: "center", gap: 6, height: 28, padding: "0 10px", borderRadius: 999, flex: "none",
            border: `1px solid ${alpha(C.ac, 0.45)}`, background: alpha(C.ac, 0.1), color: C.ac, cursor: "pointer",
            ...MONO, fontSize: 10.5, letterSpacing: "0.08em", textTransform: "uppercase", whiteSpace: "nowrap",
          }}>
            <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square"><path d="M4 8H18M14 4L18 8L14 12" /><path d="M20 16H6M10 12L6 16L10 20" /></svg>
            Athlète
          </button>
        )}
      </div>
      <CalendarLateNotice />
      <div style={{ display: "flex", gap: 8 }}>
        <Counter value={todoCount} label="À traiter" color={ROUGE} />
        <Counter value={missedSessions.length} label="Non faite hier" color={C.o} />
        <Counter value={testsWeek} label="Tests semaine" color={TYPE_COLOR.test} />
      </div>

      <Section n={1} title="À traiter" count={todoCount || undefined}>
        {todoCount === 0 ? (
          <div style={{ ...CARD, padding: "14px", fontSize: 13, color: C.tx2 }}>Rien à traiter ce matin.</div>
        ) : (
          <>
            {todos.map((t) => <TodoCard key={t.key} t={t} onOpen={() => open(t.to)} />)}
            {pendingReviews.map((r) => (
              <ReviewCard
                key={r.id}
                r={r}
                busy={reviewing === r.id}
                onOpen={() => open(`/coach/athletes/${r.athleteId}/profil?view=performance&s=tests`)}
                onDecide={(approve) => decideReview(r, approve)}
              />
            ))}
          </>
        )}
      </Section>

      <Section
        n={2}
        title={`Hier · ${shortDate(yesterday).toLowerCase()}`}
        right={withSession > 0 ? <span style={{ ...MONO, fontSize: 11, color: C.g }}>{doneCount} / {withSession} FAITES</span> : undefined}
      >
        {athletes.length === 0 ? null : (
          <Rows>
            {yesterdayRows.map((r, i) => {
              const l = r.log;
              const done = !!l && isDoneLog(l);
              return (
                <button key={r.athlete.id} type="button" onClick={() => open(`/coach/athletes/${r.athlete.id}/planning`)} style={{
                  display: "flex", gap: 10, padding: "10px 0", width: "100%", textAlign: "left",
                  background: "none", border: "none", boxShadow: rowLine(i),
                  color: C.tx, fontFamily: "inherit", cursor: "pointer",
                }}>
                  <span aria-hidden style={{
                    width: 22, height: 22, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12,
                    background: !l ? "transparent" : done ? C.g : alpha(ROUGE, 0.15), color: !l ? C.tx3 : done ? C.bg : ROUGE,
                    border: !l ? `1px solid ${C.brdL}` : "none",
                  }}>{!l ? "" : done ? "✓" : "✕"}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, whiteSpace: "nowrap" }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500, color: l ? C.tx : C.tx2 }}>{r.athlete.full_name}</span>
                      {done && l?.rpe_score != null && <span style={{ ...MONO, fontSize: 11, color: C.tx2 }}>RPE {l.rpe_score}</span>}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: C.tx2, whiteSpace: "nowrap", overflow: "hidden" }}>
                      {l && <span aria-hidden style={{ width: 7, height: 7, borderRadius: 2, background: TYPE_COLOR.muscu, flex: "none" }} />}
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{l ? l.session_name : "Repos"}</span>
                    </div>
                    {l && l.notes ? (
                      <div style={{ fontSize: 12, color: C.tx, marginTop: 3 }}>« {l.notes} »</div>
                    ) : l && !done ? (
                      <div style={{ fontSize: 12, color: C.tx3, marginTop: 3 }}>Non réalisée · pas de message</div>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </Rows>
        )}
      </Section>

      <Section n={3} title="Aujourd’hui" right={<span style={KICKER}>Wellness</span>}>
        {todayGroups.map((g) => (
          <div key={g.key} role="group" aria-label={TODAY_GROUP_LABEL[g.key]}>
            <div style={{ ...KICKER, margin: "4px 0 6px" }}>{TODAY_GROUP_LABEL[g.key]} · {g.rows.length}</div>
            <Rows>
            {g.rows.map(({ athlete: t }, i) => {
              const s = t.sessions[0] ?? null;
              const next = nextOf(t.athleteId);
              return (
                <div key={t.athleteId} style={{ boxShadow: rowLine(i) }}>
                <button type="button" onClick={() => open(`/coach/athletes/${t.athleteId}/planning`)} style={{
                  display: "flex", alignItems: "center", gap: 10, padding: "10px 0", width: "100%", textAlign: "left",
                  background: "none", border: "none", color: C.tx, fontFamily: "inherit", cursor: "pointer",
                }}>
                  <Avatar name={t.athleteName} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.athleteName}</div>
                    <div style={{ fontSize: 12, color: C.tx2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {s ? s.sessionName ?? "Séance" : "Repos"}
                    </div>
                  </div>
                  <span style={{ fontSize: 11, color: C.tx3, whiteSpace: "nowrap" }}>{s ? SESSION_STATUS_LABEL[s.state] : isLoadingToday ? "" : "Repos"}</span>
                  <span style={{ ...MONO, fontSize: 14, minWidth: 26, textAlign: "right", color: t.wellnessScore != null ? t.wellnessColor : C.tx3 }}>
                    {dash(t.wellnessScore)}
                  </span>
                </button>
                {next !== undefined && (
                  <NextAppointmentLine next={next} athleteId={t.athleteId} athleteName={t.athleteName.split(" ")[0]} className="pb-2.5 pl-[42px]" />
                )}
                </div>
              );
            })}
            </Rows>
          </div>
        ))}
      </Section>

      {competitions.length > 0 && (
        <Section n={4} title="Compétitions">
          <Rows>
            {competitions.slice(0, 6).map((c, i) => (
              <button key={c.id} type="button" onClick={() => open(`/coach/athletes/${c.athlete_id}/planning`)} style={{
                display: "flex", alignItems: "center", gap: 10, padding: "11px 0", width: "100%", textAlign: "left",
                background: "none", border: "none", boxShadow: rowLine(i), color: C.tx, fontFamily: "inherit", cursor: "pointer",
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</div>
                  <div style={{ fontSize: 12, color: C.tx2 }}>{c.athleteName}{c.priority ? ` · ${c.priority}` : ""}</div>
                </div>
                <Tag color={c.priority === "A" ? ROUGE : C.tx2} filled={c.priority === "A"}>{c.daysUntil === 0 ? "Jour J" : `J-${c.daysUntil}`}</Tag>
              </button>
            ))}
          </Rows>
        </Section>
      )}

      {/* Bilan de la semaine écoulée : validé ou à valider (Suivi › Retours) */}
      {weekRows.length > 0 && (
        <Section
          n={competitions.length > 0 ? 5 : 4}
          title="Bilan de la semaine"
          right={<span style={KICKER}>{validatedCount}/{weekRows.length} validé{validatedCount > 1 ? "s" : ""}</span>}
        >
          <WeekStepper week={lastWeek} onChange={setLastWeek} today={today} className="mb-2" />
          <Rows>
            {weekRows.map((r, i) => (
              <button key={r.athleteId} type="button" onClick={() => open(`/coach/athletes/${r.athleteId}/suivi?view=retours&week=${lastWeek}`)} style={{
                display: "flex", alignItems: "center", gap: 10, padding: "10px 0", width: "100%", textAlign: "left",
                background: "none", border: "none", boxShadow: rowLine(i), color: C.tx, fontFamily: "inherit", cursor: "pointer",
              }}>
                <Avatar name={r.name} size={32} />
                <div style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.name}</div>
                {r.validatedAt ? <Tag color={C.g} filled>Validé</Tag> : <Tag>À valider</Tag>}
              </button>
            ))}
          </Rows>
        </Section>
      )}
    </PhonePage>
  );
}

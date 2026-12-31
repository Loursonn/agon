/**
 * Accueil coach ordinateur — planche `Coach.dc.html` (canvas « Agon · maquettes
 * app », peps). En-tête pleine largeur sur fond « arène » : date, grand titre,
 * citation sans cadre, tuiles « Manquées hier » / « Tests à venir ». Puis le
 * bandeau Nouveauté et deux colonnes de sections numérotées.
 *
 * Styles en classes Tailwind (charte : bg-agon-*, text-agon-*) ; seules les
 * couleurs calculées (alerte, wellness, priorité) restent en ligne.
 * Breakpoints : marges et tuiles se resserrent sous `md` / `sm`, colonnes à partir de `lg`.
 */
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { Check, ChevronRight, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/features/shared/components/EmptyState";
import { useCoachDashboard } from "@/features/shared/hooks/useCoachDashboard";
import { usePlanningMargin } from "@/features/shared/hooks/usePlanningMargin";
import { usePerformanceReviews, useReviewMeasurement } from "@/features/shared/hooks/useReferences";
import type { PerformanceReview } from "@/api/references";
import { toast } from "sonner";
import { useUpcomingCompetitions } from "@/features/shared/hooks/useUpcomingCompetitions";
import { useRecentActivity } from "@/features/shared/hooks/useRecentActivity";
import { useUnfinishedWorkouts } from "@/features/shared/hooks/useUnfinishedWorkouts";
import { useWellnessAlerts } from "@/features/shared/hooks/useWellnessAlerts";
import { useAuth } from "@/hooks/useAuth";
import { C, alpha } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { localISO } from "@/lib/date";
import { CitationFigure } from "@/features/shared/components/CitationDuJour";
import { CoachUpdatesCard } from "@/features/coach/components/updates/CoachUpdatesCard";
import { WeekStepper } from "@/features/coach/components/retours/WeekStepper";
import { useWeekValidations } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { reviewedWeek, weekValidationRows } from "@/lib/weekValidation";
import { useNextAppointments } from "@/features/coach/hooks/useNextAppointments";
import { CalendarLateNotice } from "@/features/coach/components/appointments/CalendarLateNotice";
import { TodayAthletes } from "@/features/coach/components/home/TodayAthletes";
import { Avatar, ELLIPSIS, KICK, PANEL, Pill, ROW_BTN, ROW_LINE } from "@/features/coach/components/home/homeUi";
import { groupTodayAthletes } from "@/lib/todayGroups";
import { addDays } from "@shared/domain/dates";

// ── Petits éléments de la planche ─────────────────────────────────────────────

function SectionHead({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h2 className="agon-mono m-0 flex h-5 items-center whitespace-nowrap text-[11px] font-normal uppercase tracking-[0.12em] text-agon-tx2">
        <span className="text-agon-accent">{String(n).padStart(2, "0")} —</span>&nbsp;{children}
      </h2>
      <div className="h-px bg-agon-sable/[0.12]" />
    </div>
  );
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3.5">
      <SectionHead n={n}>{title}</SectionHead>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <div className={cn(PANEL, "px-4 py-[18px] text-center text-[12.5px] text-agon-tx3")}>{children}</div>;
}

function Loading({ n = 3 }: { n?: number }) {
  return (
    <div className={cn(PANEL, "flex flex-col gap-2 p-3.5")}>
      {Array.from({ length: n }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-xl bg-agon-s2" />)}
    </div>
  );
}

/** Carte teintée (À clôturer, À anticiper, Compétitions…) : aplat 12 %, liseré 3 px. */
function TintCard({ color, borderAlpha = 0.42, onClick, children, compact = false }: {
  color: string; borderAlpha?: number; onClick?: () => void; children: ReactNode;
  /** Colonne de droite : espacement 14 px (12 px pour les compétitions via `gap`) et marges 16 px. */
  compact?: boolean | "tight";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative flex w-full items-center overflow-hidden rounded-[14px] border text-left text-agon-tx",
        onClick ? "cursor-pointer" : "cursor-default",
        compact ? "py-3.5 pl-[19px] pr-4" : "py-3.5 pl-[21px] pr-[18px]",
        compact === "tight" ? "gap-3" : compact ? "gap-3.5" : "gap-4",
      )}
      style={{ background: alpha(color, 0.12), borderColor: alpha(color, borderAlpha) }}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: color }} />
      {children}
    </button>
  );
}

function TwoLines({ title, sub }: { title: ReactNode; sub: ReactNode }) {
  return (
    <div className="min-w-0 flex-1">
      <div className={cn(ELLIPSIS, "text-[14px] font-medium")}>{title}</div>
      <div className={cn(ELLIPSIS, "mt-0.5 text-[12px] text-agon-tx2")}>{sub}</div>
    </div>
  );
}

const Chevron = () => <ChevronRight size={16} strokeWidth={1.5} className="flex-none text-agon-tx3" aria-hidden />;

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CoachHomePage() {
  const navigate  = useNavigate();
  const { profile, athletes, user, canCoachSelf } = useAuth();
  const isCoachAthlete = profile?.role === "coach_athlete";
  const nextOf = useNextAppointments();

  const { todayAthletes, missedSessions, upcomingTests, isLoadingToday, isErrorToday, isLoadingMissed, isLoadingTests } = useCoachDashboard();
  const { cycles: endingSoon, isLoading: loadMargin }   = usePlanningMargin(14);
  // Valeurs envoyées par les athlètes (VMA, FC max…) qui attendent l'accord du
  // coach : validées, elles deviennent la référence qui calcule allures et zones.
  const { data: reviews, isLoading: loadReviews }       = usePerformanceReviews({ coachId: user?.id ?? "" });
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
  const { competitions, isLoading: loadCompet }         = useUpcomingCompetitions(30);
  const { activities, isLoading: loadActivity }         = useRecentActivity(8);
  const { alerts: wellnessAlerts, injuries: wellnessInjuries } = useWellnessAlerts();

  // Séances travaillées mais jamais clôturées par l'athlète : les données sont
  // là, mais le statut "planned" les exclut de l'historique et des stats.
  const athleteIds = useMemo(
    () => [...new Set([...athletes.map((a) => a.id), ...(isCoachAthlete && canCoachSelf && user ? [user.id] : [])])],
    [athletes, isCoachAthlete, canCoachSelf, user],
  );
  const { data: unfinished = [] } = useUnfinishedWorkouts(athleteIds);
  // Tous les athlètes suivis, chacun dans son groupe le plus urgent.
  const todayGroups = useMemo(
    () => groupTodayAthletes(todayAthletes, { injuries: wellnessInjuries, alerts: wellnessAlerts, missed: missedSessions, unfinished }),
    [todayAthletes, wellnessInjuries, wellnessAlerts, missedSessions, unfinished],
  );
  const otherUnfinished = useMemo(
    () => unfinished.filter((w) => !athletes.some((a) => a.id === w.athleteId)),
    [unfinished, athletes],
  );
  const athleteNameById = useMemo(
    () => new Map(athletes.map((a) => [a.id, a.full_name ?? "Athlète"])),
    [athletes],
  );

  // Bilan de la semaine (semaine écoulée, ou celle choisie) validé par le coach, athlète par athlète.
  const [lastWeek, setLastWeek] = useState(() => reviewedWeek());
  const { data: validations = [], isLoading: loadValidations } = useWeekValidations(athleteIds, lastWeek);
  const weekRows = useMemo(
    () => weekValidationRows(
      athleteIds.map((id) => ({ id, name: athleteNameById.get(id) ?? (id === user?.id ? (profile?.full_name ?? "Moi") : "Athlète") })),
      validations,
    ),
    [athleteIds, athleteNameById, validations, user, profile],
  );
  const validatedCount = weekRows.filter((r) => r.validatedAt).length;

  const firstName  = profile?.full_name?.split(" ")[0] ?? "Coach";
  const todayLabel = format(new Date(), "EEEE d MMMM", { locale: fr });

  // Sections numérotées dans l'ordre d'affichage (les sections vides ne comptent pas)
  let sec = 0;
  const nx = () => ++sec;

  const compA  = competitions.filter((c) => c.priority === "A" && c.daysUntil <= 14);
  const compBC = competitions.filter((c) => !(c.priority === "A" && c.daysUntil <= 14));

  // Comme sur le téléphone : les 7 prochains jours, pas tous les tests à venir.
  const testsWeek = upcomingTests.filter((t) => t.date <= addDays(localISO(new Date()), 7)).length;
  const tiles = [
    { label: "Non faites hier", count: missedSessions.length, unit: missedSessions.length > 1 ? "séances" : "séance", color: C.o, loading: isLoadingMissed },
    { label: "Tests à venir", count: testsWeek, unit: "cette semaine", color: C.ame, loading: isLoadingTests },
  ];

  return (
    <div className="w-full pb-20">

      {/* ── En-tête sur fond « arène » ── */}
      <header
        className="relative overflow-hidden border-b border-agon-brd px-5 pb-7 pt-8 md:px-10 md:pb-[34px] md:pt-10"
        style={{ background: `url(/brand/agon-fond-arene-entete.svg) center/cover, ${C.bg}` }}
      >
        <div className="relative flex flex-wrap items-end justify-between gap-6 md:gap-10">
          <div className="flex min-w-0 max-w-[680px] flex-col gap-3">
            <span className="agon-mono text-[11px] uppercase tracking-[0.14em] text-agon-accent">
              {todayLabel} · {athletes.length} athlète{athletes.length !== 1 ? "s" : ""}
              {isCoachAthlete && canCoachSelf ? " · ton programme inclus" : ""}
            </span>
            <h1 className="agon-display m-0 text-[32px] font-light leading-[1.1] tracking-[0.06em] text-agon-tx md:text-[44px]">
              Bonjour, {firstName}
            </h1>
            <CitationFigure barWidth={3} margin="8px 0 0" />
          </div>
          <div className="flex w-full gap-3 sm:w-auto">
            {tiles.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => navigate("/coach/athletes")}
                className="relative flex flex-1 cursor-pointer flex-col gap-2 overflow-hidden rounded-[14px] border py-4 pl-[21px] pr-[18px] text-left text-agon-tx sm:w-[168px] sm:flex-none"
                style={{ background: alpha(t.color, 0.12), borderColor: alpha(t.color, 0.45) }}
              >
                <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: t.color }} />
                <span className="agon-mono whitespace-nowrap text-[11px] uppercase tracking-[0.14em] text-agon-tx2">{t.label}</span>
                <span className="flex items-baseline gap-2.5">
                  {t.loading
                    ? <Skeleton className="h-12 w-10 rounded bg-agon-s2" />
                    : <span className="agon-mono text-[48px] leading-none" style={{ color: t.color }}>{t.count}</span>}
                  <span className="whitespace-nowrap text-[12px] text-agon-tx2">{t.unit}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex flex-col gap-8 px-5 pb-12 pt-7 md:px-10">
        <CoachUpdatesCard />
        <CalendarLateNotice />

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-3">

          {/* ── Colonne gauche (2/3) ── */}
          <div className="flex min-w-0 flex-col gap-8 lg:col-span-2">

            <Section n={nx()} title="Aujourd’hui">
              {isLoadingToday ? <Loading /> : isErrorToday ? (
                <Empty>Suivi du jour non chargé : vérifie ta connexion</Empty>
              ) : todayGroups.length === 0 ? (
                <Empty>Aucun athlète suivi</Empty>
              ) : (
                <TodayAthletes groups={todayGroups} onOpen={navigate} nextOf={nextOf} />
              )}
            </Section>

            {/* Séances à clôturer hors liste « Aujourd’hui » (coach qui se coache sans figurer dans ses athlètes) */}
            {otherUnfinished.length > 0 && (
              <Section n={nx()} title="Séances à clôturer">
                <div className="flex flex-col gap-2">
                  {otherUnfinished.slice(0, 8).map((w) => {
                    const name = athleteNameById.get(w.athleteId)
                      ?? (w.athleteId === user?.id ? (profile?.full_name ?? "Moi") : "Athlète");
                    return (
                      <TintCard key={w.id} color={C.ac} borderAlpha={0.3} onClick={() => navigate(`/coach/athletes/${w.athleteId}/planning`)}>
                        <Avatar name={name} />
                        <TwoLines
                          title={name}
                          sub={<>
                            <span className="text-agon-accent">{w.sessionName}</span>
                            {" — "}{format(new Date(w.scheduledDate + "T12:00:00"), "d MMM", { locale: fr })} ·{" "}
                            {w.loggedSets} série{w.loggedSets > 1 ? "s" : ""} saisie{w.loggedSets > 1 ? "s" : ""}, jamais terminée
                          </>}
                        />
                        <Chevron />
                      </TintCard>
                    );
                  })}
                </div>
              </Section>
            )}

            <Section n={nx()} title="Activité récente">
              {loadActivity ? <Loading n={4} /> : activities.length === 0 ? (
                <Empty>Aucune activité récente</Empty>
              ) : (
                <div className={PANEL}>
                  {activities.map((act) => {
                    const dot = act.type === "session" ? C.g : act.type === "wellness" ? C.ac : C.b;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => navigate(`/coach/athletes/${act.athleteId}/planning`)}
                        className={cn(ROW_BTN, ROW_LINE, "gap-3.5 px-[18px] py-[13px] hover:bg-[rgba(255,255,255,0.02)]")}
                      >
                        <span aria-hidden className="size-2 flex-none rounded-[2px]" style={{ background: dot }} />
                        <span className={cn(ELLIPSIS, "min-w-0 flex-1 text-[13px] text-agon-tx")}>{act.label}</span>
                        <span className="whitespace-nowrap text-[12px] text-agon-tx3">
                          {formatDistanceToNow(act.updatedAt, { locale: fr, addSuffix: true })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </Section>

            {/* Raccourci vers son propre programme (coach-athlète) */}
            {isCoachAthlete && canCoachSelf && user && (
              <section className="flex flex-col gap-3.5">
                <TintCard color={C.ac} borderAlpha={0.38} onClick={() => navigate(`/coach/athletes/${user.id}/planning`)}>
                  <Avatar name={profile?.full_name ?? "?"} color={C.ac} />
                  <TwoLines title={profile?.full_name} sub={<span className="text-agon-accent">Mon programme personnel</span>} />
                  <Chevron />
                </TintCard>
              </section>
            )}

            {athletes.length === 0 && !isCoachAthlete && (
              <EmptyState
                icon={Users}
                title="Aucun athlète pour l'instant"
                description={`Code coach : ${profile?.coach_code ?? "—"} — partage-le pour que tes athlètes te rejoignent.`}
                cta={{ label: "Gérer les athlètes", onClick: () => navigate("/coach/athletes") }}
              />
            )}
          </div>

          {/* ── Colonne droite (1/3) ── */}
          <div className="flex min-w-0 flex-col gap-8">

            <Section n={nx()} title="À anticiper">
              {loadMargin ? <Loading /> : endingSoon.length === 0 ? (
                <Empty>Aucun cycle ne se termine bientôt</Empty>
              ) : (
                <div className="flex flex-col gap-2">
                  {endingSoon.map((c) => (
                    <TintCard key={c.cycleId} color={C.ac} borderAlpha={0.38} compact onClick={() => navigate(`/coach/athletes/${c.athleteId}/planning`)}>
                      <TwoLines
                        title={`${c.athleteName} · fin du cycle`}
                        sub={<>
                          <span className="text-agon-accent">Dans <span className="agon-mono">{c.daysLeft}</span> j</span>
                          {" · jusqu’au "}{format(parseISO(c.endDate), "d MMM", { locale: fr })}
                        </>}
                      />
                      <span className="inline-flex h-[34px] flex-none items-center whitespace-nowrap rounded-[8px] bg-agon-accent px-3.5 text-[14px] font-semibold text-agon-ink">
                        Planifier
                      </span>
                    </TintCard>
                  ))}
                </div>
              )}
            </Section>

            <Section n={nx()} title="Valeurs à valider">
              {loadReviews ? <Loading /> : pendingReviews.length === 0 ? (
                <Empty>Rien à valider : aucune valeur envoyée par tes athlètes</Empty>
              ) : (
                <div className="overflow-hidden rounded-[14px] border border-agon-amethyste/30 bg-agon-amethyste/10">
                  {pendingReviews.map((r) => {
                    const busy = reviewing === r.id;
                    return (
                      <div key={r.id} className={cn(ROW_LINE, "flex items-center gap-3.5 px-4 py-[13px] text-agon-tx")}>
                        <button
                          type="button"
                          onClick={() => navigate(`/coach/athletes/${r.athleteId}/profil?view=performance&s=tests`)}
                          className={cn(ROW_BTN, "min-w-0 flex-1 gap-3.5 text-agon-tx")}
                        >
                          <TwoLines
                            title={r.metricName ?? "Mesure"}
                            sub={<span className="text-agon-tx3">{r.athleteName ?? "Athlète"}{r.testTitle ? ` · ${r.testTitle}` : ""}</span>}
                          />
                          <div className="flex-none text-right">
                            <div className="agon-mono whitespace-nowrap text-[20px] leading-[1.15] text-agon-accent">
                              {r.value}<span className="text-[11px] text-agon-tx2"> {r.unit}</span>
                            </div>
                            {r.date && <div className="agon-mono text-[11px] text-agon-tx3">{format(parseISO(r.date), "dd/MM")}</div>}
                          </div>
                        </button>
                        <div className="flex flex-none gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decideReview(r, false)}
                            className="cursor-pointer rounded-[8px] border border-agon-sable/20 bg-transparent px-3 py-1.5 text-[12px] font-medium text-agon-tx2 disabled:cursor-default disabled:opacity-50"
                          >
                            Refuser
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => decideReview(r, true)}
                            className="flex cursor-pointer items-center gap-1.5 rounded-[8px] border-0 bg-agon-succes px-3 py-1.5 text-[12px] font-semibold text-agon-ink disabled:cursor-default disabled:opacity-50"
                          >
                            <Check size={13} strokeWidth={2.5} />
                            Valider
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Section>

            <Section n={nx()} title="Compétitions">
              {loadCompet ? <Loading /> : competitions.length === 0 ? (
                <Empty>Aucune compétition dans les 30 jours</Empty>
              ) : (
                <div className="flex flex-col gap-2">
                  {[...compA, ...compBC].map((c) => {
                    const urgent = compA.includes(c);
                    const prio = c.priority === "A" ? C.rouge : c.priority === "B" ? C.o : null;
                    const body = (
                      <>
                        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
                          <div className={cn(ELLIPSIS, "text-[14px] font-medium")}>{c.name}</div>
                          <div className={cn(ELLIPSIS, "text-[12px] text-agon-tx2")}>{c.athleteName}</div>
                        </div>
                        <div className="flex flex-none items-center gap-3">
                          {c.priority && <Pill color={prio}>Importance {c.priority}</Pill>}
                          <span className={cn("agon-mono min-w-[52px] text-right", urgent ? "text-[22px] text-agon-rouge" : "text-[17px] text-agon-tx", "leading-none")}>
                            J-{c.daysUntil}
                          </span>
                        </div>
                      </>
                    );
                    return urgent ? (
                      <TintCard key={c.id} color={C.rouge} compact="tight" onClick={() => navigate(`/coach/athletes/${c.athlete_id}/planning`)}>
                        {body}
                      </TintCard>
                    ) : (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => navigate(`/coach/athletes/${c.athlete_id}/planning`)}
                        className={cn(PANEL, "flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left text-agon-tx")}
                      >
                        {body}
                      </button>
                    );
                  })}
                </div>
              )}
            </Section>

            {/* Bilan de la semaine écoulée : validé (retour fait, suite programmée) ou à valider */}
            {athleteIds.length > 0 && (
              <Section n={nx()} title="Bilan de la semaine">
                <div className="-mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <WeekStepper week={lastWeek} onChange={setLastWeek} />
                  {!loadValidations && <span className={cn(KICK, "text-agon-tx2")}>{validatedCount}/{weekRows.length} validé{validatedCount > 1 ? "s" : ""}</span>}
                </div>
                {loadValidations ? <Loading /> : (
                  <div className={PANEL}>
                    {weekRows.map((r) => (
                      <button
                        key={r.athleteId}
                        type="button"
                        onClick={() => navigate(`/coach/athletes/${r.athleteId}/planning?week=${lastWeek}`)}
                        className={cn(ROW_BTN, ROW_LINE, "gap-3.5 px-4 py-[13px] text-agon-tx hover:bg-[rgba(255,255,255,0.02)]")}
                      >
                        {r.validatedAt ? (
                          <span aria-hidden className="flex size-[26px] flex-none items-center justify-center rounded-[8px] bg-agon-succes">
                            <Check size={15} strokeWidth={2.5} className="text-agon-ink" />
                          </span>
                        ) : (
                          <span aria-hidden className="size-[26px] flex-none rounded-[8px] border-[1.5px] border-dashed border-agon-tx3" />
                        )}
                        <TwoLines
                          title={r.name}
                          sub={r.validatedAt
                            ? <span className="text-agon-tx3">Validé le {format(parseISO(r.validatedAt), "d MMM", { locale: fr })}</span>
                            : <span className="text-agon-tx3">Retour et programme à vérifier</span>}
                        />
                        <Pill color={r.validatedAt ? C.g : null}>{r.validatedAt ? "Validé" : "À valider"}</Pill>
                        <Chevron />
                      </button>
                    ))}
                  </div>
                )}
              </Section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

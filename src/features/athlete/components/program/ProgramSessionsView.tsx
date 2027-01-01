import { START_NOW } from "@/lib/workoutStart";
import { chainMoveBlocker, moveErrorMessage } from "@/lib/moveErrorMessage";
import { ActivePlanCard } from "@/features/athlete/components/program/ActivePlanCard";
import { isDoneStatus, isOutStatus } from "@/lib/sessionStatus";
import { C } from "@/lib/theme";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { CompetitionFormModal } from "@/features/coach/components/planning/CompetitionFormModal";
import { EventFormPage } from "@/features/athlete/components/EventFormPage";
import { DISPLAY, MONO } from "@/features/shared/components/seance/seanceUi";
import { DayRow } from "@/features/athlete/components/program/DayRow";
import { EmptyState } from "@/features/shared/components/EmptyState";
import { EnergyPreviewOverlay } from "@/features/athlete/components/program/EnergyPreviewOverlay";
import { FreeActivityModal } from "@/features/athlete/components/FreeActivityModal";
import type { FreeSession } from "@/features/shared/types/athlete";
import { PastCycleCard } from "@/features/athlete/components/program/PastCycleCard";
import { ProgramHeader } from "@/features/athlete/components/program/ProgramHeader";
import { ProgramSkeleton } from "@/features/athlete/components/program/ProgramSkeleton";
import { RescheduleSheet } from "@/features/athlete/components/program/RescheduleSheet";
import { TYPE_COLOR, TYPE_LABEL } from "@/lib/peps";
import { TestEntryPage } from "@/features/athlete/components/TestEntryPage";
import { WEEK_NAV_BTN } from "@/features/athlete/components/program/programConstants";
import { ShareSessionLauncher, type ShareTarget } from "@/features/athlete/components/share/ShareSessionButton";
import { type WeekSession, useActivePlan } from "@/features/shared/hooks/useActivePlan";
import { WorkoutPreviewDrawer } from "@/features/athlete/components/program/WorkoutPreviewDrawer";
import { cn } from "@/lib/utils";
import { groupScheduleByDate, useDocSchedule } from "@/features/shared/hooks/fiches/useDocSchedule";
import { haptic, isMissedWeekSession, localMonday, mondayOfDay, weekLabel, weekRangeLabel, weekSessionStatus } from "@/features/athlete/components/program/programUtils";
import { templateDayOn } from "@/lib/weekTemplate";
import { useWeekDays } from "@/features/shared/hooks/useWeekDays";
import { indexDayThemesByDate } from "@/lib/dayTheme";
import { invalidateEnergy, moveEnergyAssignment, reopenEnergyAssignment, restEnergyAssignment } from "@/api/energy";
import { useFollowChainMove, useSessionChainsRange } from "@/features/shared/hooks/useSessionChains";
import {
  activeChainsForDay, chainSlotsByKey, countDoneWithChains, countWithChains, energyKey, orderWithChains, workoutKey,
  type ActiveChain,
} from "@shared/domain/sessionChains";
import { ChainMoveDialog } from "@/features/shared/components/ChainMoveDialog";
import { format as formatDate, parseISO } from "date-fns";
import { fr as frLocale } from "date-fns/locale";

/** Clé d'enchaînement d'une séance de la semaine (muscu : séance du programme ; énergie : assignation). */
const weekSessionKey = (s: WeekSession): string | null =>
  s.kind === "workout" ? (s.sessionId ? workoutKey(s.sessionId) : null) : energyKey(s.id);
import { invalidateSessionStatus } from "@/features/shared/hooks/invalidateSessionStatus";
import { invalidateWorkouts, restWorkoutByAthlete } from "@/api/workouts";
import type { CancelReason } from "@shared/domain/sessionState";
import { toast } from "sonner";
import { useAthleteCoaches } from "@/features/shared/hooks/useCoCoach";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useDayThemesRange } from "@/features/shared/hooks/useDayThemes";
import { useElementWidth } from "@/hooks/useElementWidth";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { ProgramLoadError } from "@/features/athlete/components/ProgramLoadError";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { useAthleteAppointments } from "@/features/shared/hooks/useAppointments";
import { appointmentsOn } from "@/lib/appointments";
import { useBookCoach } from "@/features/athlete/hooks/useBookCoach";
import { useRescheduleWorkout } from "@/features/shared/hooks/useRescheduleWorkout";

/**
 * Sept colonnes seulement si chacune fait au moins ~140 px : en dessous (portable,
 * aperçu coach à côté du menu), les noms des séances n'étaient plus lisibles et la
 * semaine s'affiche en liste, comme au téléphone.
 */
const WEEK_COLUMNS_MIN = 1040;

export function ProgramSessionsView() {
  const isDesktop = useIsDesktop();
  const [weekRef, weekWidth] = useElementWidth<HTMLDivElement>();
  const columns = isDesktop && (weekWidth === null || weekWidth >= WEEK_COLUMNS_MIN);
  const navigate  = useNavigate();
  const qc        = useQueryClient();
  const { athleteId, viewOnly, freeSessions, setFreeSessions, athleteProfile } = useAthleteContext();
  const { data: athleteCoaches } = useAthleteCoaches(athleteId);
  const myCoachId = athleteProfile?.coach_id ?? null;
  const { book: bookCoach, panel: bookingPanel } = useBookCoach();
  const { data: appointments = [] } = useAthleteAppointments(athleteId);
  const [weekOffset, setWeekOffset] = useState(0);
  const { data, isLoading, isError, isFetching, fetchStatus, isPlaceholderData, refetch } = useActivePlan(athleteId ?? "", weekOffset);

  // Lecture impossible (erreur, ou pas de réseau) et rien en mémoire pour cette
  // semaine : on le dit. Pendant l'attente, `data` est encore l'autre semaine.
  const unreadable = (!data || isPlaceholderData) && (isError || fetchStatus === "paused");

  const [workoutPreview,   setWorkoutPreview]   = useState<WeekSession | null>(null);
  const [shareTarget,      setShareTarget]      = useState<ShareTarget | null>(null);
  const [energyPreview,    setEnergyPreview]    = useState<{ sessionId: string; assignmentId: string; status: string; scheduledDate: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<WeekSession | null>(null);
  const [testPreviewId,    setTestPreviewId]    = useState<string | null>(null);
  const [activityDate,     setActivityDate]     = useState<string | null>(null);
  const [editActivity,     setEditActivity]     = useState<FreeSession | null>(null);
  const [compDate,         setCompDate]         = useState<string | null>(null);
  const [eventDate,        setEventDate]        = useState<string | null>(null);
  const [showPastCycles,   setShowPastCycles]   = useState(false);

  const { data: weekTemplate } = useWeekDays(athleteId ?? "");
  const today         = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }, []);
  const weekMondayISO = useMemo(localMonday, []);

  // Thèmes du coach sur la semaine réellement affichée : les bornes viennent de
  // `weekDays`, pas du lundi courant, sinon la navigation ±1 semaine montrerait
  // les thèmes de la semaine en cours sur une autre semaine.
  const weekBounds = useMemo(() => {
    const dates = (data?.weekDays ?? []).map((d) => d.date).sort();
    return dates.length ? { start: dates[0], end: dates[dates.length - 1] } : null;
  }, [data?.weekDays]);
  const { data: dayThemeRows = [] } = useDayThemesRange(
    athleteId ?? undefined, weekBounds?.start, weekBounds?.end,
  );
  const dayThemesByDate = useMemo(() => indexDayThemesByDate(dayThemeRows), [dayThemeRows]);
  const { data: watchWeek } = usePlannedVsDone(athleteId ?? undefined, weekBounds?.start, weekBounds?.end);
  const watchByDate = useMemo(() => new Map((watchWeek ?? []).map((d) => [d.date, d])), [watchWeek]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const watchNow = useMemo(() => Date.now(), [watchWeek]);
  const { data: scheduledDocs = [] } = useDocSchedule(
    weekBounds ? athleteId : null, weekBounds ?? { start: "", end: "" },
  );
  const fichesByDate = useMemo(() => groupScheduleByDate(scheduledDocs), [scheduledDocs]);
  // Avancement de la semaine : faites (règle de src/lib/sessionStatus.ts) sur prévues ;
  // une séance annulée ne compte pas, la montre ne change rien.
  // Séances enchaînées par le coach : ordre du jour, étiquette, comptées pour une séance.
  const { data: chainRows } = useSessionChainsRange(athleteId ?? undefined, weekBounds?.start, weekBounds?.end);
  const chainsByDay = useMemo(() => {
    const m = new Map<string, ActiveChain[]>();
    for (const d of data?.weekDays ?? []) {
      const keys = new Set(d.sessions.filter((x) => x.status !== "skipped").map(weekSessionKey).filter((k): k is string => !!k));
      const a = activeChainsForDay(chainRows ?? [], d.date, keys);
      if (a.length) m.set(d.date, a);
    }
    return m;
  }, [data?.weekDays, chainRows]);
  const weekDone = useMemo(() => {
    let planned = 0, done = 0;
    for (const d of data?.weekDays ?? []) {
      const live = d.sessions.flatMap((x) => {
        const v = weekSessionStatus(x, today);
        return isOutStatus(v) ? [] : [{ key: weekSessionKey(x) ?? `x:${x.id}`, done: isDoneStatus(v) }];
      });
      const chains = chainsByDay.get(d.date) ?? [];
      planned += countWithChains(live.map((x) => x.key), chains);
      done += countDoneWithChains(live.filter((x) => x.done).map((x) => x.key), chains);
    }
    return { planned, done };
  }, [data?.weekDays, today, chainsByDay]);
  const chainView = useMemo(() => {
    const m = new Map<string, { sessions: WeekSession[]; tags: Map<string, string> }>();
    for (const d of data?.weekDays ?? []) {
      const chains = chainsByDay.get(d.date);
      if (!chains) continue;
      const slots = chainSlotsByKey(chains);
      const tags = new Map<string, string>();
      for (const x of d.sessions) {
        const sl = slots.get(weekSessionKey(x) ?? "");
        if (sl) tags.set(x.id, `${sl.position === 1 && sl.item.warmup ? "Échauffement" : "Enchaînement"} · ${sl.position}/${sl.total}`);
      }
      m.set(d.date, { sessions: orderWithChains(d.sessions, (x) => weekSessionKey(x) ?? `x:${x.id}`, chains), tags });
    }
    return m;
  }, [data?.weekDays, chainsByDay]);

  // ── Mutations ────────────────────────────────────────────────────────────────

  const rescheduleWorkout = useRescheduleWorkout();

  const rescheduleEnergy = useMutation({
    mutationFn: async ({ assignmentId, newDate }: { assignmentId: string; newDate: string }) => {
      await moveEnergyAssignment(assignmentId, newDate);
    },
    onSuccess: () => {
      void invalidateEnergy(qc, athleteId);
      toast.success("Séance déplacée");
      setRescheduleTarget(null);
    },
    onError: () => toast.error("Erreur lors du déplacement"),
  });

  const rescheduleEnergyToToday = useMutation({
    mutationFn: async (assignmentId: string) => {
      await moveEnergyAssignment(assignmentId, today);
    },
    onSuccess: () => {
      void invalidateEnergy(qc, athleteId);
      toast.success("Séance déplacée à aujourd'hui");
      setEnergyPreview(prev => prev ? { ...prev, scheduledDate: today } : null);
    },
    onError: () => toast.error("Erreur lors du déplacement"),
  });

  const cancelEnergy = useMutation({
    mutationFn: async (assignmentId: string) => {
      // Même remise à zéro que depuis l'accueil : blocs cochés et RPE effacés
      await reopenEnergyAssignment(assignmentId);
    },
    onSuccess: () => {
      invalidateSessionStatus(qc, athleteId);
      void invalidateEnergy(qc, athleteId);
      toast.success("Validation annulée");
      setEnergyPreview(null);
    },
    onError: () => toast.error("Erreur lors de l'annulation"),
  });

  // ── Handlers ─────────────────────────────────────────────────────────────────

  function handleSessionPress(s: WeekSession) {
    if (s.kind === "energy" && s.energySessionId) {
      setEnergyPreview({ sessionId: s.energySessionId, assignmentId: s.id, status: s.status ?? "planned", scheduledDate: s.scheduledDate });
    } else if (s.kind === "workout") {
      setWorkoutPreview(s);
    }
  }

  const restSession = useMutation({
    mutationFn: async ({ t, reason }: { t: WeekSession; reason: CancelReason }) => {
      if (t.kind === "workout") await restWorkoutByAthlete(t.id, reason);
      else await restEnergyAssignment(t.id, reason);
    },
    onSuccess: () => {
      setRescheduleTarget(null);
      if (athleteId) { void invalidateWorkouts(qc, { athleteId }); void invalidateEnergy(qc, athleteId); }
      toast.success("Séance passée en repos");
    },
    onError: () => toast.error("Impossible : la séance a déjà une saisie"),
  });

  // Déplacer une séance enchaînée : l'athlète choisit si les autres suivent.
  const [chainMove, setChainMove] = useState<{ target: WeekSession; newDate: string; reason?: string; chain: ActiveChain; members: WeekSession[] } | null>(null);
  const [chainMoveBusy, setChainMoveBusy] = useState(false);
  const [chainMoveError, setChainMoveError] = useState<string | null>(null);
  const followChain = useFollowChainMove(athleteId ?? "");
  const moveOneAsync = async (t: WeekSession, newDate: string, reason?: string) => {
    if (t.kind === "workout") {
      await rescheduleWorkout.mutateAsync({ workoutLogId: t.id, athleteId: athleteId ?? "", currentDate: t.scheduledDate, newDate, reason, weekMondayISO });
    } else {
      await moveEnergyAssignment(t.id, newDate);
      void invalidateEnergy(qc, athleteId);
    }
  };
  async function runChainMove(all: boolean) {
    if (!chainMove) return;
    const { target, newDate, reason, chain, members } = chainMove;
    setChainMoveBusy(true); setChainMoveError(null);
    try {
      if (all) {
        const blocker = chainMoveBlocker(members.map((m) => ({ name: m.sessionName, status: m.status })));
        if (blocker) { setChainMoveError(blocker); return; }
        for (const m of members) await moveOneAsync(m, newDate, reason);
        await followChain.mutateAsync({ chainId: chain.id, day: newDate });
      } else {
        await moveOneAsync(target, newDate, reason);
        await followChain.mutateAsync({ chainId: chain.id, detachKey: weekSessionKey(target)! });
      }
      toast.success(all ? "Séances déplacées" : "Séance déplacée");
      setChainMove(null);
      setRescheduleTarget(null);
    } catch (e) {
      setChainMoveError(moveErrorMessage(e));
    } finally {
      setChainMoveBusy(false);
    }
  }

  function handleRescheduleConfirm(newDate: string, reason?: string) {
    if (!rescheduleTarget) return;
    const key = weekSessionKey(rescheduleTarget);
    const chain = key ? chainSlotsByKey(chainsByDay.get(rescheduleTarget.scheduledDate) ?? []).get(key)?.chain : undefined;
    if (chain && newDate !== rescheduleTarget.scheduledDate) {
      const day = (data?.weekDays ?? []).find((d) => d.date === rescheduleTarget.scheduledDate);
      const members = chain.keys.map((k) => day?.sessions.find((x) => weekSessionKey(x) === k)).filter((x): x is WeekSession => !!x);
      setChainMoveError(null);
      setChainMove({ target: rescheduleTarget, newDate, reason, chain, members });
      return;
    }
    if (rescheduleTarget.kind === "workout") {
      rescheduleWorkout.mutate(
        { workoutLogId: rescheduleTarget.id, athleteId: athleteId ?? "", currentDate: rescheduleTarget.scheduledDate, newDate, reason, weekMondayISO },
        { onSuccess: () => setRescheduleTarget(null) },
      );
    } else {
      rescheduleEnergy.mutate({ assignmentId: rescheduleTarget.id, newDate });
    }
  }

  const reschedulePending = rescheduleTarget?.kind === "workout"
    ? rescheduleWorkout.isPending
    : rescheduleEnergy.isPending;

  return (
    <div className="mx-auto w-full max-w-[480px] font-ui text-agon-tx lg:max-w-none">
      <ProgramHeader />

      {isLoading ? (
        <ProgramSkeleton />
      ) : (
        // Téléphone : une colonne. PC : rail du plan à gauche, semaine à droite.
        <div className="grid grid-cols-1 gap-agon-xl px-agon-lg pb-8 pt-agon-lg lg:grid-cols-[360px_minmax(0,1fr)] lg:items-center lg:px-0">
          <div className="flex flex-col gap-agon-xl">
            {data?.cycle ? (
              <ActivePlanCard meso={data.cycle} />
            ) : unreadable ? null : (
              <EmptyState
                icon={CalendarDays}
                title="Aucun cycle en cours"
                description="Tu n'es dans aucun cycle pour le moment. Ton coach programmera la suite."
              />
            )}
          </div>

          {/* PC (planche AthOrdiAProgramme) : plan et navigation de semaine sur une rangée, jours en dessous. */}
          <section className="flex flex-col gap-[18px] lg:contents">
            <div className="flex items-center gap-agon-md lg:mx-auto lg:w-full lg:max-w-[440px]">
              <button
                type="button"
                aria-label="Semaine précédente"
                className={WEEK_NAV_BTN}
                onClick={() => { haptic(); setWeekOffset(o => o - 1); }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                disabled={weekOffset === 0}
                className={cn("min-w-0 flex-1 bg-transparent p-0 text-center", weekOffset === 0 ? "cursor-default" : "cursor-pointer")}
              >
                <div style={{ ...DISPLAY, fontSize: 15, color: C.tx, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{weekLabel(weekOffset)}</div>
                <div style={{ ...MONO, fontSize: 11, color: C.tx3, marginTop: 2 }}>
                  {unreadable ? "—" : isPlaceholderData ? "Chargement…" : weekRangeLabel(data?.weekDays ?? [])}
                  {!isPlaceholderData && weekDone.planned > 0 && (
                    <> · <span style={{ color: TYPE_COLOR.fait }}>{weekDone.done}</span> / {weekDone.planned} faites</>
                  )}
                  {weekOffset !== 0 && <span style={{ color: C.ac }}> · revenir à aujourd'hui</span>}
                </div>
              </button>
              <button
                type="button"
                aria-label="Semaine suivante"
                className={WEEK_NAV_BTN}
                onClick={() => { haptic(); setWeekOffset(o => o + 1); }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div ref={weekRef} className="flex flex-col gap-[18px] lg:col-span-2">
            {unreadable ? (
              // La navigation reste : une autre semaine peut déjà être en mémoire.
              <ProgramLoadError onRetry={() => void refetch()} busy={isFetching} />
            ) : !data?.weekDays.length ? (
              <div className="rounded-lg border border-agon-brd bg-agon-s1 px-agon-lg py-agon-xl text-center text-agon-sm text-agon-tx3">
                Aucune séance cette semaine
              </div>
            ) : (
              <div className={cn("transition-opacity duration-150", columns ? "grid grid-cols-7 items-stretch gap-2" : "flex flex-col gap-[14px]", isPlaceholderData && "opacity-50")}>
                {data.weekDays.map(day => (
                  <DayRow
                    key={day.date}
                    day={chainView.has(day.date) ? { ...day, sessions: chainView.get(day.date)!.sessions } : day}
                    chainTags={chainView.get(day.date)?.tags}
                    today={today}
                    onSessionPress={handleSessionPress}
                    onReschedule={setRescheduleTarget}
                    onStart={(s) => navigate("/athlete/program/workout/" + s.id, { state: START_NOW })}
                    onTestPress={(id) => setTestPreviewId(id)}
                    freeActivities={freeSessions.filter(f => f.date === day.date && f.sport)}
                    onAddActivity={setActivityDate}
                    onEditActivity={setEditActivity}
                    onAddCompetition={myCoachId ? setCompDate : null}
                    onAddEvent={setEventDate}
                    onBookCoach={bookCoach}
                    appointments={appointmentsOn(appointments, day.date)}
                    viewOnly={viewOnly}
                    dayTheme={dayThemesByDate[day.date] ?? null}
                    dayFiches={fichesByDate.get(day.date)}
                    watch={athleteId ? { day: watchByDate.get(day.date), athleteId, now: watchNow } : undefined}
                    vertical={columns}
                    weekTemplate={templateDayOn(weekTemplate, day.date, today)}
                  />
                ))}
              </div>
            )}

            {/* Cycles précédents : en bas, repliés */}
            {data?.pastCycles && data.pastCycles.length > 0 && (
              <div>
                <button
                  type="button"
                  aria-expanded={showPastCycles}
                  onClick={() => setShowPastCycles((v) => !v)}
                  className="flex h-12 w-full items-center gap-agon-sm bg-transparent px-1 text-left"
                  style={{ fontFamily: "inherit", cursor: "pointer" }}
                >
                  <span style={{ fontSize: 13, color: C.tx2 }}>
                    Cycles précédents <span style={{ ...MONO, color: C.tx3 }}>({data.pastCycles.length})</span>
                  </span>
                  <span style={{ flex: 1 }} />
                  <ChevronRight size={16} color={C.tx3} style={{ transform: showPastCycles ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                </button>
                {showPastCycles && (
                  <div className="flex flex-col gap-agon-sm">
                    {data.pastCycles.map((c) => <PastCycleCard key={c.id} cycle={c} />)}
                  </div>
                )}
              </div>
            )}
            </div>
          </section>
        </div>
      )}

      {/* Workout preview drawer */}
      {workoutPreview && (
        <WorkoutPreviewDrawer
          session={workoutPreview}
          today={today}
          onStart={viewOnly ? undefined : (() => {
            setWorkoutPreview(null);
            navigate("/athlete/program/workout/" + workoutPreview.id, { state: START_NOW, replace: true });
          })}
          onReschedule={() => { setRescheduleTarget(workoutPreview); setWorkoutPreview(null); }}
          onShare={() => { setShareTarget({ kind: "workout", id: workoutPreview.id }); setWorkoutPreview(null); }}
          onClose={() => setWorkoutPreview(null)}
        />
      )}

      {chainMove && (
        <ChainMoveDialog
          title={chainMove.target.sessionName}
          others={chainMove.members.filter((m) => m.id !== chainMove.target.id).map((m) => m.sessionName)}
          toLabel={formatDate(parseISO(chainMove.newDate), "EEEE d MMMM", { locale: frLocale })}
          busy={chainMoveBusy}
          error={chainMoveError}
          onAll={() => void runChainMove(true)}
          onOnly={() => void runChainMove(false)}
          onCancel={() => setChainMove(null)}
        />
      )}

      {shareTarget && <ShareSessionLauncher target={shareTarget} onClose={() => setShareTarget(null)} />}

      {/* Energy preview overlay */}
      {energyPreview && (
        <EnergyPreviewOverlay
          energySessionId={energyPreview.sessionId}
          assignmentId={energyPreview.assignmentId}
          scheduledDate={energyPreview.scheduledDate}
          initialStatus={energyPreview.status}
          today={today}
          athleteId={athleteId ?? ""}
          onClose={() => setEnergyPreview(null)}
          onRescheduleToToday={() => rescheduleEnergyToToday.mutate(energyPreview.assignmentId)}
          onCancel={() => cancelEnergy.mutate(energyPreview.assignmentId)}
        />
      )}

      {/* Reschedule drawer (workout + energy) */}
      {rescheduleTarget && (
        <RescheduleSheet
          sessionName={rescheduleTarget.sessionName}
          scheduledDate={rescheduleTarget.scheduledDate}
          today={today}
          // Semaine de la séance (vue « semaine prochaine » comprise), pas seulement la semaine en cours.
          weekMondayISO={mondayOfDay(rescheduleTarget.scheduledDate, weekMondayISO)}
          typeColor={rescheduleTarget.kind === "workout" ? TYPE_COLOR.muscu : rescheduleTarget.sessionKind === "specifique" ? TYPE_COLOR.hyrox : TYPE_COLOR.energie}
          typeLabel={rescheduleTarget.kind === "workout" ? TYPE_LABEL.muscu : rescheduleTarget.sessionKind === "specifique" ? TYPE_LABEL.hyrox : TYPE_LABEL.energie}
          missed={isMissedWeekSession(rescheduleTarget, today)}
          onDetail={() => { const t = rescheduleTarget; setRescheduleTarget(null); handleSessionPress(t); }}
          onRest={(reason) => restSession.mutate({ t: rescheduleTarget, reason })}
          onConfirm={(d) => handleRescheduleConfirm(d)}
          isPending={reschedulePending || restSession.isPending}
          onClose={() => setRescheduleTarget(null)}
        />
      )}

      {/* Test preview / fill drawer */}
      <TestEntryPage
        testId={testPreviewId}
        athleteId={athleteId ?? ""}
        coachName={athleteCoaches?.referent?.full_name ?? null}
        onClose={() => setTestPreviewId(null)}
      />

      {/* Compétition posée sur un jour par l'athlète */}
      {compDate && myCoachId && (
        <CompetitionFormModal
          athleteId={athleteId ?? ""}
          coachId={myCoachId}
          initialDate={compDate}
          onClose={() => setCompDate(null)}
        />
      )}

      {/* Événement posé sur un jour (soin, rendez-vous…) : jamais une séance */}
      {eventDate && (
        <EventFormPage
          athleteId={athleteId ?? ""}
          coachId={myCoachId}
          coachName={athleteCoaches?.referent?.full_name ?? null}
          initialType="soin"
          initialDate={eventDate}
          onOpenWeekTemplate={() => navigate("/athlete/profil#ma-semaine")}
          onClose={() => setEventDate(null)}
        />
      )}

      {/* Appel avec le coach, ouvert au jour choisi */}
      {bookingPanel}

      {/* Free activity create modal */}
      <FreeActivityModal
        date={activityDate}
        onClose={() => setActivityDate(null)}
        onSave={(session) => setFreeSessions((prev) => [...prev, session])}
      />

      {/* Free activity edit modal */}
      <FreeActivityModal
        date={editActivity?.date ?? null}
        existing={editActivity}
        onClose={() => setEditActivity(null)}
        onSave={(session) => setFreeSessions((prev) => prev.map((f) => f.id === session.id ? session : f))}
        onDelete={(id) => setFreeSessions((prev) => prev.filter((f) => f.id !== id))}
      />
    </div>
  );
}

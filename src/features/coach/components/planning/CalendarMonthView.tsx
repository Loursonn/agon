import { eventStatusInput, isDoneStatus, isUnansweredStatus, sessionDisplayStatus } from "@/lib/sessionStatus";
import { STALE_MS } from "@/lib/queryCache";
import { chainMoveBlocker, moveErrorMessage } from "@/lib/moveErrorMessage";
import { useState, useCallback, useMemo, useEffect } from "react";
import { format, addMonths, subMonths, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, isSameMonth, isSameDay, eachDayOfInterval, parseISO, differenceInCalendarWeeks } from "date-fns";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cycleKeys, listAthleteCycles } from "@/api/cycles";
import type { BlockConfig, Session, WellnessData } from "@/features/shared/types/athlete";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Dumbbell, Zap, FlaskConical, Ruler } from "lucide-react";
import { DndContext, DragOverlay, PointerSensor, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { WeekView } from "@/features/coach/components/retours/WeekView";
import type { DayItem } from "@/features/coach/components/retours/DayColumn";
import { AvailabilityButton } from "@/features/shared/components/availability/AvailabilityButton";
import { WeekDayBadge } from "@/features/shared/components/availability/WeekDayBadge";
import { useWeekDays } from "@/features/shared/hooks/useWeekDays";
import { templateDayOn, unavailableNotice } from "@/lib/weekTemplate";
import { localIsoDay } from "@shared/domain/dates";
import { toast } from "sonner";
import { DayEventBanners } from "./calendar/DayEventBanners";
import { dayBannerEvents } from "./calendar/dayBannerEvents";
import type { WeeklyRetourData } from "@/features/shared/types/retours.types";
import { RetoursDragItem, RetoursDropDay } from "./calendar/RetoursDnd";
import { C, alpha } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { WeekLoadPanel } from "@/features/coach/components/load/WeekLoadPanel";
import { useUnifiedCalendar, useAssignWorkout, useRescheduleWorkout, useCreateTestSession, useRescheduleTestSession, toCalEvent, usePendingDeleteIds } from "@/features/shared/hooks/useUnifiedCalendar";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useEnergySessions } from "@/features/shared/hooks/useEnergySessions";
import { useAssignEnergySession, useUpdateEnergyAssignment } from "@/features/shared/hooks/useEnergyAssignments";
import { useTestDefinitions } from "@/features/shared/hooks/tests/useTestDefinitions";
import { isPickableTest } from "@/features/shared/types/tests";
import { useDayThemesRange } from "@/features/shared/hooks/useDayThemes";
import { indexDayThemesByDate } from "@/lib/dayTheme";
import { DayDetailsDrawer } from "./DayDetailsDrawer";
import { PlanningSessionPreview } from "./PlanningSessionPreview";
import { opensInPreview } from "@/lib/sessionEditScope";
import { groupScheduleByDate, useDocSchedule } from "@/features/shared/hooks/fiches/useDocSchedule";
import { FicheViewerHost } from "@/features/shared/components/fiches/FicheViewerHost";
import { useAthleteAppointments } from "@/features/shared/hooks/useAppointments";
import { appointmentsOn } from "@/lib/appointments";
import { DayAppointments } from "@/features/coach/components/appointments/DayAppointments";
import { QuickAddDialog } from "./QuickAddDialog";
import { BiometryLevelsDialog } from "./day-details/BiometryLevelsDialog";
import { buildProjectionCoverage, isProjectionCovered } from "@/lib/planningProjection";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { watchCardsOfDay } from "@/lib/planningCard";
import { useOpenLinkedActivity } from "@/features/coach/hooks/useOpenLinkedActivity";
import { DOW_LABELS, TEST_COLOR, BIO_COLOR, BIO_BANK_ID, BIO_TITLE, TYPE_COLOR, BankItemType } from "./calendar/calendarConstants";
import { findCurrentCycleId, dayCollisionDetection } from "./calendar/calendarUtils";
import { DroppableDay } from "./calendar/DroppableDay";
import { PlanningBank } from "./calendar/PlanningBank";
import { VcTestDrawer } from "@/features/coach/components/tests/VcTestDrawer";
import type { VcPlanMode } from "@/lib/vcTestPlan";
import { PlanningBankBand } from "./calendar/PlanningBankBand";
import { PlanningBlock } from "@/features/coach/components/retours/PlanningBlock";
import { wellnessView } from "@/lib/wellness";

/** Planning › Semaine : la banque « Programmer » et les 7 jours dans un même bloc (chantier ergonomie 17/12). */
function WeekProgramBlock({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <PlanningBlock collapsible title="Programme de la semaine" hint="Glisse une séance de la banque sur un jour, ou clique sur une séance pour la modifier">
      <div className="flex flex-col gap-3">{children}</div>
    </PlanningBlock>
  );
}
import { useActiveChainsByDay, useFollowChainMove, useSessionChainsRange } from "@/features/shared/hooks/useSessionChains";
import { chainSlotsByKey, orderWithChains, type ActiveChain } from "@shared/domain/sessionChains";
import { calEventChainKey } from "@/lib/sessionChainKeys";
import { ChainMoveDialog } from "@/features/shared/components/ChainMoveDialog";

const WEEK_NAV = "flex size-9 cursor-pointer items-center justify-center rounded-[10px] border border-agon-brd-l bg-transparent text-agon-tx2";
const MONTH_NAV = "flex size-9 cursor-pointer items-center justify-center rounded-[4px] border border-agon-brd-l bg-transparent text-agon-tx3";
const FIELD = "rounded-[6px] border bg-agon-s2 px-[7px] py-[3px] text-[11px]";

// ── CalendarMonthView ─────────────────────────────────────────────────────────

interface CalendarMonthViewProps {
  athleteId: string;
  coachId: string;
  sessions?: Session[]; // legacy — kept for projected events fallback only
  blockConfig?: BlockConfig;
  setBlockConfig?: (fn: (prev: BlockConfig) => BlockConfig) => void;
  exos?: Record<string, unknown[]>;
  sets?: Record<string, unknown[]>;
  completedSessions?: Record<number, string[]>;
  currentWeek?: number;
  wellnessHistory?: Record<string, WellnessData>;
  nutritionLog?: Record<string, unknown>;
  /** "week" : semaine pleine largeur, banque en bandeau, charge dessous (P24). */
  layout?: "month" | "week";
  /** Calendrier unique (ergo 16/12) : date pilotée par la page qui l'affiche (Suivi › Retours). */
  anchor?: Date;
  onAnchorChange?: (d: Date) => void;
  /** Sans sa propre barre « ‹ semaine › » : la page hôte a déjà la sienne. */
  hideNav?: boolean;
  /** Semaine : cases jour du Suivi (wellness, montre, Lier/Délier), glissables. */
  retoursWeek?: { data: WeeklyRetourData; prev?: WeeklyRetourData | null };
}

export function CalendarMonthView({
  athleteId,
  coachId,
  sessions,
  blockConfig,
  setBlockConfig,
  exos,
  sets,
  completedSessions = {},
  currentWeek = 1,
  wellnessHistory,
  nutritionLog,
  layout = "month",
  anchor,
  onAnchorChange,
  hideNav = false,
  retoursWeek,
}: CalendarMonthViewProps) {
  const isWeek = layout === "week";
  const [monthState, setMonthState]         = useState(new Date());
  const [weekStartState, setWeekStartState] = useState(() => startOfWeek(new Date(), { weekStartsOn: 1 }));
  // Piloté par la page hôte (`anchor`) ou autonome (état interne).
  const month     = anchor ? startOfMonth(anchor) : monthState;
  const weekStart = anchor ? startOfWeek(anchor, { weekStartsOn: 1 }) : weekStartState;
  const setMonth = useCallback((fn: (m: Date) => Date) => {
    if (onAnchorChange) onAnchorChange(fn(month)); else setMonthState(fn);
  }, [onAnchorChange, month]);
  const setWeekStart = useCallback((fn: (w: Date) => Date) => {
    if (onAnchorChange) onAnchorChange(fn(weekStart)); else setWeekStartState(fn);
  }, [onAnchorChange, weekStart]);
  const [drawerDay, setDrawerDay]       = useState<Date | null>(null);
  const [drawerInitialEvent, setDrawerInitialEvent] = useState<CalEvent | null>(null);
  const [previewEvent, setPreviewEvent] = useState<CalEvent | null>(null);
  const [quickAddDay, setQuickAddDay]   = useState<Date | null>(null);
  const { data: appointments = [] } = useAthleteAppointments(athleteId);
  const [vcPlan, setVcPlan]             = useState<VcPlanMode | null>(null);
  const [pendingBioDate, setPendingBioDate] = useState<string | null>(null);
  const [activeDragId, setActiveDragId]     = useState<string | null>(null);
  const [activeDragEvent, setActiveDragEvent] = useState<CalEvent | null>(null);

  const { monthRange, gridStartDate, gridEndDate } = useMemo(() => {
    const monthStart = startOfMonth(month);
    const monthEnd   = endOfMonth(month);
    const gs = isWeek ? weekStart : startOfWeek(monthStart, { weekStartsOn: 1 });
    const ge = isWeek ? addDays(weekStart, 6) : endOfWeek(monthEnd,   { weekStartsOn: 1 });
    return {
      monthRange:   { start: format(gs, "yyyy-MM-dd"), end: format(ge, "yyyy-MM-dd") },
      gridStartDate: gs,
      gridEndDate:   ge,
    };
  }, [month, isWeek, weekStart]);

  const qc = useQueryClient();
  const { data: rawEvents = [], isLoading } = useUnifiedCalendar(athleteId, monthRange);
  // Montre (P34) : séances rattachées et activités libres du mois affiché.
  const { data: watchMonth } = usePlannedVsDone(athleteId, monthRange.start, monthRange.end);
  const watchByDate = useMemo(() => {
    const now = Date.now();
    return new Map((watchMonth ?? []).map((d) => [d.date, watchCardsOfDay(d, now)]));
  }, [watchMonth]);
  // Un seul appel pour toute la grille, indexé par date : la case ne requête pas.
  const { data: dayThemeRows = [] } = useDayThemesRange(athleteId, monthRange.start, monthRange.end);
  const dayThemesByDate = useMemo(() => indexDayThemesByDate(dayThemeRows), [dayThemeRows]);
  // Semaine type de l'athlète : disponibilité de chaque jour, à partir de la semaine en cours.
  const { data: weekTemplate } = useWeekDays(athleteId);
  const templateOn = useCallback((d: string) => templateDayOn(weekTemplate, d, localIsoDay()), [weekTemplate]);
  // Programmer un jour indisponible reste possible : le coach est prévenu.
  const warnIfUnavailable = useCallback((d: string) => {
    const notice = unavailableNotice(templateOn(d));
    if (notice) toast.warning(notice);
  }, [templateOn]);
  const { data: scheduledDocs = [] } = useDocSchedule(athleteId, monthRange);
  const fichesByDate = useMemo(() => groupScheduleByDate(scheduledDocs), [scheduledDocs]);
  const realEvents = useMemo(() => rawEvents.map(toCalEvent), [rawEvents]);
  const { mutate: assignWorkout }       = useAssignWorkout();
  const { mutate: reschedule, mutateAsync: rescheduleAsync } = useRescheduleWorkout();
  const { data: progSessions = [] }     = useProgrammation(athleteId);
  // Séances archivées : plus proposées au glisser-déposer ni à l'ajout rapide
  const pickableProg = useMemo(() => progSessions.filter((s) => !s.archived_at), [progSessions]);
  const pendingDeleteIds = usePendingDeleteIds();
  const { data: energySessions = [] }   = useEnergySessions({ created_by: coachId });
  const { mutate: assignEnergy }        = useAssignEnergySession();
  const { mutate: rescheduleEnergy, mutateAsync: rescheduleEnergyAsync } = useUpdateEnergyAssignment();
  const { data: testDefinitions = [] }  = useTestDefinitions(coachId);
  const pickableTests = useMemo(() => testDefinitions.filter(isPickableTest), [testDefinitions]);
  const { mutate: createTestSession }   = useCreateTestSession();
  const { mutate: rescheduleTest }      = useRescheduleTestSession();

  // ── Fetch all cycles for athlete (to link blockConfig to a Frise cycle) ──
  const { data: allCycles = [] } = useQuery({
    queryKey: cycleKeys.athleteCycles(athleteId),
    enabled: !!athleteId,
    staleTime: STALE_MS,
    // Tous les cycles portant directement l'athlète (autonomes OU rattachés à un
    // méso avec athlete_id renseigné — cycles de l'assistant) + ceux de ses mésos.
    queryFn: () => listAthleteCycles(athleteId),
  });

  // ── Frise est maître : sync blockConfig depuis le cycle actif ────────────
  // Priorité : dernier cycle resizé/déplacé dans Frise > cycleId stocké > auto-détection (aujourd'hui)
  useEffect(() => {
    if (!allCycles.length || !setBlockConfig) return;
    const lastResizedId = qc.getQueryData<string>(cycleKeys.activeCycleId(athleteId));
    const targetId = lastResizedId ?? blockConfig?.cycleId ?? findCurrentCycleId(allCycles);
    if (!targetId) return;
    const cycle = allCycles.find(c => c.id === targetId);
    if (!cycle) return;
    const newStart = cycle.start_date;
    const newWeeks = Math.max(1,
      differenceInCalendarWeeks(parseISO(cycle.end_date), parseISO(cycle.start_date), { weekStartsOn: 1 }) + 1
    );
    if (blockConfig?.cycleId === targetId && blockConfig.startDate === newStart && blockConfig.totalWeeks === newWeeks) return;
    setBlockConfig(prev => ({ ...prev, cycleId: targetId, startDate: newStart, totalWeeks: newWeeks, blockName: cycle.name }));
  }, [allCycles]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Enrich realEvents: le statut vient des vrais workout_logs (source de vérité).
  // On NE dérive PLUS la complétion de completedSessions (carte par semaine, globale,
  // non scopée au cycle) : elle marquait des séances futures/non faites comme validées.
  // Une séance n'est "réalisée" que si son log DB l'est. Une séance planifiée passée
  // (non loggée) est affichée "manquée".
  const enrichedRealEvents = useMemo(() => {
    const todayStr = format(new Date(), "yyyy-MM-dd");
    return realEvents.map(e => {
      if (e.type !== "workout") return e;
      if (e.status === "skipped" || e.status === "completed") return e;
      if (e.status === "planned" && e.date < todayStr) return { ...e, status: "missed" };
      return e;
    });
  }, [realEvents]);

  // ── Project ProgSessions onto calendar dates (recurring sessions with day_of_week) ──
  const projectedEvents = useMemo<CalEvent[]>(() => {
    if (!blockConfig?.startDate || !progSessions.length) return [];

    // Snap to Monday of the week containing startDate
    const blockStart = startOfWeek(parseISO(blockConfig.startDate), { weekStartsOn: 1 });

    const activeCyc = allCycles.find((c) => c.id === blockConfig?.cycleId)
      ?? [...allCycles].sort((a, b) => b.end_date.localeCompare(a.end_date))[0];

    // Occurrences déjà couvertes par un vrai log (même date, même semaine
    // d'origine ou même n° d'occurrence) : workout_logs est la source de vérité,
    // une séance déplacée par l'athlète ne doit pas réapparaître à l'ancienne date.
    const coverage = buildProjectionCoverage(
      enrichedRealEvents
        .filter((e) => e.type === "workout")
        .map((e) => ({
          session_id:              e.raw?.session_id as string | undefined,
          scheduled_date:          e.date,
          original_scheduled_date: e.raw?.original_scheduled_date as string | null | undefined,
          // N° d'occurrence comparable seulement à l'intérieur du cycle affiché
          week_number: activeCyc && e.date >= activeCyc.start_date && e.date <= activeCyc.end_date
            ? (e.raw?.week_number as number | null | undefined)
            : null,
        })),
    );

    const out: CalEvent[] = [];
    const todayStr = format(new Date(), "yyyy-MM-dd");
    // Only project recurring sessions that have a day_of_week
    // Une séance archivée n'est plus projetée
    const recurring = progSessions.filter(
      (s) => s.recurrence === "weekly" && s.day_of_week != null && !s.archived_at
    );
    for (let w = 0; w < (blockConfig.totalWeeks ?? 8); w++) {
      for (const sess of recurring) {
        const dow = sess.day_of_week as number;
        const d   = addDays(blockStart, w * 7 + dow);
        if (d < gridStartDate || d > gridEndDate) continue;

        const dateStr = format(d, "yyyy-MM-dd");
        if (activeCyc && (dateStr < activeCyc.start_date || dateStr > activeCyc.end_date)) continue;
        const weekNum = w + 1;
        // Jour passé sans séance concrète : elle n'a jamais été posée, ce n'est
        // pas une séance « manquée » (ex. séance créée en cours de cycle).
        if (dateStr < todayStr) continue;
        if (isProjectionCovered(coverage, sess.id, dateStr, weekNum)) continue;

        out.push({
          id:     `block-${sess.id}-w${weekNum}`,
          title:  sess.name,
          date:   dateStr,
          type:   "workout",
          status: "planned",
          raw:    { session_id: sess.id, source: "block_plan", week: weekNum },
        });
      }
    }
    return out;
  }, [blockConfig, progSessions, gridStartDate, gridEndDate, enrichedRealEvents, allCycles]);

  const events = useMemo(
    () => [...enrichedRealEvents.filter(e => e.status !== "skipped"), ...projectedEvents],
    [enrichedRealEvents, projectedEvents],
  );

  // Séance liée à une activité de montre : le clic ouvre l'activité réalisée.
  const openLinked = useOpenLinkedActivity(athleteId, "Planning");
  const handleEventClick = useCallback((day: Date, event: CalEvent) => {
    if (openLinked(event, { cards: watchByDate.get(format(day, "yyyy-MM-dd")) })) return;
    // Séance (muscu, énergie, HYROX) : aperçu centré, sans le panneau du jour.
    if (opensInPreview(event)) { setPreviewEvent(event); return; }
    setDrawerDay(day);
    setDrawerInitialEvent(event.type === "free_activity" ? event : null);
  }, [openLinked, watchByDate]);

  // Sensors : require 8px of movement before drag starts (prevent accidental drags)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  // Build calendar grid — includes days from adjacent months to complete the ISO weeks
  const gridDays = eachDayOfInterval({ start: gridStartDate, end: gridEndDate });

  // Vue Semaine : « Semaine 2 » dans le bloc en cours, sinon numéro de semaine de l'année.
  const blockWeek = blockConfig?.startDate
    ? differenceInCalendarWeeks(weekStart, parseISO(blockConfig.startDate), { weekStartsOn: 1 }) + 1
    : null;
  const weekTitle = blockWeek != null && blockWeek >= 1 && blockWeek <= (blockConfig?.totalWeeks ?? 0)
    ? `Semaine ${blockWeek}`
    : `Semaine ${format(weekStart, "I")}`;
  const weekEnd = addDays(weekStart, 6);
  const weekRangeLabel = isSameMonth(weekStart, weekEnd)
    ? `${format(weekStart, "d")} → ${format(weekEnd, "d MMM", { locale: fr })}`
    : `${format(weekStart, "d MMM", { locale: fr })} → ${format(weekEnd, "d MMM", { locale: fr })}`;

  // Group events by date
  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const eventsByDate = useMemo(() => events.reduce<Record<string, CalEvent[]>>((acc, ev) => {
    (acc[ev.date] ??= []).push(ev);
    return acc;
  }, {}), [events]);

  // Séances enchaînées de la grille (une lecture), actives selon les séances présentes.
  const { data: chainRows } = useSessionChainsRange(athleteId, monthRange.start, monthRange.end);
  const chainsByDay = useActiveChainsByDay(chainRows, eventsByDate);
  const chainOf = useCallback((ev: CalEvent): ActiveChain | undefined => {
    const k = calEventChainKey(ev);
    return k ? chainSlotsByKey(chainsByDay.get(ev.date) ?? []).get(k)?.chain : undefined;
  }, [chainsByDay]);
  const cycleEndOf = useCallback((day: string) =>
    allCycles.find((c) => day >= c.start_date && day <= c.end_date)?.end_date ?? null, [allCycles]);

  // Glisser une séance enchaînée : on demande si les autres suivent.
  const [pendingMove, setPendingMove] = useState<{ event: CalEvent; to: string; chain: ActiveChain } | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);
  const followChain = useFollowChainMove(athleteId);
  const moveOne = useCallback((ev: CalEvent, to: string) =>
    ev.type === "energy"
      ? rescheduleEnergyAsync({ id: ev.id, athleteId, scheduled_date: to })
      : rescheduleAsync({ event: ev, newDate: to, athleteId, coachId }),
  [rescheduleEnergyAsync, rescheduleAsync, athleteId, coachId]);
  const runPendingMove = useCallback(async (all: boolean) => {
    if (!pendingMove) return;
    const { event, to, chain } = pendingMove;
    setMoveBusy(true); setMoveError(null);
    try {
      if (all) {
        const members = chain.keys.map((k) => (eventsByDate[event.date] ?? []).find((e) => calEventChainKey(e) === k)).filter((e): e is CalEvent => !!e);
        const blocker = chainMoveBlocker(members.map((m) => ({ name: m.title, status: m.status })));
        if (blocker) { setMoveError(blocker); return; }
        for (const m of members) await moveOne(m, to);
        await followChain.mutateAsync({ chainId: chain.id, day: to });
      } else {
        await moveOne(event, to);
        await followChain.mutateAsync({ chainId: chain.id, detachKey: calEventChainKey(event)! });
      }
      setPendingMove(null);
      warnIfUnavailable(to);
    } catch (e) {
      setMoveError(moveErrorMessage(e));
    } finally {
      setMoveBusy(false);
    }
  }, [pendingMove, eventsByDate, moveOne, followChain, warnIfUnavailable]);

  const handleDragStart = useCallback((e: DragStartEvent) => {
    const data = e.active.data.current as Record<string, unknown> | undefined;
    if (data?.type === "calendar_event") {
      setActiveDragEvent(data.event as CalEvent);
      setActiveDragId(null);
    } else {
      setActiveDragId(String(e.active.id));
      setActiveDragEvent(null);
    }
  }, []);

  const handleDragEnd = useCallback(
    (e: DragEndEvent) => {
      const { active, over } = e;
      setActiveDragId(null);
      setActiveDragEvent(null);
      if (!over) return;

      const dateStr = String(over.id); // "yyyy-MM-dd"
      const data    = active.data.current as Record<string, unknown> | undefined;

      // ── Reschedule existing calendar event ────────────────────────────────
      if (data?.type === "calendar_event") {
        const event = data.event as CalEvent;
        if (event.date === dateStr) return;
        const chain = chainOf(event);
        if (chain) { setMoveError(null); setPendingMove({ event, to: dateStr, chain }); return; }

        if (event.type === "energy") {
          rescheduleEnergy({ id: event.id, athleteId, scheduled_date: dateStr });
        } else if (event.type === "test") {
          rescheduleTest({ id: event.id, date: dateStr, athleteId });
        } else {
          reschedule({ event, newDate: dateStr, athleteId, coachId });
        }
        warnIfUnavailable(dateStr);
        return;
      }

      // ── Bank drag → assign ─────────────────────────────────────────────────
      const sess = active.data.current as { id: string; name?: string; label?: string; sessionType?: BankItemType };
      if (!sess) return;
      // Biométrie : la date se confirme dans une fenêtre, rien n'est encore posé.
      if (sess.sessionType !== "biometric") warnIfUnavailable(dateStr);

      if (sess.sessionType === "energy" || sess.sessionType === "specifique") {
        assignEnergy({
          energy_session_id: sess.id,
          athlete_id: athleteId,
          coach_id: coachId,
          scheduled_date: dateStr,
          status: "planned",
        });
      } else if (sess.sessionType === "test") {
        createTestSession({
          athleteId,
          coachId,
          title: sess.name ?? "Test",
          type:  "musculation",
          date:  dateStr,
        });
      } else if (sess.sessionType === "biometric") {
        // Choix du type de biométrie avant de la poser (classique + niveaux).
        setPendingBioDate(dateStr);
      } else {
        assignWorkout({
          sessionId: sess.id,
          sessionName: sess.name ?? sess.label ?? "Séance",
          athleteId,
          coachId,
          date: dateStr,
        });
      }
    },
    [assignWorkout, assignEnergy, createTestSession, reschedule, rescheduleEnergy, rescheduleTest, athleteId, coachId, chainOf, warnIfUnavailable],
  );

  const activeDragSession = activeDragId
    ? (progSessions.find((s) => s.id === activeDragId)
        ?? energySessions.find((s) => s.id === activeDragId)
        ?? testDefinitions.find((s) => s.id === activeDragId)
        ?? (activeDragId === BIO_BANK_ID ? { id: BIO_BANK_ID, name: BIO_TITLE } : null))
    : null;
  const activeDragIsEnergy = activeDragId ? energySessions.some((s) => s.id === activeDragId) : false;
  const activeDragIsTest   = activeDragId ? testDefinitions.some((s) => s.id === activeDragId) : false;
  const activeDragIsBio    = activeDragId === BIO_BANK_ID;
  const dragColor = activeDragIsEnergy ? C.b : activeDragIsTest ? TEST_COLOR : activeDragIsBio ? BIO_COLOR : C.ac;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={dayCollisionDetection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex flex-col gap-3">
          {athleteId && <AvailabilityButton athleteId={athleteId} className="self-end" />}

          {hideNav ? null : isWeek ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <button type="button" aria-label="Semaine précédente" onClick={() => setWeekStart((w) => addDays(w, -7))} className={WEEK_NAV}>
                <ChevronLeft size={18} />
              </button>
              <div className="flex min-w-0 items-baseline gap-2.5">
                <span className="agon-display text-[22px] tracking-[0.06em] text-agon-tx">{weekTitle}</span>
                <span className="agon-mono text-[12px] text-agon-tx2">{weekRangeLabel}</span>
              </div>
              <button type="button" aria-label="Semaine suivante" onClick={() => setWeekStart((w) => addDays(w, 7))} className={WEEK_NAV}>
                <ChevronRight size={18} />
              </button>
              {!isSameDay(weekStart, startOfWeek(new Date(), { weekStartsOn: 1 })) && (
                <button type="button" onClick={() => setWeekStart(() => startOfWeek(new Date(), { weekStartsOn: 1 }))} className="h-8 cursor-pointer rounded-[10px] border border-agon-brd-l bg-transparent px-3 text-[12px] text-agon-tx2">
                  Cette semaine
                </button>
              )}
              <div className="ml-auto flex flex-wrap gap-3">
                {[
                  { label: "Musculation", dot: "bg-agon-accent" },
                  { label: "Énergie", dot: "bg-agon-info" },
                  { label: "Spécifique", dot: "bg-agon-type-hyrox" },
                  { label: "Test", dot: "bg-agon-type-test" },
                  { label: "Compétition", dot: "bg-agon-erreur" },
                ].map(({ label, dot }) => (
                  <span key={label} className="inline-flex items-center gap-[5px] text-[11.5px] text-agon-tx3">
                    <span className={cn("size-2 rounded-[2px]", dot)} />{label}
                  </span>
                ))}
              </div>
            </div>
          ) : (
          <>
          {/* Month navigation — pleine largeur */}
          <div className="flex items-center justify-between">
            <button onClick={() => setMonth((m) => subMonths(m, 1))} className={MONTH_NAV}>
              <ChevronLeft size={18} />
            </button>

            <div className="text-center">
              <div className="text-[16px] font-extrabold capitalize text-agon-tx">
                {format(month, "MMMM yyyy", { locale: fr })}
              </div>
              <div className="mt-1 flex flex-wrap justify-center gap-2.5">
                {[
                  { label: "Séance",  dot: "bg-agon-accent" },
                  { label: "Énergie", dot: "bg-agon-info" },
                  { label: "Test",    dot: "bg-agon-type-test" },
                  { label: "Compét",  dot: "bg-agon-erreur" },
                ].map(({ label, dot }) => (
                  <div key={label} className="flex items-center gap-1">
                    <div className={cn("size-2 rounded-[2px]", dot)} />
                    <span className="text-[9px] text-agon-tx3">{label}</span>
                  </div>
                ))}
              </div>
            </div>

            <button onClick={() => setMonth((m) => addMonths(m, 1))} className={MONTH_NAV}>
              <ChevronRight size={18} />
            </button>
          </div>

          </>
          )}

          {/* Block-program start-date prompt / legend (pas en semaine : le cycle se gère dans Programmation) */}
          {/* Planning › Mois : sans la barre de cycle (chantier ergonomie 17/12), elle reste ailleurs */}
          {blockConfig && !isWeek && !hideNav && (
            <div className="flex flex-wrap items-center gap-2.5 rounded-[4px] border border-agon-brd bg-agon-s1 px-3.5 py-2 text-[11px]">
              <span className="font-semibold text-agon-tx3">Cycle :</span>
              {/* Cycle selector — links month view to a Frise cycle so resize auto-syncs dates */}
              <select
                value={blockConfig.cycleId ?? ""}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) {
                    setBlockConfig?.((prev) => ({ ...prev, cycleId: undefined }));
                    return;
                  }
                  const cycle = allCycles.find(c => c.id === id);
                  if (!cycle || !setBlockConfig) return;
                  const weeks = Math.max(1,
                    differenceInCalendarWeeks(parseISO(cycle.end_date), parseISO(cycle.start_date), { weekStartsOn: 1 }) + 1
                  );
                  setBlockConfig(prev => ({
                    ...prev,
                    cycleId: id,
                    startDate: cycle.start_date,
                    totalWeeks: weeks,
                    blockName: cycle.name,
                  }));
                }}
                className={cn(FIELD, "max-w-[200px] text-agon-tx", blockConfig.cycleId ? "border-agon-accent/50" : "border-agon-brd-l")}
              >
                <option value="">— lier à un cycle —</option>
                {allCycles.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.start_date.slice(5)} → {c.end_date.slice(5)})
                  </option>
                ))}
              </select>
              {blockConfig.cycleId && (
                <span className="text-[10px] font-semibold text-agon-accent">lié</span>
              )}
              <span className="text-agon-tx3">·</span>
              <label className="flex items-center gap-1.5 text-agon-tx3">
                Début :
                <input
                  type="date"
                  value={blockConfig.startDate ?? ""}
                  onChange={(e) =>
                    setBlockConfig?.((prev) => ({ ...prev, startDate: e.target.value || null, cycleId: undefined }))
                  }
                  className={cn(FIELD, blockConfig.startDate ? "border-agon-brd-l text-agon-tx" : "border-agon-alerte/[0.376] text-agon-alerte")}
                />
              </label>
              {blockConfig.startDate && projectedEvents.length === 0 && (
                <span className="text-[10px] text-agon-tx3">
                  (aucune séance dans ce mois)
                </span>
              )}
              {projectedEvents.length > 0 && (
                <span className="text-[10px] text-agon-tx3">
                  — <span className="italic">prévu</span> = séances du programme
                </span>
              )}
            </div>
          )}

          <WeekProgramBlock on={isWeek && !!retoursWeek}>
          {isWeek && (
            <PlanningBankBand
              onPlanVcTests={setVcPlan}
              embedded={!!retoursWeek}
              sessions={pickableProg}
              energySessions={energySessions}
              testDefinitions={pickableTests}
              activeDragId={activeDragId}
            />
          )}

          {/* ── Rangée : calendrier + banque (alignés en haut) ── */}
          <div className="flex items-start gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-3">

          {/* Grid */}
          <div className={isWeek ? undefined : "overflow-hidden rounded-[6px] border border-agon-brd bg-agon-s1"}>
            {/* DOW header */}
            {!isWeek && <div className="grid grid-cols-7">
              {DOW_LABELS.map((d) => (
                <div
                  key={d}
                  className="border-b border-agon-brd py-2 text-center text-[10px] font-bold uppercase tracking-[0.4px] text-agon-tx3"
                >
                  {d}
                </div>
              ))}
            </div>}

            {/* Day cells */}
            {isWeek && retoursWeek ? (
              <WeekView
                weekData={retoursWeek.data}
                prevWeekData={retoursWeek.prev}
                athleteId={athleteId}
                dayThemesByDate={dayThemesByDate}
                onDayClick={(d) => { setDrawerDay(parseISO(d)); setDrawerInitialEvent(null); }}
                onAddSession={(d) => setQuickAddDay(parseISO(d))}
                renderDayTop={(d) => (
                  <>
                    <WeekDayBadge day={templateOn(d)} />
                    <DayEventBanners
                      events={dayBannerEvents(eventsByDate[d])}
                      onOpen={(ev) => handleEventClick(parseISO(d), ev)}
                    />
                    <DayAppointments list={appointmentsOn(appointments, d)} variant="column" />
                  </>
                )}
                wrapDay={(d, node) => <RetoursDropDay key={d} date={d}>{node}</RetoursDropDay>}
                renderItem={(kind, id, node) => {
                  if (pendingDeleteIds.has(id)) return null;
                  const ev = eventsById.get(id);
                  if (!ev) return node;
                  // Séance d'énergie pas encore faite : même aperçu que la muscu, avec « Modifier la séance »
                  // (avant, la carte de la semaine ne montrait que le prévu). Les boutons de la carte gardent leur clic.
                  const editEnergy = kind === "energy" && ev.status !== "completed" && opensInPreview(ev);
                  return (
                    <RetoursDragItem key={id} event={ev} athleteId={athleteId} coachId={coachId}>
                      {editEnergy ? (
                        <div
                          className="cursor-pointer"
                          onClickCapture={(e) => {
                            if ((e.target as HTMLElement).closest("button, a")) return;
                            e.stopPropagation();
                            setPreviewEvent(ev);
                          }}
                        >{node}</div>
                      ) : node}
                    </RetoursDragItem>
                  );
                }}
                arrangeItems={(items) => {
                  // Séances d'un enchaînement : un seul cadre pointillé « Enchaînement », séances dans l'ordre
                  // (même repère qu'en Mois). Les autres gardent leur place.
                  const shown = items.filter((it) => it.node != null);
                  const date = shown.map((it) => eventsById.get(it.id)?.date).find(Boolean);
                  const chains = date ? chainsByDay.get(date) ?? [] : [];
                  if (chains.length === 0) return shown.map((it) => it.node);
                  const keyOf = (it: DayItem) => {
                    const ev = eventsById.get(it.id);
                    return (ev && calEventChainKey(ev)) ?? `x:${it.id}`;
                  };
                  const slots = chainSlotsByKey(chains);
                  const ordered = orderWithChains(shown, keyOf, chains);
                  const out: React.ReactNode[] = [];
                  for (let i = 0; i < ordered.length; i++) {
                    const slot = slots.get(keyOf(ordered[i]));
                    if (!slot) { out.push(ordered[i].node); continue; }
                    const group: DayItem[] = [];
                    while (i < ordered.length && slots.get(keyOf(ordered[i]))?.chain.id === slot.chain.id) group.push(ordered[i++]);
                    i--;
                    out.push(
                      <div
                        key={`chain-${slot.chain.id}`}
                        title={slot.chain.items[0]?.warmup ? "Enchaînement : la première séance sert d'échauffement" : "Enchaînement : séances à faire dans cet ordre"}
                        className="flex min-w-0 flex-col gap-1.5 rounded-[12px] border border-dashed border-agon-brd-l p-1.5"
                      >
                        <span className="truncate px-0.5 font-mono text-[11px] uppercase tracking-[0.04em] text-agon-tx2">
                          Enchaînement
                        </span>
                        {group.map((it) => {
                          const s2 = slots.get(keyOf(it))!;
                          return (
                            <div key={it.id} className="flex min-w-0 flex-col gap-1">
                              {s2.position > 1 && s2.item.restBeforeMin ? (
                                <span className="px-0.5 font-mono text-[11px] text-agon-tx3">Récup {s2.item.restBeforeMin} min</span>
                              ) : null}
                              {it.node}
                              {s2.position === 1 && s2.item.warmup ? (
                                <span className="truncate px-0.5 text-[11px] text-agon-tx2">Échauffement</span>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>,
                    );
                  }
                  return out;
                }}
              />
            ) : isLoading ? (
              <div className="p-10 text-center">
                <div className="mx-auto size-6 animate-[spin_0.7s_linear_infinite] rounded-full border-2 border-agon-brd-l border-t-agon-accent" />
              </div>
            ) : (
              <div className={cn("grid grid-cols-7", isWeek ? "gap-2 p-0" : "gap-0.5 p-0.5")}>
                {gridDays.map((day) => {
                  const dateStr = format(day, "yyyy-MM-dd");
                  const wKey = dateStr.replace(/-/g, "");
                  const wDay = wellnessHistory?.[wKey] ?? wellnessHistory?.[dateStr];
                  const wLogged = !!wDay;
                  const nLogged = !!(nutritionLog?.[dateStr] ?? nutritionLog?.[wKey]);
                  return (
                    <DroppableDay
                      key={dateStr}
                      date={day}
                      events={(eventsByDate[dateStr] ?? []).filter((e) => !pendingDeleteIds.has(e.id))}
                      isCurrentMonth={isWeek || isSameMonth(day, month)}
                      tall={isWeek}
                      isActive={!!(drawerDay && isSameDay(day, drawerDay))}
                      onClick={() => { setDrawerDay(day); setDrawerInitialEvent(null); }}
                      onEventClick={(ev) => handleEventClick(day, ev)}
                      athleteId={athleteId}
                      coachId={coachId}
                      wellnessLogged={wLogged}
                      nutritionLogged={nLogged}
                      painNote={wDay ? wellnessView(wDay).injuryNote : null}
                      dayTheme={dayThemesByDate[dateStr] ?? null}
                      dayFiches={fichesByDate.get(dateStr)}
                      watchCards={watchByDate.get(dateStr)}
                      chains={chainsByDay.get(dateStr)}
                      weekTemplate={templateOn(dateStr)}
                      appointments={appointmentsOn(appointments, dateStr)}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Stats bar */}
          {!isWeek && events.length > 0 && (
            <div className="flex flex-wrap gap-4 rounded-[6px] border border-agon-brd bg-agon-s1 px-4 py-2.5">
              {[
                { label: "Séances",      count: events.filter((e) => e.type === "workout").length,     tone: "text-agon-accent"    },
                { label: "Énergie",      count: events.filter((e) => e.type === "energy").length,      tone: "text-agon-info"      },
                { label: "Complétées",   count: events.filter((e) => isDoneStatus(sessionDisplayStatus(eventStatusInput(e)))).length, tone: "text-agon-succes" },
                { label: "Non faites",   count: events.filter((e) => (e.type === "workout" || e.type === "energy") && isUnansweredStatus(sessionDisplayStatus(eventStatusInput(e)))).length, tone: "text-agon-erreur" },
                { label: "Tests",        count: events.filter((e) => e.type === "test").length,        tone: "text-agon-type-test" },
                { label: "Compétitions", count: events.filter((e) => e.type === "competition" && e.status !== "cancelled").length, tone: "text-agon-erreur"    },
              ].map(({ label, count, tone }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className={cn("text-[15px] font-extrabold", tone)}>{count}</span>
                  <span className="text-[10px] text-agon-tx3">{label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

          {/* ── Bank sidebar (panneau unifié 4 catégories, aligné au calendrier) ── */}
          {!isWeek && (
            <PlanningBank
              sessions={pickableProg}
              energySessions={energySessions}
              testDefinitions={pickableTests}
              activeDragId={activeDragId}
            />
          )}
          </div>
          </WeekProgramBlock>

          {/* Sous la semaine : séances, km, zones, charge et ratio aigu / chronique (P25, P28) */}
          {isWeek && athleteId && <WeekLoadPanel athleteId={athleteId} weekStart={format(weekStart, "yyyy-MM-dd")} loadOnly={!!retoursWeek} />}
      </div>

      {/* Drag overlay — ghost of the dragged item (couleur du type : valeur calculée) */}
      <DragOverlay dropAnimation={null}>
        {activeDragEvent ? (
          <div
            className="pointer-events-none rounded-[6px] border px-2.5 py-1 text-[11px] font-semibold text-agon-tx"
            style={{ borderColor: alpha(TYPE_COLOR[activeDragEvent.type], 0.376), background: TYPE_COLOR[activeDragEvent.type] }}
          >
            ↕ {activeDragEvent.title}
          </div>
        ) : activeDragSession ? (
          <div
            className="pointer-events-none flex items-center gap-1.5 rounded-[4px] border px-2.5 py-[7px] text-[11px] font-semibold text-agon-tx"
            style={{ borderColor: alpha(dragColor, 0.376), background: dragColor }}
          >
            {activeDragIsEnergy ? <Zap size={12} /> : activeDragIsTest ? <FlaskConical size={12} /> : activeDragIsBio ? <Ruler size={12} /> : <Dumbbell size={12} />}
            {activeDragSession.name ?? "Séance"}
          </div>
        ) : null}
      </DragOverlay>

      {/* Fiche ouverte depuis une case (fiches posées sur un jour) */}
      <FicheViewerHost athleteId={athleteId} viewOnly />

      {previewEvent && (
        <PlanningSessionPreview
          event={previewEvent}
          athleteId={athleteId}
          coachId={coachId}
          dayEvents={eventsByDate[previewEvent.date] ?? []}
          chain={chainOf(previewEvent)}
          cycleEnd={cycleEndOf(previewEvent.date)}
          onClose={() => setPreviewEvent(null)}
        />
      )}

      {pendingMove && (
        <ChainMoveDialog
          title={pendingMove.event.title}
          others={pendingMove.chain.keys
            .filter((k) => k !== calEventChainKey(pendingMove.event))
            .map((k) => (eventsByDate[pendingMove.event.date] ?? []).find((e) => calEventChainKey(e) === k)?.title ?? "Séance")}
          toLabel={format(parseISO(pendingMove.to), "EEEE d MMMM", { locale: fr })}
          busy={moveBusy}
          error={moveError}
          onAll={() => runPendingMove(true)}
          onOnly={() => runPendingMove(false)}
          onCancel={() => setPendingMove(null)}
        />
      )}

      {/* Day details drawer */}
      <DayDetailsDrawer
        open={!!drawerDay}
        onClose={() => { setDrawerDay(null); setDrawerInitialEvent(null); }}
        day={drawerDay}
        events={events}
        athleteId={athleteId}
        coachId={coachId}
        onQuickAdd={(day) => setQuickAddDay(day)}
        appointments={drawerDay ? appointmentsOn(appointments, format(drawerDay, "yyyy-MM-dd")) : []}
        exos={exos}
        sets={sets}
        initialSelectedEvent={drawerInitialEvent}
        wellnessHistory={wellnessHistory}
        nutritionLog={nutritionLog}
      />

      {/* Quick-add dialog (also from empty slot click) */}
      {pendingBioDate && (
        <BiometryLevelsDialog
          date={pendingBioDate}
          onCancel={() => setPendingBioDate(null)}
          onConfirm={(levels) => {
            createTestSession({ athleteId, coachId, title: BIO_TITLE, type: "biometric", date: pendingBioDate, biometryLevels: levels });
            setPendingBioDate(null);
          }}
        />
      )}

      <VcTestDrawer open={!!vcPlan} mode={vcPlan ?? "vc"} athleteId={athleteId} coachId={coachId} onClose={() => setVcPlan(null)} />
      <QuickAddDialog
        open={!!quickAddDay}
        onClose={() => setQuickAddDay(null)}
        date={quickAddDay}
        notice={quickAddDay ? unavailableNotice(templateOn(format(quickAddDay, "yyyy-MM-dd"))) : null}
        athleteId={athleteId}
        coachId={coachId}
        sessions={pickableProg}
      />

      {/* Empty slot click → quick-add (secondary trigger via drawer "+" button works,
          but user can also long-press on empty day — handled in DroppableDay click
          when there are no events) */}
    </DndContext>
  );
}

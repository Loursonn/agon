import { START_NOW } from "@/lib/workoutStart";
import { ShareSessionButton, ShareSessionLauncher, type ShareTarget } from "@/features/athlete/components/share/ShareSessionButton";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { eventStatusInput, isDoneStatus, isOutStatus, isUnansweredStatus, sessionDisplayStatus } from "@/lib/sessionStatus";
import { AllCompetitionsSheet } from "@/features/athlete/components/AllCompetitionsSheet";
import { AthletePageHeader } from "@/features/athlete/components/AthletePageHeader";
import { C } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { Check, FileText } from "lucide-react";
import { useFicheViewer } from "@/features/shared/hooks/fiches/useFicheViewer";
import type { BiometryLevel } from "@/features/shared/types/measurements";
import { CitationLine } from "@/features/shared/components/CitationDuJour";
import { CoachRetourCard } from "@/features/athlete/components/CoachRetourCard";
import { CompetitionDayCard, type CompetitionDayCardData } from "@/features/athlete/components/CompetitionDayCard";
import { DayPreviewSheet } from "@/features/athlete/components/today/DayPreviewSheet";
import { type DayProgram, useWeekProgram, useWeekWorkouts } from "@/features/shared/hooks/useWeekProgram";
import { ProgramLoadError } from "@/features/athlete/components/ProgramLoadError";
import { Skeleton } from "@/ui/Skeleton";
import { EnergyPreviewOverlay } from "@/features/athlete/components/today/EnergyPreviewOverlay";
import { EventFormPage } from "@/features/athlete/components/EventFormPage";
import { FreeActivityModal } from "@/features/athlete/components/FreeActivityModal";
import type { FreeSession } from "@/features/shared/types/athlete";
import { TYPE_COLOR, TYPE_LABEL, dayIntensity } from "@/lib/peps";
import { formatDuration } from "@/lib/activityDisplay";
import { MensurationsDrawer } from "@/features/athlete/components/MensurationsDrawer";
import { type NutritionDailyLog, type NutritionStrategy, evaluateNutritionDay } from "@/lib/nutrition";
import { NewBadge, SectionLink, TodayRow, TodaySection } from "@/features/athlete/components/today/TodaySection";
import { TestEntryPage } from "@/features/athlete/components/TestEntryPage";
import { TintCard } from "@/features/athlete/components/today/TintCard";
import { TodaySessionCard } from "@/features/athlete/components/today/TodaySessionCard";
import { TodayChainCard, type ChainStep } from "@/features/athlete/components/today/TodayChainCard";
import { useSessionChainsRange } from "@/features/shared/hooks/useSessionChains";
import {
  activeChainsForDay, chainSlotsByKey, countDoneWithChains, countWithChains, energyKey, workoutKey, type ActiveChain,
} from "@shared/domain/sessionChains";
import { TodayThemeCard } from "@/features/athlete/components/today/TodayThemeCard";
import { TodayTips } from "@/features/athlete/components/today/TodayTips";
import { TodayWeekStrip, type WeekStripDay } from "@/features/athlete/components/today/TodayWeekStrip";
import { TodayWellnessCard } from "@/features/athlete/components/today/TodayWellnessCard";
import { CycleIntakePrompt } from "@/features/athlete/components/today/CycleIntakePrompt";
import { useCycleAttention } from "@/features/shared/hooks/useFemaleHealth";
import { TodayWorkoutFiches } from "@/features/athlete/components/fiches/TodayWorkoutFiches";
import { TypePill } from "@/features/athlete/components/today/TypePill";
import { type UnifiedCalendarEvent, useUnifiedCalendar } from "@/features/shared/hooks/useUnifiedCalendar";
import { WatchPushBadge } from "@/features/athlete/components/today/WatchPushBadge";
import { type WeekSession, useActivePlan } from "@/features/shared/hooks/useActivePlan";
import { useBilanShares } from "@/features/shared/hooks/useBilan";
import { WeeklyReviewBanner } from "@/features/athlete/components/today/WeeklyReviewBanner";
import { daysUntil } from "@/api/competitions";
import { activeCompetitions } from "@shared/domain/competitions";
import { COMPETITION_SESSION_TYPES, competitionSessionToFill } from "@/lib/competitionSession";
import { fmtShortDay, haptic, localMonday } from "@/features/athlete/components/today/todayUtils";
import { indexDayThemesByDate } from "@/lib/dayTheme";
import { localISO } from "@/lib/date";
import { useAthleteCoaches } from "@/features/shared/hooks/useCoCoach";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useAthleteRetours, useReactWeeklyRetour } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { useAthleteAppointments } from "@/features/shared/hooks/useAppointments";
import { appointmentWhenShort, appointmentsOn, nextAppointment } from "@/lib/appointments";
import { openAppointment } from "@/lib/appointmentWindow";
import { AppointmentStatusTag } from "@/features/shared/components/appointments/appointmentUi";
import { useBookCoach } from "@/features/athlete/hooks/useBookCoach";
import { useAuth } from "@/hooks/useAuth";
import { useCompetitions } from "@/hooks/useCompetitions";
import { useDayThemesRange } from "@/features/shared/hooks/useDayThemes";
import { useDeleteLifeEvent, useLifeEvents } from "@/hooks/useLifeEvents";
import { useHomeHiddenSections } from "@/features/shared/hooks/useHomeSections";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReadinessScore } from "@/features/shared/hooks/useReadinessScore";
import { useRunningVolume } from "@/features/shared/hooks/useRunningVolume";
import { useStartUnplannedSession } from "@/features/shared/hooks/useStartUnplannedSession";
import { useTodayWellness } from "@/features/shared/hooks/useTodayWellness";
import { EventsSheet } from "@/features/athlete/components/today/EventsSheet";
import { useAthleteDocs } from "@/features/shared/hooks/fiches/useDocs";
import { openReviewWeek } from "@/lib/weekly-review";
import { useWeeklyReview } from "@/features/shared/hooks/useWeeklyReview";
import { useWellnessLight } from "@/features/shared/hooks/useWellnessLight";
import { fmtDay } from "@shared/domain/dates";


// FreeActivityModal + SPORTS imported from @/features/athlete/components/FreeActivityModal

// ── Main page ─────────────────────────────────────────────────────────────────

export default function TodayPage() {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const [selectedDay, setSelectedDay] = useState<DayProgram | null>(null);
  const [activityDate, setActivityDate] = useState<string | null>(null);
  const [editActivity, setEditActivity] = useState<FreeSession | null>(null);
  const [energyPreview, setEnergyPreview] = useState<UnifiedCalendarEvent | null>(null);
  // Partage en story ouvert depuis l'aperçu du jour (le tiroir se ferme avant).
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [fbExpanded, setFbExpanded] = useState(false);
  const [showEvents, setShowEvents] = useState(false);
  const [showOtherSessions, setShowOtherSessions] = useState(false);
  const [testPreviewId, setTestPreviewId] = useState<string | null>(null);
  const [mensuOpen, setMensuOpen] = useState(false);
  // Biométrie planifiée ouverte : niveaux demandés par le coach.
  const [mensuLevels, setMensuLevels] = useState<BiometryLevel[] | undefined>(undefined);
  const ficheViewer = useFicheViewer();
  const [eventForm, setEventForm] = useState<null | { type: "competition" | "voyage" | "soin"; date?: string }>(null);
  const { user: authUser } = useAuth();
  const [showAllComps, setShowAllComps] = useState(false);

  const {
    athleteId, athleteProfile,
    setShowWellness, freeSessions, setFreeSessions,
    nutritionStrategy, nutritionLog,
    athleteProfile: profile,
    viewOnly, coachFeedbacks,
  } = useAthleteContext();

  const wellness        = useTodayWellness();
  const readiness       = useReadinessScore(wellness);
  const { data: light } = useWellnessLight(athleteId);
  const cycleAttention = useCycleAttention(athleteId);
  const { data: allCompetitions = [] } = useCompetitions(athleteId);
  const weekDays = useWeekProgram(null);
  // Séances rattachées à la montre : comptées faites (règle commune src/lib/sessionStatus.ts).
  const { data: watchWeek } = usePlannedVsDone(athleteId ?? undefined, weekDays[0]?.date, weekDays[weekDays.length - 1]?.date);
  const watchLinked = useMemo(() => new Set((watchWeek ?? []).flatMap((d) => d.planned.filter((p) => p.activity).map((p) => `${p.kind}:${p.id}`))), [watchWeek]);

  const { mutate: startUnplanned, isPending: startingUnplanned } = useStartUnplannedSession();
  const weekMondayISO = useMemo(localMonday, []);
  const today = localISO();
  // Retours coach pas encore vus (= sans réaction), toutes semaines confondues
  const { data: coachRetours = [] } = useAthleteRetours(athleteId ?? undefined);
  const unreadRetours = coachRetours.filter((r) => !r.athlete_reaction);
  const { data: athleteCoaches } = useAthleteCoaches(athleteId);
  const coachName = athleteCoaches?.referent?.full_name ?? null;
  const { mutate: reactRetour } = useReactWeeklyRetour();
  const { data: lifeEvents = [] } = useLifeEvents(athleteId ?? "");
  const { mutate: deleteLifeEvent } = useDeleteLifeEvent();
  const myCoachId = profile?.coach_id;
  const { book: bookCoach, panel: bookingPanel } = useBookCoach();
  const { data: appointments = [] } = useAthleteAppointments(athleteId);
  const nextRdv = nextAppointment(appointments);
  // Sections de l'accueil masquées par le coach
  const { isVisible: show, isEnabled } = useHomeHiddenSections(athleteId);
  // Fiches jamais ouvertes : une ligne dans « Messages du coach ».
  const { data: docs } = useAthleteDocs(athleteId);
  const newFiches = (docs?.assigned ?? []).filter((a) => !a.seenAt);
  const { data: bilans } = useBilanShares(athleteId);
  const newBilan = bilans?.find((b) => !b.seenAt);
  // Bilan de la semaine à remplir (même condition que WeeklyReviewBanner).
  const reviewWeek = !viewOnly && isEnabled("weekly_review") ? openReviewWeek(today) : null;
  const { data: weekReview, isLoading: reviewLoading } = useWeeklyReview(athleteId, reviewWeek);
  const reviewDue = !!reviewWeek && !reviewLoading && weekReview?.status !== "submitted";
  // Sorties de montre rattachées aux séances énergie prévues (8 dernières semaines)
  // lues à l'ouverture du tiroir d'un jour, seul endroit qui s'en sert.
  const { matchByPlanned: watchByPlanned } = useRunningVolume(selectedDay ? athleteId ?? undefined : undefined, freeSessions);

  // Week ISO range for current week (same logic as useWeekProgram)
  const { mondayISO, sundayISO } = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    d.setHours(0, 0, 0, 0);
    const mon = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const sun = new Date(d);
    sun.setDate(d.getDate() + 6);
    return {
      mondayISO: mon,
      sundayISO: `${sun.getFullYear()}-${String(sun.getMonth() + 1).padStart(2, "0")}-${String(sun.getDate()).padStart(2, "0")}`,
    };
  }, []);

  const calendar = useUnifiedCalendar(
    athleteId ?? "",
    { start: mondayISO, end: sundayISO },
  );
  const { data: calEvents = [] } = calendar;
  // Musculation et endurance viennent de deux lectures : « Repos » n'est dit
  // qu'une fois les deux arrivées.
  const weekWorkouts = useWeekWorkouts(athleteId, mondayISO, sundayISO);
  const dayReads = [weekWorkouts, calendar];
  const dayRead = dayReads.every((q) => q.data !== undefined);
  const dayUnreadable = dayReads.some((q) => q.data === undefined && (q.isError || q.fetchStatus === "paused"));

  // Thèmes du jour posés par le coach, sur la semaine affichée : le bandeau
  // d'aujourd'hui et la fiche d'un jour quelconque lisent le même index.
  const { data: dayThemeRows = [] } = useDayThemesRange(athleteId ?? undefined, mondayISO, sundayISO);
  const dayThemesByDate = useMemo(() => indexDayThemesByDate(dayThemeRows), [dayThemeRows]);
  const todayTheme = dayThemesByDate[today] ?? null;

  const energyByDate = useMemo(() => {
    const m = new Map<string, UnifiedCalendarEvent[]>();
    for (const ev of calEvents) {
      if (ev.type === "energy") {
        const arr = m.get(ev.date) ?? [];
        arr.push(ev);
        m.set(ev.date, arr);
      }
    }
    return m;
  }, [calEvents]);

  const todayEnergySessions = energyByDate.get(today) ?? [];

  // Derive today's workouts from the date-based week schedule
  const todayDay = weekDays.find((d) => d.date === today);
  const workouts = todayDay?.sessions ?? [];
  const todayTests = todayDay?.tests ?? [];

  // Séances enchaînées par le coach (semaine affichée) : une carte, comptées pour une séance.
  const { data: weekChainRows } = useSessionChainsRange(athleteId ?? undefined, mondayISO, sundayISO);
  const chainsOfDay = (date: string, sessions: { session: { id: string } }[], energy: UnifiedCalendarEvent[]): ActiveChain[] =>
    activeChainsForDay(weekChainRows ?? [], date, new Set([
      ...sessions.map((w) => workoutKey(w.session.id)),
      ...energy.map((ev) => energyKey(ev.id)),
    ]));

  // Mesure biométrique planifiée → formulaire Mensurations/Photos, sinon TestEntryPage
  const openTest = (id: string) => {
    const t = weekDays.flatMap((d) => d.tests).find((x) => x.id === id);
    if (t?.type === "biometric") { setMensuLevels(t.biometry_levels ?? []); setMensuOpen(true); }
    else setTestPreviewId(id);
  };
  const allDoneToday = workouts.length > 0 && workouts.every((w) => w.isCompleted);
  const restDay = workouts.length === 0 && todayEnergySessions.length === 0;
  // « Faire une autre séance » : seulement une fois la journée finie (ou vide).
  const dayDone = dayRead && (allDoneToday || (restDay && weekDays.length > 0));
  const { data: activePlanData } = useActivePlan(!viewOnly && dayDone ? athleteId ?? "" : "");

  // ── Séances non complétées de la semaine (hors aujourd'hui) ──────────────
  const otherUndoneSessions = useMemo((): WeekSession[] => {
    if (!activePlanData?.weekDays) return [];
    return activePlanData.weekDays.flatMap((d) => {
      if (d.date === today) return [];
      return d.sessions.filter(
        (s) => s.kind === "workout" && s.status !== "completed" && s.status !== "skipped"
      );
    });
  }, [activePlanData, today]);

  // ── Compétitions par jour (posées dans le planning comme une séance) ─────
  // Les annulées en sont exclues : elles ne font ni un jour de compétition ni un bilan à écrire.
  const activeComps = useMemo(() => activeCompetitions(allCompetitions), [allCompetitions]);
  const competitionsByDate = useMemo(() => {
    const m = new Map<string, CompetitionDayCardData[]>();
    for (const c of activeComps) {
      m.set(c.date, [...(m.get(c.date) ?? []), {
        id: c.id, name: c.name, type: c.type, date: c.date,
        location: c.location, priority: c.priority,
        athlete_comment: c.athlete_comment ?? null,
        athlete_id: c.athlete_id, result_text: c.result_text ?? null, result_url: c.result_url ?? null, rpe_score: c.rpe_score ?? null,
      }]);
    }
    return m;
  }, [activeComps]);
  const todayComps = competitionsByDate.get(today) ?? [];
  // Même lecture que la liste des compétitions : pas de requête de plus.
  const nextComp = useMemo(() => {
    const c = activeComps.filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    return c ? { name: c.name, date: c.date, location: c.location, daysUntil: daysUntil(c.date, today) } : null;
  }, [activeComps, today]);
  const listedEvents = useMemo(
    () => lifeEvents.filter((e) => e.date_end >= today).sort((a, b) => a.date_start.localeCompare(b.date_start)),
    [lifeEvents, today],
  );

  // ── Compétitions passées sans bilan : restent « à commenter » jusqu'au bilan
  // (compétition, match : séance vide — ni bilan, ni résultat, ni RPE).
  const uncommentedComps = activeComps
    .filter((c) => (COMPETITION_SESSION_TYPES.has(c.type) ? competitionSessionToFill(c, today) : c.date < today && !c.athlete_comment))
    .map((c) => competitionsByDate.get(c.date)!.find((x) => x.id === c.id)!);

  // ── Nutrition du jour vs objectif ─────────────────────────────────────────
  const todayNutrition = (() => {
    if (!nutritionStrategy) return null;
    const strat = nutritionStrategy as NutritionStrategy;
    const l = (nutritionLog?.[today] ?? null) as NutritionDailyLog | null;
    const consumed = l?.total_calories_consumed || 0;
    const bmrV = (athleteProfile as { base_metabolism?: number } | null)?.base_metabolism || 0;
    const calorieMode = strat.calorie_mode ?? (strat.can_track_calories ? "active" : "nap");
    const activeCal = l?.active_calories || 0;
    const dynDepense = calorieMode !== "nap" && activeCal > 0 && bmrV ? bmrV + activeCal : null;
    const ev = consumed > 0 ? evaluateNutritionDay(strat, consumed, dynDepense) : null;
    const zone = evaluateNutritionDay(strat, 1, dynDepense); // bornes affichage
    const meta = strat.strategy === "seche" ? { label: "Sèche", color: C.r }
      : strat.strategy === "prise_de_masse" ? { label: "Prise de masse", color: C.g }
      : { label: "Maintenance", color: C.b };
    return { consumed, ev, zone, meta, log: l };
  })();

  // Recent coach feedback (14 days)
  const recentFb = useMemo(() => {
    if (!coachFeedbacks) return null;
    return Object.entries(coachFeedbacks)
      .map(([w, fb]) => ({ week: Number(w), ...fb }))
      .filter((fb) => fb.note && fb.date && Date.now() - new Date(fb.date).getTime() <= 14 * 86_400_000)
      .sort((a, b) => ((a.date ?? "") < (b.date ?? "") ? 1 : -1))[0] ?? null;
  }, [coachFeedbacks]);

  // Semaine de l'accueil : teinte du thème, une pastille par séance (couleur du type ;
  // statut commun src/lib/sessionStatus.ts : vert si faite, orange si manquée).
  // La montre ne change rien en musculation ; en endurance elle donne « À confirmer ».
  const eSt = (ev: UnifiedCalendarEvent) => sessionDisplayStatus({ ...eventStatusInput(ev), watch_run: watchLinked.has(`energy:${ev.id}`) ? true : null }, today);
  const wDone = (x: { isCompleted: boolean }) => x.isCompleted;
  const weekStripDays: WeekStripDay[] = weekDays.map((day) => {
    const dayEnergy = energyByDate.get(day.date) ?? [];
    const dayFree = freeSessions.filter((f) => f.date === day.date && f.sport);
    const dots = [
      ...day.sessions.map((x) => { const st = sessionDisplayStatus(x.statusInput, today); return isDoneStatus(st) ? TYPE_COLOR.fait : isUnansweredStatus(st) ? C.o : TYPE_COLOR.muscu; }),
      ...dayEnergy.map((ev) => { const st = eSt(ev); return isDoneStatus(st) ? TYPE_COLOR.fait : isUnansweredStatus(st) ? C.o : ev.sessionKind === "specifique" ? TYPE_COLOR.hyrox : TYPE_COLOR.energie; }),
      ...day.tests.map((t) => (t.completed ? TYPE_COLOR.fait : TYPE_COLOR.test)),
      ...dayFree.map(() => TYPE_COLOR.fait),
    ];
    const liveEnergy = dayEnergy.filter((ev) => !isOutStatus(eSt(ev)));
    const planned = day.sessions.length + liveEnergy.length;
    const done = day.sessions.filter(wDone).length + liveEnergy.filter((ev) => isDoneStatus(eSt(ev))).length;
    return {
      day,
      theme: dayThemesByDate[day.date] ?? null,
      dots,
      allDone: planned > 0 && done === planned,
      empty: dots.length === 0,
      isCompetition: competitionsByDate.has(day.date),
      missed: dots.includes(C.o),
      eventCount: show("events") ? lifeEvents.filter((e) => e.date_start <= day.date && day.date <= e.date_end).length : 0,
    };
  });
  const weekCount = weekDays.reduce(
    (acc, day) => {
      const dayEnergy = energyByDate.get(day.date) ?? [];
      const liveEnergy = dayEnergy.filter((ev) => !isOutStatus(eSt(ev)));
      const chains = chainsOfDay(day.date, day.sessions, liveEnergy);
      acc.planned += countWithChains([...day.sessions.map((w) => workoutKey(w.session.id)), ...liveEnergy.map((ev) => energyKey(ev.id))], chains);
      acc.done += countDoneWithChains([
        ...day.sessions.filter(wDone).map((w) => workoutKey(w.session.id)),
        ...liveEnergy.filter((ev) => isDoneStatus(eSt(ev))).map((ev) => energyKey(ev.id)),
      ], chains);
      return acc;
    },
    { planned: 0, done: 0 },
  );

  // ── Aujourd'hui : compétition, séances, test, compétition passée à raconter ──
  const EKL: Record<string, string> = { vo2: "VO₂", tempo: "Tempo", seuil: "Seuil", footing: "Footing", fartlek: "Fartlek", specifique: "HYROX", autre: "Énergie", custom: "Énergie" };
  const liveTodayEnergy = todayEnergySessions.filter((ev) => !isOutStatus(eSt(ev)));
  const todayChains = chainsOfDay(today, workouts, liveTodayEnergy);
  const todayChainSlots = chainSlotsByKey(todayChains);
  const pendingWorkouts = workouts.filter((w) => !wDone(w) && !todayChainSlots.has(workoutKey(w.session.id)));
  const pendingEnergy = todayEnergySessions.filter((ev) => !isDoneStatus(eSt(ev)) && !isOutStatus(eSt(ev)) && !todayChainSlots.has(energyKey(ev.id)));
  const totalToday = countWithChains([...workouts.map((w) => workoutKey(w.session.id)), ...liveTodayEnergy.map((ev) => energyKey(ev.id))], todayChains);
  // Enchaînements du jour dont une séance reste à faire (variante B).
  const chainCards = todayChains.flatMap((ch) => {
    const steps: ChainStep[] = ch.items.flatMap((it, i): ChainStep[] => {
      const key = ch.keys[i];
      if (it.kind === "workout") {
        const w = workouts.find((x) => workoutKey(x.session.id) === key);
        if (!w) return [];
        return [{
          key, title: w.session.name, typeLabel: TYPE_LABEL.muscu, color: TYPE_COLOR.muscu, done: wDone(w),
          warmup: it.warmup, restBeforeMin: it.restBeforeMin,
          detail: w.items?.length ? w.items.slice(0, 4).map((x) => x.name).join(", ") : undefined,
          badge: <WatchPushBadge athleteId={athleteId} kind="strength" sourceId={w.workoutLogId} />,
          onDetail: todayDay ? () => { setSelectedDay(todayDay); haptic(); } : undefined,
          onStart: viewOnly || !w.workoutLogId ? undefined : () => { haptic(); navigate("/athlete/program/workout/" + w.workoutLogId, { state: START_NOW }); },
        }];
      }
      const ev = liveTodayEnergy.find((x) => energyKey(x.id) === key);
      if (!ev) return [];
      const hyrox = ev.sessionKind === "specifique";
      const open = () => { if (hyrox && !viewOnly) navigate(`/athlete/specific/${ev.id}`); else setEnergyPreview(ev); haptic(); };
      return [{
        key, title: ev.title, typeLabel: EKL[ev.sessionKind ?? ""] ?? TYPE_LABEL.energie,
        color: hyrox ? TYPE_COLOR.hyrox : TYPE_COLOR.energie, done: isDoneStatus(eSt(ev)),
        warmup: it.warmup, restBeforeMin: it.restBeforeMin, detail: (() => { const d = (ev.raw.energy_sessions as { total_duration_s?: number | null } | null | undefined)?.total_duration_s; return d != null && d > 0 ? formatDuration(d) : undefined; })(),
        badge: <WatchPushBadge athleteId={athleteId} kind="energy" sourceId={ev.id} />,
        onDetail: open,
      }];
    });
    return steps.length >= 2 && steps.some((x) => !x.done) ? [{ id: ch.id, steps }] : [];
  });
  const hasPending = pendingWorkouts.length > 0 || pendingEnergy.length > 0 || chainCards.length > 0;
  const shownTests = show("test") ? todayTests : [];
  // Jour avec seulement un test ou une compétition : leur carte suffit, pas de « Repos ».
  const onlyOther = totalToday === 0 && (shownTests.length > 0 || todayComps.length > 0);
  // Intensité du jour (bandeau de la semaine) reprise sur chaque carte de séance.
  const todayIntensity = dayIntensity(todayTheme);
  const energyDuration = (ev: UnifiedCalendarEvent): string | undefined => {
    const s = (ev.raw.energy_sessions as { total_duration_s?: number | null } | null | undefined)?.total_duration_s;
    return s != null && s > 0 ? formatDuration(s) : undefined;
  };

  const todayBlock = (
    <div data-tip="seance" className="contents">
      <TodaySection title="Aujourd'hui">
        {todayComps.map((c) => <CompetitionDayCard key={c.id} competition={c} viewOnly={viewOnly} />)}
        {dayUnreadable && (
          <ProgramLoadError
            busy={dayReads.some((q) => q.isFetching)}
            onRetry={() => { for (const q of dayReads) if (q.data === undefined) void q.refetch(); }}
          />
        )}
        {onlyOther || (!dayRead && !hasPending) ? (
          !dayRead && !dayUnreadable && <Skeleton role="status" aria-label="Chargement des séances" className="h-20 rounded-xl" />
        ) : (
          totalToday === 0 ? (
                <div className="rounded-xl border border-agon-brd bg-agon-s1 px-3.5 py-4 text-center">
                  <div className="mb-1 text-[16px] font-medium text-agon-tx">Repos</div>
                  <div className="text-[13px] text-agon-tx3">Rien de prévu, profite pour te reposer.</div>
                </div>
              ) : !hasPending ? (
                <div className="rounded-xl border border-agon-type-fait/[0.45] bg-agon-type-fait/[0.12] px-3.5 py-4 text-center">
                  <div className="mb-1.5"><Check size={26} color={TYPE_COLOR.fait} /></div>
                  <div className="agon-display text-[16px] text-agon-type-fait">
                    {totalToday > 1 ? "Séances terminées" : "Séance terminée"}
                  </div>
                  <div className="mt-1 text-[13px] text-agon-tx3">Bien joué, récupère bien.</div>
                  {/* Partage en story de chaque séance faite du jour. */}
                  <div className="mt-3 flex flex-col gap-2 text-left">
                    {workouts.filter((w) => w.workoutLogId).map((w) => (
                      <div key={w.session.id} className="flex items-center gap-2.5 rounded-[10px] border border-agon-brd bg-agon-bg/[0.35] py-1.5 pl-3 pr-1.5">
                        <span className="min-w-0 flex-1 truncate text-[13px] text-agon-tx">{w.session.name}</span>
                        <ShareSessionButton target={{ kind: "workout", id: w.workoutLogId! }} />
                      </div>
                    ))}
                    {todayEnergySessions.map((ev) => (
                      <div key={ev.id} className="flex items-center gap-2.5 rounded-[10px] border border-agon-brd bg-agon-bg/[0.35] py-1.5 pl-3 pr-1.5">
                        <span className="min-w-0 flex-1 truncate text-[13px] text-agon-tx">{ev.title}</span>
                        <ShareSessionButton target={{ kind: "energy", id: ev.id }} />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {chainCards.map((c) => <TodayChainCard key={c.id} steps={c.steps} />)}
                  {pendingWorkouts.map((w) => (
                    <TodaySessionCard
                      key={w.session.id}
                      color={TYPE_COLOR.muscu}
                      typeLabel={TYPE_LABEL.muscu}
                      title={w.session.name}
                      pattern
                      items={w.items}
                      defaultOpen
                      intensity={todayIntensity}
                      extra={w.workoutLogId ? <TodayWorkoutFiches workoutLogId={w.workoutLogId} athleteId={athleteId} /> : undefined}
                      badge={<WatchPushBadge athleteId={athleteId} kind="strength" sourceId={w.workoutLogId} />}
                      share={w.workoutLogId ? <ShareSessionButton target={{ kind: "workout", id: w.workoutLogId }} size={36} /> : undefined}
                      onDetail={todayDay ? () => { setSelectedDay(todayDay); haptic(); } : undefined}
                      onStart={viewOnly || !w.workoutLogId ? undefined : () => { haptic(); navigate("/athlete/program/workout/" + w.workoutLogId, { state: START_NOW }); }}
                    />
                  ))}
                  {pendingEnergy.map((ev) => {
                    const hyrox = ev.sessionKind === "specifique";
                    const color = hyrox ? TYPE_COLOR.hyrox : TYPE_COLOR.energie;
                    const open = () => { if (hyrox && !viewOnly) navigate(`/athlete/specific/${ev.id}`); else setEnergyPreview(ev); haptic(); };
                    return (
                      <TodaySessionCard
                        key={ev.id}
                        color={color}
                        typeLabel={EKL[ev.sessionKind ?? ""] ?? TYPE_LABEL.energie}
                        title={ev.title}
                        onDetail={open}
                        duration={energyDuration(ev)}
                        intensity={todayIntensity}
                        badge={<WatchPushBadge athleteId={athleteId} kind="energy" sourceId={ev.id} />}
                        share={<ShareSessionButton target={{ kind: "energy", id: ev.id }} size={36} />}
                      />
                    );
                  })}
                </>
              )
        )}
        {!viewOnly && dayDone && otherUndoneSessions.length > 0 && (
          <div>
            <button
              onClick={() => { setShowOtherSessions((v) => !v); haptic(); }}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-[6px] border border-dashed border-agon-brd-l bg-agon-s1 px-3.5 py-2.5 font-[inherit] text-[12px] font-semibold text-agon-tx3"
            >
              <span>Faire une autre séance cette semaine</span>
              <span className="text-[10px]">{showOtherSessions ? "▲" : "▼"}</span>
            </button>

            {showOtherSessions && (
              <div className="mt-2 flex flex-col gap-2">
                {otherUndoneSessions.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      haptic();
                      if (!athleteId) return;
                      // Create unplanned workout_log then navigate
                      startUnplanned(
                        {
                          athleteId,
                          coachId:        null,
                          sessionId:      s.sessionId ?? s.id,
                          sessionName:    s.sessionName,
                          scheduledDate:  today,
                          weekMondayISO,
                        },
                        {
                          // Écran de séance actuel (blocs, consignes, clusters) — pas l'ancien LogView
                          onSuccess: (log) => {
                            navigate("/athlete/program/workout/" + log.id, { state: START_NOW });
                          },
                        }
                      );
                    }}
                    disabled={startingUnplanned}
                    className="flex w-full cursor-pointer items-center justify-between rounded-[6px] border border-agon-coach/[0.25] bg-agon-coach-doux px-3.5 py-3 text-left font-[inherit]"
                  >
                    <div>
                      <div className="text-[13px] font-bold text-agon-tx">{s.sessionName}</div>
                      <div className="mt-px text-[10px] text-agon-tx3">
                        Planifiée {new Date(s.scheduledDate + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" })}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-agon-coach">
                      Démarrer ▶
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {shownTests.map((t) => {
              const bio = t.type === "biometric";
              const tc = t.completed ? TYPE_COLOR.fait : TYPE_COLOR.test;
              return (
                <div key={t.id} className="flex flex-col gap-1.5">
                  <TintCard as="button" color={tc} onClick={() => { openTest(t.id); haptic(); }}>
                    <div className="min-w-0 flex-1">
                      <div className="agon-mono text-[10px] uppercase tracking-[0.12em] text-agon-tx3">{bio ? "Biométrie" : "Test"}</div>
                      <div className="mt-0.5 truncate text-[15px] font-medium text-agon-tx">{t.title}</div>
                    </div>
                    {t.completed
                      ? <Check size={18} color={TYPE_COLOR.fait} />
                      : <TypePill color={tc}>Remplir →</TypePill>}
                  </TintCard>
                  {t.doc_id && (
                    <button
                      type="button"
                      onClick={() => { ficheViewer.open(t.doc_id!); haptic(); }}
                      className="flex cursor-pointer items-center gap-1.5 self-start border-none bg-transparent px-1 py-0.5 font-[inherit] text-[13px] text-agon-tx2 underline-offset-2 hover:underline"
                    >
                      <FileText size={14} /> Voir la fiche du test
                    </button>
                  )}
                </div>
              );
            })}
        {todayTheme && <TodayThemeCard theme={todayTheme} />}
        {uncommentedComps.length > 0 && (
          <>
            <div className="text-[13px] text-agon-tx2">
              {uncommentedComps.length > 1 ? "Compétitions à raconter" : "Compétition à raconter"}
            </div>
            {uncommentedComps.map((comp) => (
              <CompetitionDayCard key={comp.id} competition={comp} viewOnly={viewOnly} showDate />
            ))}
          </>
        )}
      </TodaySection>
    </div>
  );

  // ── Ma forme : le feu du matin, verdict unique ───────────────────────────
  const formeBlock = show("wellness") ? (
    <TodaySection
      title="Ma forme"
      right={readiness && !viewOnly ? <SectionLink onClick={() => { setShowWellness(true); haptic(); }}>Modifier</SectionLink> : undefined}
    >
      <TodayWellnessCard
        readiness={readiness}
        wellness={wellness}
        light={light}
        cycleAttention={cycleAttention}
        onLog={viewOnly ? undefined : () => { setShowWellness(true); haptic(); }}
      />
      <CycleIntakePrompt athleteId={athleteId} />
    </TodaySection>
  ) : null;

  // ── Cette semaine : jours, événements, prochaine compétition ─────────────
  const openEventForm = () => setEventForm({ type: myCoachId ? "competition" : "voyage" });
  const weekBlock = show("week") || show("events") || show("next_comp") || nextRdv ? (
    <TodaySection
      title="Cette semaine"
      right={show("week") && weekCount.planned > 0 ? <span className="agon-mono text-[12px] text-agon-tx2">{weekCount.done} / {weekCount.planned} faites</span> : undefined}
    >
      {show("week") && <TodayWeekStrip days={weekStripDays} today={today} onSelect={(d) => { setSelectedDay(d); haptic(); }} />}
      {nextRdv && (
        <TodayRow onClick={viewOnly ? undefined : () => { openAppointment(nextRdv.id); haptic(); }} value={<AppointmentStatusTag a={nextRdv} />}>
          <span className="block truncate">Appel avec {nextRdv.coach_name ?? "ton coach"}</span>
          <span className="block truncate text-[12px] text-agon-tx3">{appointmentWhenShort(nextRdv.starts_at)}</span>
        </TodayRow>
      )}
      {show("next_comp") && nextComp && (
        <TodayRow onClick={() => setShowAllComps(true)} value={<span className="text-agon-rouge">{nextComp.daysUntil === 0 ? "Jour J" : `J-${nextComp.daysUntil}`}</span>}>
          <span className="block truncate">{nextComp.name}</span>
          <span className="block truncate text-[12px] text-agon-tx3">
            Prochaine compétition · {fmtShortDay(nextComp.date)}{nextComp.location ? ` · ${nextComp.location}` : ""}
          </span>
        </TodayRow>
      )}
      {show("next_comp") && !nextComp && allCompetitions.length > 0 && (
        <TodayRow onClick={() => setShowAllComps(true)} value={allCompetitions.length}>Mes compétitions</TodayRow>
      )}
      {show("events") && listedEvents.length > 0 && (
        <TodayRow onClick={() => setShowEvents(true)} value={listedEvents.length}>
          Mes événements à venir
        </TodayRow>
      )}
      {show("events") && !viewOnly && (
        <button
          type="button"
          onClick={openEventForm}
          className="min-h-11 cursor-pointer self-start border-none bg-transparent p-0 font-[inherit] text-[13px] text-agon-tx2"
        >
          + Ajouter un événement
        </button>
      )}
    </TodaySection>
  ) : null;

  // ── Messages du coach : retours, fiche à lire, bilan de la semaine ───────
  const fbBlock = recentFb ? (
    <button
      type="button"
      onClick={() => { setFbExpanded((v) => !v); haptic(); }}
      className="flex cursor-pointer flex-col gap-1 border-none bg-transparent p-0 text-left font-[inherit]"
    >
      <span className="text-[12px] text-agon-tx3">
        Sur ta séance du {fmtDay(recentFb.date)}
      </span>
      <span className={cn("text-[13px] italic leading-normal text-agon-tx", fbExpanded ? "whitespace-pre-wrap" : "line-clamp-2")}>
        « {recentFb.note} »
      </span>
    </button>
  ) : null;
  const messagesBlock = unreadRetours.length > 0 || recentFb || newFiches.length > 0 || newBilan || reviewDue ? (
    <TodaySection
      title="Messages du coach"
      right={unreadRetours.length > 0 || newFiches.length > 0 || newBilan ? <NewBadge /> : undefined}
    >
      {!viewOnly && <WeeklyReviewBanner athleteId={athleteId} />}
      {unreadRetours.map((r, i) => (
        <CoachRetourCard
          key={r.id}
          retour={r}
          coachName={coachName}
          onReact={viewOnly || !athleteId ? undefined : (reaction) => {
            haptic();
            reactRetour({ retourId: r.id, athleteId, reaction });
          }}
        >
          {i === 0 ? fbBlock : null}
        </CoachRetourCard>
      ))}
      {unreadRetours.length === 0 && fbBlock && <CoachRetourCard>{fbBlock}</CoachRetourCard>}
      {newBilan && (
        <TodayRow onClick={viewOnly ? undefined : () => { navigate(`/athlete/bilan?id=${newBilan.id}`); haptic(); }}>
          Ton coach a partagé ton bilan
        </TodayRow>
      )}
      {newFiches.length > 0 && (
        <TodayRow onClick={viewOnly ? undefined : () => { navigate("/athlete/program?vue=fiches"); haptic(); }} value={newFiches.length > 1 ? newFiches.length : undefined}>
          {newFiches.length > 1 ? "Nouvelles fiches à lire" : "Nouvelle fiche à lire"}
        </TodayRow>
      )}
    </TodaySection>
  ) : null;

  // ── Nutrition : une ligne ────────────────────────────────────────────────
  const nutritionLine = show("nutrition") && todayNutrition ? (
    <TodayRow
      onClick={viewOnly ? undefined : () => { navigate("/athlete/alim"); haptic(); }}
      value={`${todayNutrition.consumed > 0 ? todayNutrition.consumed.toLocaleString("fr-FR") : "—"}${todayNutrition.zone ? ` / ${
        todayNutrition.zone.targetMin !== todayNutrition.zone.targetMax
          ? `${todayNutrition.zone.targetMin.toLocaleString("fr-FR")}–${todayNutrition.zone.targetMax.toLocaleString("fr-FR")}`
          : todayNutrition.zone.targetMin.toLocaleString("fr-FR")} kcal` : ""}`}
    >
      Nutrition
    </TodayRow>
  ) : null;

  const removeEvent = (id: string) => deleteLifeEvent({ id, athlete_id: athleteId ?? "" });

  return (
    <>
      <div className={cn("mx-auto", isDesktop ? "max-w-[1248px]" : "max-w-[480px]")}>
      <AthletePageHeader
        title={`Bonjour ${athleteProfile?.first_name ?? athleteProfile?.full_name?.split(" ")[0] ?? ""}`.trim()}
        titleSize={isDesktop ? 28 : 22}
        titleGap={14}
        padding={isDesktop ? "22px 20px 0" : "52px 20px 18px"}
        inline={isDesktop}
      />
      <div className="flex flex-col gap-7 px-5 pb-6 pt-[22px] [scrollbar-width:none]">
        {isDesktop ? (
          <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-8">
            <div className="flex min-w-0 flex-col gap-7">{todayBlock}{weekBlock}</div>
            <div className="flex min-w-0 flex-col gap-7">{formeBlock}{messagesBlock}{nutritionLine}</div>
          </div>
        ) : (
          <>{todayBlock}{formeBlock}{weekBlock}{messagesBlock}{nutritionLine}</>
        )}
        {show("quote") && <CitationLine />}
      </div>
      </div>

      {/* Day preview BottomSheet */}
      <DayPreviewSheet
        day={selectedDay}
        onClose={() => setSelectedDay(null)}
        onStartSession={viewOnly ? () => {} : (sess, workoutLogId) => {
          // Écran de séance actuel ; /athlete/log (LogView legacy) seulement sans log
          if (workoutLogId) navigate("/athlete/program/workout/" + workoutLogId, { state: START_NOW });
          else navigate("/athlete/log", { state: { initialSess: sess } });
        }}
        freeSessions={freeSessions}
        energyByDate={energyByDate}
        watchByPlanned={watchByPlanned}
        onShare={setShareTarget}
        onEnergyPreview={(ev) => {
          if (ev.sessionKind === "specifique" && !viewOnly) {
            navigate(`/athlete/specific/${ev.id}`);
          } else {
            setEnergyPreview(ev);
          }
        }}
        viewOnly={viewOnly}
        competitionsByDate={competitionsByDate}
        onAddActivity={(date) => setActivityDate(date)}
        onAddEvent={viewOnly ? undefined : (date) => setEventForm({ type: "soin", date })}
        onBookCoach={bookCoach}
        appointments={selectedDay ? appointmentsOn(appointments, selectedDay.date) : []}
        onEditActivity={(f) => setEditActivity(f)}
        lifeEvents={lifeEvents}
        onDeleteEvent={removeEvent}
        onTestPress={openTest}
        dayTheme={selectedDay ? dayThemesByDate[selectedDay.date] ?? null : null}
      />

      {shareTarget && <ShareSessionLauncher target={shareTarget} onClose={() => setShareTarget(null)} />}

      {/* Energy session preview overlay */}
      {energyPreview && (
        <EnergyPreviewOverlay
          event={energyPreview}
          athleteId={athleteId ?? ""}
          onClose={() => setEnergyPreview(null)}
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

      {/* Test preview / fill drawer */}
      <TestEntryPage
        testId={testPreviewId}
        athleteId={athleteId ?? ""}
        coachName={coachName}
        onClose={() => setTestPreviewId(null)}
      />

      {/* Mesure biométrique planifiée → saisie mensurations/photos */}
      {mensuOpen && (
        <MensurationsDrawer
          athleteId={athleteId ?? ""}
          viewOnly={viewOnly}
          initialNew
          levels={mensuLevels}
          onClose={() => { setMensuOpen(false); setMensuLevels(undefined); }}
        />
      )}

      {/* Bulles d'aide après le premier lancement */}
      {!viewOnly && <TodayTips uid={authUser?.id} />}

      {/* Nouvel événement (compétition, soin, rendez-vous, stage, voyage, examen, autre) */}
      {eventForm && (
        <EventFormPage
          athleteId={athleteId ?? ""}
          coachId={myCoachId}
          coachName={coachName}
          initialType={eventForm.type}
          initialDate={eventForm.date}
          onOpenWeekTemplate={() => navigate("/athlete/profil#ma-semaine")}
          onClose={() => setEventForm(null)}
        />
      )}

      {showEvents && (
        <EventsSheet
          events={listedEvents}
          onDelete={viewOnly ? undefined : removeEvent}
          onAdd={viewOnly ? undefined : () => { setShowEvents(false); openEventForm(); }}
          onClose={() => setShowEvents(false)}
        />
      )}

      {/* Toutes les compétitions */}
      {showAllComps && (
        <AllCompetitionsSheet
          competitions={allCompetitions}
          viewOnly={viewOnly}
          onClose={() => setShowAllComps(false)}
        />
      )}

    </>
  );
}

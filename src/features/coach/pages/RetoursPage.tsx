import { countAddedExercises } from "@/lib/athleteChanges";
import { sessionDisplayStatus } from "@/lib/sessionStatus";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import AthleteSantePage from "@/features/athlete/pages/AthleteSantePage";
import { NutritionPeriod } from "@/features/coach/components/sante/NutritionPeriod";
import { WellnessTrend } from "@/features/coach/components/sante/WellnessTrend";
import { PeriodTabs, SanteKicker } from "@/features/coach/components/sante/SanteParts";
import type { SantePeriod } from "@/lib/santePeriod";
import { CYCLE_LEVEL_NAME, SanteRangeContext, useCycleRange, type CycleLevel } from "@/features/shared/hooks/useSanteRange";
import { CyclePicker } from "@/features/coach/components/sante/CyclePicker";
import { CoachWellnessPanel } from "@/features/coach/components/retours/CoachWellnessPanel";
import {
  format, addMonths, subMonths, startOfMonth, endOfMonth,
  addWeeks, subWeeks, startOfWeek, addDays,
} from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Heart, Dumbbell, FlaskConical, Footprints, Trophy, UtensilsCrossed } from "lucide-react";
import { useAttendance } from "@/features/shared/hooks/useAttendance";
import { attendanceText } from "@shared/domain/sessionState";
import { useRunningVolume } from "@/features/shared/hooks/useRunningVolume";
import { RunningVolumeCard } from "@/features/shared/components/RunningVolumeCard";
import { runningWeeksRange } from "@/lib/runningVolume";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { linkedActivityIds } from "@/lib/plannedVsDone";
import { planLinkIndex, retoursWatchRun } from "@/lib/manualPlanLink";
import { C } from "@/lib/theme";
import CoachPerfNotification from "@/components/coach/CoachPerfNotification";
import { cn } from "@/lib/utils";
import { SectionHead, Segmented } from "@/features/shared/components/ordi/OrdiUi";

const RETOURS_TITLE = "agon-display m-0 mb-3 text-[30px] font-medium tracking-[0.06em] text-agon-tx leading-[1.1]";
const KICK = "agon-mono whitespace-nowrap text-[11px] uppercase tracking-[0.14em]";
const NAV_BTN = "flex size-7 cursor-pointer items-center justify-center rounded-[4px] border border-agon-brd bg-agon-s1 text-agon-tx2";
const PAGE = "px-4 pb-20 pt-4 md:px-5";
import { localISO } from "@/lib/date";
import { PageSkeleton } from "@/features/shared/components/skeletons";
import { WeekSummaryStrip } from "@/features/coach/components/retours/WeekSummaryStrip";
import { PlanningBlock } from "@/features/coach/components/retours/PlanningBlock";
import { usePlannedRunKm } from "@/features/shared/hooks/usePlannedRunKm";
import { plannedKmText } from "@shared/domain/plannedRunKm";
import { useMonthlyRetours } from "@/features/shared/hooks/useMonthlyRetours";
import { useWeeklyRetours } from "@/features/shared/hooks/useWeeklyRetours";
import { useAthleteModifications } from "@/features/shared/hooks/useAthleteModifications";
// Calendrier unique (ergo 16/12) : la grille du Planning (glisser-déposer, banque,
// aperçu, « Modifier ») remplace WeekView / MonthCalendarView dans les Retours.
import { CalendarMonthView } from "../components/planning/CalendarMonthView";
import { DetailPeriodContext } from "../components/retours/DetailModal";
import { WellnessDetailView } from "../components/retours/WellnessDetailView";
import { WellnessLightBadge } from "@/features/shared/components/WellnessLightBadge";
import { useWellnessLight } from "@/features/shared/hooks/useWellnessLight";
import { useCycleAttention } from "@/features/shared/hooks/useFemaleHealth";
import { CycleAttentionNote } from "@/features/shared/components/CycleAttentionNote";
import { FemaleAlertsCard } from "@/features/coach/components/retours/CoachCyclePanel";
import { WorkoutsDetailView } from "../components/retours/WorkoutsDetailView";
import { SeancePreviewProvider } from "../components/seance/SeancePreview";
import { TestsDetailView } from "../components/retours/TestsDetailView";
import { CompetitionsDetailView } from "../components/retours/CompetitionsDetailView";
import { NutritionDetailView } from "../components/retours/NutritionDetailView";
import { UnfinishedWeekBanner } from "@/features/coach/components/retours/UnfinishedWeekBanner";
import { reviewedWeek } from "@/lib/weekValidation";
import { WeekValidationCard } from "@/features/coach/components/retours/WeekValidationCard";
import { useWeeklyCoachRetour, useUpsertWeeklyRetour, reactionEmoji } from "@/features/shared/hooks/useWeeklyCoachRetour";
import { useAuth } from "@/hooks/useAuth";
import { useWeeklyReview } from "@/features/shared/hooks/useWeeklyReview";
import { isIsoDay } from "@shared/domain/dates";
import type { SuiviView } from "@/lib/coachAthleteTabs";
import { useScrollToTarget } from "@/features/shared/hooks/useScrollToTarget";
import { useMedicalEntries } from "@/features/shared/hooks/useMedicalEntries";
import { activeInjuries, fmtInjuryDate, injuryFacts, injurySummary } from "@/lib/injuryDetails";
import { DECLARED_BY_LABEL, RECOVERY_STAGE_LABEL } from "@/features/shared/types/medical";
import { InjuryStageTrack } from "@/features/shared/components/medical/InjuryStageTrack";
import { stageOf } from "@/lib/injuryStage";
import type { EnergySessionDetail } from "@/features/shared/types/retours.types";
import { watchOrigins } from "@/lib/watchRunLabel";
import { linkFreeActivities, watchOthersAsFreeActivities, watchRunsAsFreeActivities } from "@/lib/watchFreeRuns";
import { RetoursWeekFocus } from "@/features/coach/components/retours/period/RetoursWeekFocus";
import { RetoursPeriodSection } from "@/features/coach/components/retours/period/RetoursPeriodSection";
import { RetoursCycleView } from "@/features/coach/components/retours/period/RetoursCycleView";

type ViewMode = "month" | "week" | "cycle";
type DetailView = "wellness" | "workouts" | "tests" | "competitions" | "nutrition" | null;

const DETAIL_VIEWS = ["wellness", "workouts", "tests", "competitions", "nutrition"] as const;

/** `?detail=wellness` ouvre directement le détail : utilisé par les alertes de l'accueil coach. */
function detailFromParam(raw: string | null): DetailView {
  return DETAIL_VIEWS.includes(raw as (typeof DETAIL_VIEWS)[number]) ? (raw as DetailView) : null;
}

// "retours" = calendrier unique, affiché par Planning depuis le 16/12.
type RetoursSection = "retours" | Extract<SuiviView, "sante" | "performance">;

/**
 * Suivi › Retours, Wellness ou Santé (ordinateur). La sous-vue vient de
 * l'onglet Suivi (`?view=`). Les séances réalisées s'ouvrent en aperçu centré :
 * le coach reste sur ses Retours.
 */
export default function RetoursPage({ section = "retours" }: { section?: RetoursSection }) {
  const { athleteId } = useParams<{ athleteId: string }>();
  return (
    <SeancePreviewProvider athleteId={athleteId}>
      <RetoursPageContent section={section} />
    </SeancePreviewProvider>
  );
}

/** `?week=AAAA-MM-JJ` (lien depuis le Bilan de la semaine) : ouvre cette semaine-là. */
function weekFromParam(raw: string | null, defaultDay?: string): Date {
  const d = raw && isIsoDay(raw) ? new Date(raw + "T12:00:00") : defaultDay ? new Date(defaultDay + "T12:00:00") : new Date();
  return startOfWeek(d, { weekStartsOn: 1 });
}

function RetoursPageContent({ section }: { section: RetoursSection }) {
  const navigate = useNavigate();
  const { athleteId } = useParams<{ athleteId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { goals, freeSessions, athleteProfile, sessions, blockConfig, setBlockConfig, exos, sets, completedSessions, currentWeek, wellnessHistory, nutritionLog } = useAthleteContext();
  const [localMode, setViewMode] = useState<ViewMode>("week");
  // Planning : Semaine / Mois / Cycle viennent de la barre d'onglets du haut (`?view=`), une seule rangée de boutons.
  const urlMode = searchParams.get("view");
  const viewMode: ViewMode = section === "retours"
    ? (urlMode === "month" || urlMode === "cycle" ? urlMode : "week")
    : localMode;
  // Le Planning s'ouvre sur la semaine en cours (on y programme) ; le bloc bilan prévient si cette
  // semaine n'est pas finie et propose d'aller à la semaine passée.
  const [selectedWeek, setSelectedWeek]   = useState(() => weekFromParam(searchParams.get("week")));
  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(selectedWeek));
  const [detailView, setDetailView]       = useState<DetailView>(() => detailFromParam(searchParams.get("detail")));

  /** Referme le détail et retire le paramètre d'URL, pour ne pas le réouvrir au retour. */
  const closeDetail = () => {
    setDetailView(null);
    if (searchParams.has("detail")) {
      const next = new URLSearchParams(searchParams);
      next.delete("detail");
      setSearchParams(next, { replace: true });
    }
  };

  // Blessures déclarées, en cours d'abord (l'ordre vient déjà de la requête).
  const { data: medicalEntries = [] } = useMedicalEntries(athleteId);
  const light = useWellnessLight(athleteId);
  const cycleAttention = useCycleAttention(athleteId);
  const injuries = medicalEntries.filter((e) => e.kind === "blessure");
  // `?blessure=<id>` (clic sur la notification) : cette blessure, mise en évidence.
  const targetInjury = searchParams.get("blessure");
  const targetInjuryRef = useScrollToTarget();
  const activeCount = activeInjuries(injuries).length;

  // ── Data ──────────────────────────────────────────────────────────────────
  const monthQ = useMonthlyRetours(athleteId!, selectedMonth);
  const weekQ = useWeeklyRetours(athleteId!, selectedWeek);
  const { data: monthDataRaw, isLoading: monthLoading } = monthQ;
  const { data: weekData,  isLoading: weekLoading  } = weekQ;
  const { data: modifications = [] } = useAthleteModifications(athleteId!);
  const { user } = useAuth();
  const weekStartStr = format(selectedWeek, "yyyy-MM-dd");
  const { data: retourData } = useWeeklyCoachRetour(athleteId, weekStartStr);
  const { data: weekReview } = useWeeklyReview(athleteId, weekStartStr);
  const upsertRetour = useUpsertWeeklyRetour();
  const [retourDraft, setRetourDraft] = useState("");
  // Semaine dont le brouillon a été rempli depuis la base. Un seul effet : en
  // revenant sur une semaine déjà vue, ses données sortent du cache dans le même
  // rendu que le changement de semaine ; deux effets séparés vidaient la case
  // (et « Enregistrer » aurait effacé le commentaire).
  const retourSyncedWeek = useRef<string | null>(null);
  useEffect(() => {
    if (retourSyncedWeek.current === weekStartStr) return;
    if (retourData === undefined) {
      setRetourDraft("");
      return;
    }
    setRetourDraft(retourData?.comment ?? "");
    retourSyncedWeek.current = weekStartStr;
  }, [weekStartStr, retourData]);

  const isLoading = viewMode === "month" ? monthLoading : weekLoading;
  // Km de course sur la période affichée (semaine ou mois) — hook avant tout return anticipé
  const goToReviewedWeek = () => setSelectedWeek(weekFromParam(reviewedWeek()));
  const periodStart = format(viewMode === "month" ? selectedMonth : selectedWeek, "yyyy-MM-dd");
  const periodEnd   = format(viewMode === "month" ? endOfMonth(selectedMonth) : addDays(selectedWeek, 6), "yyyy-MM-dd");
  // Assiduité : faites ÷ dues, la même règle que partout (sessionState).
  const { attendance, judged } = useAttendance(athleteId, periodStart, periodEnd);
  // Même calcul que le volume du profil : saisie + montre, une sortie comptée une fois.
  // Historique chargé dès 4 semaines avant la période : la ligne « Course » du tableau des séries remonte jusque-là.
  const { runs, outings, others: watchOthers, summaryBetween, matchByPlanned, matchByActivity } = useRunningVolume(
    athleteId, freeSessions, format(subWeeks(viewMode === "month" ? selectedMonth : selectedWeek, 4), "yyyy-MM-dd"),
  );
  const { km: runKm, watchKm: runWatchKm } = summaryBetween(periodStart, periodEnd);
  // « Garmin [modèle] » : attribution exigée là où un total inclut des km Garmin.
  const runOrigins = watchOrigins(runs, periodStart, periodEnd);
  const runPlanned = usePlannedRunKm(athleteId, periodStart, periodEnd);
  const runPlannedText = plannedKmText(runPlanned.between(periodStart, periodEnd));
  // Activités de montre déjà rattachées à une séance prévue (ex. muscu faite avec la montre) : pas de doublon en activité libre.
  const { data: planVsDone } = usePlannedVsDone(athleteId, periodStart, periodEnd);
  const linkedIds = linkedActivityIds(planVsDone);

  if (isLoading) return <PageSkeleton />;
  // Lecture en échec : le dire, plutôt qu'afficher une période vide trompeuse.
  const activeQ = viewMode === "month" ? monthQ : weekQ;
  if (activeQ.isError && !activeQ.data) {
    return (
      <div className="p-8 text-center text-[14px] text-agon-tx2">
        <p className="mb-3">Les retours de cette période n'ont pas pu être chargés.</p>
        <button
          onClick={() => void activeQ.refetch()}
          className="cursor-pointer rounded-[6px] border border-agon-brd-l bg-transparent px-4 py-2 text-agon-tx"
        >
          Réessayer
        </button>
      </div>
    );
  }

  /**
   * Pose sur chaque séance prévue l'activité de montre qui s'y rattache (étiquette, clic vers l'activité) :
   * le lien du planning (auto ou posé à la main) d'abord, sinon le rapprochement course du navigateur.
   */
  const planIndex = planVsDone ? planLinkIndex(planVsDone) : null;
  const withWatch = (list: EnergySessionDetail[]): EnergySessionDetail[] =>
    list.map((e) => ({
      ...e,
      watch_run: retoursWatchRun("energy", e.id, matchByPlanned.get(e.id), planIndex),
      plan_linked: planIndex?.linked.has(`energy:${e.id}`) ?? false,
    }));
  const withWorkoutLink = <T extends { id: string }>(list: T[]): T[] =>
    list.map((w) => ({
      ...w,
      watch_run: retoursWatchRun("workout", w.id, null, planIndex),
      plan_linked: planIndex?.linked.has(`workout:${w.id}`) ?? false,
    }));
  const weekCurrentRaw = weekData?.current_week;
  // Sorties de montre rattachées à aucune séance prévue : affichées comme activité libre du jour.
  // Activités libres saisies : rattachées à leur activité de montre (vue séance au clic).
  const freeOthers = watchOthers.filter((a) => !linkedIds.has(a.id));
  const linkedFree = linkFreeActivities(weekCurrentRaw?.free_activities ?? [], outings, freeOthers);
  const watchFree = (from: string, to: string) => [
    ...watchRunsAsFreeActivities(outings, matchByActivity, from, to),
    ...watchOthersAsFreeActivities(freeOthers.filter((a) => !linkedFree.usedOtherIds.has(a.id)), from, to),
  ];
  const weekCurrent = weekCurrentRaw
    ? {
        ...weekCurrentRaw,
        workouts: withWorkoutLink(weekCurrentRaw.workouts),
        energy_sessions: withWatch(weekCurrentRaw.energy_sessions),
        free_activities: [...linkedFree.free, ...watchFree(periodStart, periodEnd)],
      }
    : weekCurrentRaw;
  const monthData = monthDataRaw
    ? { ...monthDataRaw, workouts: withWorkoutLink(monthDataRaw.workouts), energy_sessions: withWatch(monthDataRaw.energy_sessions) }
    : monthDataRaw;

  // ── Labels ────────────────────────────────────────────────────────────────
  const monthLabel = format(selectedMonth, "MMMM yyyy", { locale: fr });
  const monthTitle = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  const weekLabel = `${format(selectedWeek, "d MMM", { locale: fr })} → ${format(addDays(selectedWeek, 6), "d MMM yyyy", { locale: fr })}`;

  const periodLabel = viewMode === "month" ? monthTitle : weekLabel;

  // ── KPI source ────────────────────────────────────────────────────────────
  const kpiData = viewMode === "month" ? monthData : null;

  const avgWellness = kpiData?.avg_wellness ?? weekCurrent?.avg_wellness ?? null;

  function calcAvgRpe(workouts: { rpe_score: number | null }[], energySessions: { completed: boolean; rpe_score: number | null }[]): string | undefined {
    const vals = [
      ...workouts.filter(w => (w as { status?: string }).status === "completed").map(w => w.rpe_score),
      ...energySessions.filter(e => e.completed).map(e => e.rpe_score),
    ].filter((v): v is number => v != null);
    if (!vals.length) return undefined;
    return `RPE ${(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)}/10`;
  }

  const avgRpeSubtitle = kpiData
    ? calcAvgRpe(kpiData.workouts, kpiData.energy_sessions)
    : weekCurrent
      ? calcAvgRpe(weekCurrent.workouts, weekCurrent.energy_sessions)
      : undefined;

  const workoutsVal = attendance && attendance.due > 0 ? attendanceText(attendance) : null;

  const testsVal = kpiData?.tests_completed
    ?? (weekCurrent ? weekCurrent.test_sessions.filter(t => t.completed).length : null);

  const compsVal = kpiData?.competitions.length
    ?? (weekCurrent ? weekCurrent.competitions.length : null);

  const nutritionLogs     = kpiData ? (monthData?.nutrition_logs ?? []) : (weekCurrent?.nutrition_logs ?? []);
  const nutritionStrategy = kpiData ? (monthData?.nutrition_strategy ?? null) : (weekCurrent?.nutrition_strategy ?? null);
  const bmr               = (athleteProfile as { base_metabolism?: number | null } | null)?.base_metabolism ?? null;
  const calLogs           = nutritionLogs.filter((l) => l.total_calories_consumed != null);

  // Réponse « blessé / malade » du wellness sur la période affichée.
  const injuryDays = (viewMode === "month" && monthData
    ? Object.entries(monthData.daily_data).map(([d, x]) => [d, x.wellness?.injuryNote ?? null] as const)
    : Object.entries(weekCurrent?.daily_wellness ?? {}).map(([d, w]) => [d, w?.injuryNote ?? null] as const)
  )
    .filter((e): e is readonly [string, string] => !!e[1])
    .sort(([a], [b]) => a.localeCompare(b));
  const avgKcal           = calLogs.length > 0
    ? Math.round(calLogs.reduce((s, l) => s + l.total_calories_consumed!, 0) / calLogs.length)
    : null;

  const firstName = ((athleteProfile as { full_name?: string | null } | null)?.full_name ?? "").trim().split(/\s+/)[0] || "L’athlète";
  if (section === "sante" && athleteId) {
    return (
      <div className={cn(PAGE, "flex flex-col")}>
        <h1 className={RETOURS_TITLE}>Santé</h1>
        <CoachSante athleteId={athleteId} firstName={firstName} bmr={bmr} />
        {/* ── Blessures ── */}
        {/* Lues dans `medical_entries` : ce que le coach voit ici est exactement ce
            que l'athlète a déclaré, détail compris. */}
        <div className="mt-6 flex flex-col gap-3">
          <SectionHead title="Blessures" />
          {injuries.length > 0 ? (
            <div className="rounded-[6px] border border-agon-erreur/[0.188] bg-agon-s1 p-3.5">
              <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.5px] text-agon-erreur">
                Blessures ({activeCount} active{activeCount > 1 ? "s" : ""})
              </div>
              {injuries.map(inj => {
                const ongoing = inj.status === "en_cours";
                return (
                  <div key={inj.id} ref={inj.id === targetInjury ? targetInjuryRef : undefined} aria-current={inj.id === targetInjury || undefined}
                    className={cn("mb-1 rounded-[4px] border bg-agon-s2 px-3 py-2", inj.id === targetInjury ? "border-agon-accent" : ongoing ? "border-agon-erreur/[0.188]" : "border-agon-succes/[0.188]")}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-agon-tx">{inj.title}</div>
                        <div className="text-[10px] text-agon-tx3">
                          {[injurySummary(inj), fmtInjuryDate(inj.date), inj.declared_by ? DECLARED_BY_LABEL[inj.declared_by] : null]
                            .filter(Boolean).join(" · ")}
                        </div>
                      </div>
                      <span className={cn(
                        "flex-none rounded-[5px] px-2 py-0.5 text-[10px] font-bold",
                        ongoing ? "bg-agon-erreur/[0.082] text-agon-erreur" : "bg-agon-succes/[0.082] text-agon-succes",
                      )}>
                        {RECOVERY_STAGE_LABEL[stageOf(inj)]}
                      </span>
                    </div>
                    {ongoing && (
                      <div className="mt-2">
                        <InjuryStageTrack entry={inj} athleteId={inj.athlete_id} canEdit />
                      </div>
                    )}
                    {injuryFacts(inj).length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {injuryFacts(inj).map(({ l, v }) => (
                          <span key={l} className="rounded-[4px] border border-agon-brd bg-agon-s1 px-[7px] py-0.5 text-[9px] text-agon-tx2">
                            {l} : {v}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[6px] border border-agon-succes/[0.188] bg-agon-s1 p-3.5 text-center">
              <span className="text-[12px] font-semibold text-agon-succes">Aucune blessure</span>
            </div>
          )}
        </div>

      </div>
    );
  }

  if (viewMode === "cycle") {
    return (
      <div className={PAGE}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className={cn(RETOURS_TITLE, "mb-1.5")}>Planning</h1>
            <div className={cn(KICK, "text-agon-accent")}>Évolution sur un cycle</div>
          </div>
        </div>
        <RetoursCycleView athleteId={athleteId} runSummary={summaryBetween} />
      </div>
    );
  }

  return (
    <div className={PAGE}>

      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={cn(RETOURS_TITLE, "mb-1.5")}>{section === "performance" ? "Performance" : "Planning"}</h1>
          <div className={cn(KICK, section === "retours" ? "text-agon-tx2" : "text-agon-accent")}>{periodLabel}</div>
        </div>

        {/* View toggle + nav */}
        <div className="flex items-center gap-2">
          {/* Semaine / Mois : bascule propre à Performance (le Planning l'a dans la barre d'onglets) */}
          {section === "performance" && <div className="flex rounded-[4px] bg-agon-s2 p-0.5">
            {(["week", "month"] as ViewMode[]).map((m) => (
              <button key={m} onClick={() => setViewMode(m)} className={cn(
                "cursor-pointer rounded-[6px] border-none px-2.5 py-1 text-[11px] [transition:all_120ms]",
                viewMode === m ? "bg-agon-s1 font-bold text-agon-tx" : "bg-transparent font-medium text-agon-tx3",
              )}>
                {m === "week" ? "Semaine" : m === "month" ? "Mois" : "Cycle"}
              </button>
            ))}
          </div>}

          {/* Navigation */}
          <button
            onClick={() => viewMode === "month"
              ? setSelectedMonth(m => subMonths(m, 1))
              : setSelectedWeek(w => subWeeks(w, 1))}
            className={NAV_BTN}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            onClick={() => viewMode === "month"
              ? setSelectedMonth(startOfMonth(new Date()))
              : setSelectedWeek(startOfWeek(new Date(), { weekStartsOn: 1 }))}
            className={cn(NAV_BTN, "px-2.5 py-[5px] text-[11px] font-semibold")}
          >
            Auj.
          </button>
          <button
            onClick={() => viewMode === "month"
              ? setSelectedMonth(m => addMonths(m, 1))
              : setSelectedWeek(w => addWeeks(w, 1))}
            className={NAV_BTN}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>


      {/* Bloc 1 : feu du matin + moyennes de la période (mêmes six chiffres en semaine et en mois) */}
      {section === "retours" && (
        <PlanningBlock
          title={viewMode === "month" ? "Moyennes du mois" : "Moyennes de la semaine"}
          hint={viewMode === "month" ? "Le feu du jour et les moyennes du mois" : "Le feu du jour et les moyennes du lundi au dimanche"}
          className="mb-4"
          collapsible
        >
          <WeekSummaryStrip
            light={<WellnessLightBadge result={light.data} loading={light.isLoading} plain />}
            items={[
              { label: "Wellness moyen", icon: <Heart size={16} />, tone: "text-agon-succes", value: avgWellness, unit: "/100", onClick: () => setDetailView("wellness") },
              { label: "Séances", icon: <Dumbbell size={16} />, tone: "text-agon-accent", value: workoutsVal, sub: [attendance?.pct != null ? `${attendance.pct} %` : null, avgRpeSubtitle].filter(Boolean).join(" · ") || undefined, onClick: () => setDetailView("workouts") },
              { label: "Tests", icon: <FlaskConical size={16} />, tone: "text-agon-amethyste", value: testsVal, onClick: () => setDetailView("tests") },
              {
                label: "Course à pied",
                icon: <Footprints size={16} />,
                tone: "text-agon-info",
                value: runKm > 0 ? runKm.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : null,
                unit: runPlannedText ? `/ ${runPlannedText.total}` : "km",
                sub: runWatchKm > 0 ? `dont ${runWatchKm.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ${runOrigins.length ? runOrigins.join(", ") : "montre"}` : undefined,
              },
              { label: "Compétitions", icon: <Trophy size={16} />, tone: "text-agon-rouge", value: compsVal, onClick: () => setDetailView("competitions") },
              { label: "Nutrition", icon: <UtensilsCrossed size={16} />, tone: "text-agon-erreur", value: avgKcal, unit: "kcal/j", onClick: () => setDetailView("nutrition") },
            ]}
          />
          {viewMode === "month" && injuryDays.length > 0 && (
            <button
              type="button"
              onClick={() => setDetailView("wellness")}
              title={injuryDays.map(([d, note]) => `${format(new Date(d + "T12:00:00"), "EEE d MMM", { locale: fr })} : ${note}`).join("\n")}
              className="mt-3 flex cursor-pointer flex-wrap items-center gap-x-2 border-none bg-transparent p-0 text-left text-[12.5px] text-agon-tx2"
            >
              <span className="rounded-full bg-agon-erreur/[0.14] px-1.5 py-px text-[11px] font-semibold text-agon-erreur">Douleur</span>
              {injuryDays.length} signalement{injuryDays.length > 1 ? "s" : ""} ce mois ·{" "}
              {injuryDays.map(([d]) => format(new Date(d + "T12:00:00"), "EEE d", { locale: fr })).join(", ")}
            </button>
          )}
          {cycleAttention.length > 0 && <div className="mt-3"><CycleAttentionNote items={cycleAttention} forCoach /></div>}
          {athleteId && <div className="mt-3"><FemaleAlertsCard athleteId={athleteId} title="Suivi de la femme · à orienter" /></div>}
        </PlanningBlock>
      )}



      {section === "retours" && (<>
      {/* Main content */}
      {viewMode === "week" && athleteId && (
        <SeancePreviewProvider athleteId={athleteId}>
          <CalendarMonthView
            layout="week"
            hideNav
            retoursWeek={weekCurrent ? { data: weekCurrent, prev: weekData?.previous_week } : undefined}
            anchor={selectedWeek}
            onAnchorChange={(d) => setSelectedWeek(startOfWeek(d, { weekStartsOn: 1 }))}
            athleteId={athleteId}
            coachId={user?.id ?? ""}
            sessions={sessions}
            blockConfig={blockConfig}
            setBlockConfig={setBlockConfig}
            exos={exos as Record<string, unknown[]>}
            sets={sets as Record<string, unknown[]>}
            completedSessions={completedSessions}
            currentWeek={currentWeek}
            wellnessHistory={wellnessHistory}
            nutritionLog={nutritionLog}
          />
        </SeancePreviewProvider>
      )}

      {/* Semaine pas finie : le bilan porte sur la semaine passée */}
      {section === "retours" && viewMode === "week" && (
        <UnfinishedWeekBanner weekStart={weekStartStr} onGoToPastWeek={goToReviewedWeek} />
      )}

      {/* Coach retour */}
      {viewMode === "week" && (
        <PlanningBlock
          className="mt-4"
          collapsible
          defaultOpen={false}
          title="Retour coach et bilan"
          hint="Ton retour de la semaine et la validation du bilan"
          aside={<>
            {weekReview?.status === "submitted" && (
              <button
                type="button"
                onClick={() => navigate(`/coach/athletes/${athleteId}/suivi?view=bilan&week=${weekStartStr}`)}
                className="cursor-pointer border-none bg-transparent p-0 text-[12px] text-agon-tx2 underline underline-offset-2"
              >
                Lire son bilan de la semaine
              </button>
            )}
            {retourData?.comment && retourDraft === retourData.comment && (
              <span className="text-[12px] text-agon-tx3">Enregistré</span>
            )}
            {retourData?.comment && (
              <span className="ml-auto flex items-center gap-[5px] text-[11px] text-agon-tx3">
                {retourData.athlete_reaction ? (
                  <>
                    Vu par l'athlète
                    <span className="text-[14px]">{reactionEmoji(retourData.athlete_reaction)}</span>
                    {retourData.reacted_at && new Date(retourData.reacted_at).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                  </>
                ) : "Pas encore vu"}
              </span>
            )}
          </>}
        >
          <textarea
            value={retourDraft}
            onChange={(e) => setRetourDraft(e.target.value)}
            placeholder="Écris ton retour sur la semaine ici… L'athlète le verra sur son accueil jusqu'à ce qu'il réagisse."
            rows={4}
            className="box-border min-h-[84px] w-full resize-y rounded-[10px] border border-agon-brd-l bg-agon-bg px-4 py-3.5 text-[14px] text-agon-tx outline-none leading-normal"
          />
          <div className="mt-2 flex justify-end">
            <button
              onClick={() => {
                if (!athleteId || !user?.id) return;
                upsertRetour.mutate({
                  athleteId,
                  coachId: user.id,
                  weekStart: weekStartStr,
                  comment: retourDraft.trim(),
                });
              }}
              disabled={upsertRetour.isPending || retourDraft.trim() === (retourData?.comment ?? "")}
              className={cn(
                "h-[38px] cursor-pointer rounded-[10px] border-none px-5 text-[14px] font-semibold",
                retourDraft.trim() !== (retourData?.comment ?? "") ? "bg-agon-accent text-agon-ink" : "bg-agon-s2 text-agon-tx3",
                upsertRetour.isPending && "opacity-60",
              )}
            >
              {upsertRetour.isPending ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
          {/* Bilan de la semaine : dans le même bloc que le retour */}
          {athleteId && (
            <WeekValidationCard
              embedded
              athleteId={athleteId}
              weekStart={weekStartStr}
              retour={retourData}
              draft={retourDraft}
              onRetourSaved={setRetourDraft}
              athleteFirstName={firstName}
              onGoToPastWeek={goToReviewedWeek}
            />
          )}
        </PlanningBlock>
      )}

      {viewMode === "month" && athleteId && (
        <PlanningBlock collapsible title="Programme du mois" hint="Clique sur un jour pour programmer ou ouvrir une séance">
        <SeancePreviewProvider athleteId={athleteId}>
          <CalendarMonthView
            layout="month"
            hideNav
            anchor={selectedMonth}
            onAnchorChange={(d) => setSelectedMonth(startOfMonth(d))}
            athleteId={athleteId}
            coachId={user?.id ?? ""}
            sessions={sessions}
            blockConfig={blockConfig}
            setBlockConfig={setBlockConfig}
            exos={exos as Record<string, unknown[]>}
            sets={sets as Record<string, unknown[]>}
            completedSessions={completedSessions}
            currentWeek={currentWeek}
            wellnessHistory={wellnessHistory}
            nutritionLog={nutritionLog}
          />
        </SeancePreviewProvider>
        </PlanningBlock>
      )}

      {/* Detail overlays */}
      <DetailPeriodContext.Provider value={{
        label: periodLabel,
        noun: viewMode === "month" ? "mois" : "semaine",
        onPrev: () => (viewMode === "month" ? setSelectedMonth(m => subMonths(m, 1)) : setSelectedWeek(w => subWeeks(w, 1))),
        onNext: () => (viewMode === "month" ? setSelectedMonth(m => addMonths(m, 1)) : setSelectedWeek(w => addWeeks(w, 1))),
      }}>
      {detailView === "wellness" && (
        <WellnessDetailView
          dailyData={
            viewMode === "month" && monthData
              ? monthData.daily_data
              : weekCurrent
                ? Object.fromEntries(
                    Object.entries(weekCurrent.daily_wellness).map(([d, w]) => [d, {
                      date: d,
                      wellness: w,
                      workouts_completed: weekCurrent.workouts.filter(wk => wk.scheduled_date === d && wk.status === "completed").length,
                      has_competition: false,
                      has_test: false,
                    }])
                  )
                : {}
          }
          avgWellness={avgWellness}
          sleepGoals={{
            bedtime:        goals.sleepBedtime,
            wakeup:         goals.sleepWakeup,
            durationTarget: goals.sleepTarget,
          }}
          onClose={closeDetail}
        />
      )}
      {detailView === "workouts" && (
        <WorkoutsDetailView
          workouts={
            viewMode === "month"
              ? (monthData?.workouts ?? [])
              : (weekCurrent?.workouts.map(w => ({
                  ...w,
                  session_type: "muscu" as const,
                })) ?? [])
          }
          energySessions={
            viewMode === "month"
              ? (monthData?.energy_sessions ?? [])
              : (weekCurrent?.energy_sessions ?? [])
          }
          from={periodStart}
          to={periodEnd}
          judged={judged}
          onClose={closeDetail}
        />
      )}
      {detailView === "tests" && (
        <TestsDetailView
          tests={
            viewMode === "month"
              ? (monthData?.test_sessions ?? [])
              : (weekCurrent?.test_sessions ?? [])
          }
          onClose={closeDetail}
        />
      )}
      {detailView === "competitions" && (
        <CompetitionsDetailView
          competitions={
            viewMode === "month"
              ? (monthData?.competitions ?? [])
              : (weekCurrent?.competitions ?? [])
          }
          onClose={closeDetail}
        />
      )}
      {detailView === "nutrition" && (
        <NutritionDetailView
          logs={nutritionLogs}
          strategy={nutritionStrategy}
          bmr={bmr}
          onClose={closeDetail}
        />
      )}
      </DetailPeriodContext.Provider>

      {/* ── Modifications planning athlète ── */}
      {modifications.length > 0 && (
        <div className="mt-6">
          <div className="mb-3">
            <SectionHead
              n={1}
              title="Modifications planning athlète"
              right={<span className="agon-mono rounded-full bg-agon-alerte px-[9px] py-0.5 text-[11px] text-agon-ink">{modifications.length}</span>}
            />
          </div>
          <div className="flex flex-col gap-2">
            {modifications.map((mod) => {
              const isAlert   = mod.coachAlert;
              const hasBonus  = mod.athleteModifications !== null;
              const dateLabel = new Date(mod.scheduledDate + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
              const origLabel = mod.rescheduledByAthlete && mod.originalScheduledDate !== mod.scheduledDate
                ? new Date(mod.originalScheduledDate + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
                : null;
              const bonusSetsCount = mod.athleteModifications?.bonusSets?.reduce((n, b) => n + b.sets.length, 0) ?? 0;
              const customExCount  = countAddedExercises(mod.athleteModifications);

              return (
                <div
                  key={mod.id}
                  className={cn("rounded-[6px] border bg-agon-s1 px-3.5 py-3", isAlert ? "border-agon-alerte/40" : "border-agon-brd")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-bold text-agon-tx">{mod.sessionName}</div>
                      <div className="mt-0.5 text-[11px] text-agon-tx3">
                        {dateLabel}
                        {origLabel && <span className="text-agon-alerte"> · Décalée du {origLabel}</span>}
                      </div>
                      {mod.rescheduleReason && (
                        <div className="mt-1 text-[11px] italic text-agon-tx3">
                          « {mod.rescheduleReason} »
                        </div>
                      )}
                      {hasBonus && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {bonusSetsCount > 0 && (
                            <span className="rounded-[6px] border border-agon-alerte/25 bg-agon-alerte/10 px-2 py-0.5 text-[10px] text-agon-alerte">
                              +{bonusSetsCount} série{bonusSetsCount > 1 ? "s" : ""} bonus
                            </span>
                          )}
                          {customExCount > 0 && (
                            <span className="rounded-[6px] border border-agon-info/25 bg-agon-info/10 px-2 py-0.5 text-[10px] text-agon-info">
                              +{customExCount} exercice{customExCount > 1 ? "s" : ""} ajouté{customExCount > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-none flex-col items-end gap-1">
                      {isAlert && (
                        <span className="rounded-[6px] border border-agon-alerte/40 bg-agon-alerte/15 px-[7px] py-0.5 text-[9px] font-bold text-agon-alerte">
                          À vérifier
                        </span>
                      )}
                      <SessionStatusBadge status={sessionDisplayStatus({ status: mod.status, date: mod.scheduledDate, cancel_kind: mod.cancelled ? "athlete" : undefined })} reason={mod.cancelReason} size="sm" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      </>)}

      {/* ── Suivi › Performance : volume muscu et course, perfs à valider (sortis du calendrier, 16/12) ── */}
      {section === "performance" && (<>
      {/* Semaine : séries par muscle puis course, de la semaine choisie. Mois : le comparatif semaine par semaine. */}
      {viewMode === "month" ? (
        <div className="mt-6 flex flex-col gap-3">
          <SectionHead n={1} title="Le mois semaine par semaine" />
          {monthData ? (
            <RetoursPeriodSection
              athleteId={athleteId}
              from={format(selectedMonth, "yyyy-MM-dd")}
              to={format(endOfMonth(selectedMonth), "yyyy-MM-dd")}
              data={monthData}
              runSummary={summaryBetween}
              hideHealth
            />
          ) : (
            <div className="py-4 text-center text-[12px] text-agon-tx3">Chargement du mois…</div>
          )}
        </div>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-3">
            <SectionHead n={1} title="Musculation" />
            <RetoursWeekFocus athleteId={athleteId} monday={weekStartStr} />
          </div>
          {athleteId && <RetoursRunVolume athleteId={athleteId} n={2} monday={weekStartStr} />}
        </>
      )}

      {/* ── Performances à valider (venues de Profil général, chantier ergo 3) ── */}
      {athleteId && (
        <div className="mt-6 flex flex-col gap-3">
          <SectionHead n={viewMode === "month" ? 2 : 3} title="Performances à valider" />
          <CoachPerfNotification coachId={athleteId} athleteId={athleteId} C={C} />
        </div>
      )}

      </>)}

    </div>
  );
}

/** Course à pied de la semaine choisie (km, sorties, autres activités). */
function RetoursRunVolume({ athleteId, n, monday }: { athleteId: string; n: number; monday: string }) {
  const { freeSessions } = useAthleteContext();
  const { volume, outings, others, isLoading } = useRunningVolume(athleteId, freeSessions);
  const range = runningWeeksRange();
  const { runs: planned } = usePlannedRunKm(athleteId, range.from, range.to);
  return (
    <div className="mt-6 flex flex-col gap-3">
      <SectionHead n={n} title="Course à pied" />
      <RunningVolumeCard
        volume={volume}
        outings={outings}
        others={others}
        isLoading={isLoading}
        planned={planned}
        activityHref={(id) => `/coach/athletes/${athleteId}/seance/${id}`}
        monday={monday}
      />
    </div>
  );
}

type ChroniquePeriod = Extract<SantePeriod, "7" | "28" | "90" | "cycle">;
const CHRONIQUE_PERIODS: ReadonlyArray<readonly [ChroniquePeriod, string]> = [["7", "7 j"], ["28", "28 j"], ["90", "3 mois"], ["cycle", "Cycle"]];
const CYCLE_LEVELS: CycleLevel[] = ["macro", "meso", "cycle"];

/**
 * Santé côté coach, en deux temps (?sante=jour|chronique) :
 * Jour = ce matin (feu, mesures, saisie, nuit, alimentation du jour) ;
 * Chronique = l'évolution sur une période (VFC, FC de repos, wellness, courbatures, sommeil, alimentation).
 */
function CoachSante({ athleteId, firstName, bmr }: { athleteId: string; firstName: string; bmr: number | null }) {
  const [params, setParams] = useSearchParams();
  const mode = params.get("sante") === "chronique" ? "chronique" : "jour";
  // Mode et période dans l'adresse : ils tiennent si la page se recharge.
  const period: ChroniquePeriod = CHRONIQUE_PERIODS.find(([k]) => k === params.get("periode"))?.[0] ?? "28";
  const setParam = (k: string, v: string) => setParams((p) => { const n = new URLSearchParams(p); n.set(k, v); return n; }, { replace: true });
  const setMode = (m: "jour" | "chronique") => setParam("sante", m);
  // Période « Cycle » : les cycles cochés dans le menu (?niveau=macro|meso|cycle&cycles=id,id), sinon le cycle en cours.
  const level: CycleLevel = CYCLE_LEVELS.find((l) => l === params.get("niveau")) ?? "cycle";
  const cycleIds = (params.get("cycles") ?? "").split(",").filter(Boolean);
  const [pickerOpen, setPickerOpen] = useState(false);
  const setPeriod = (p: ChroniquePeriod) => {
    setParam("periode", p);
    if (p === "cycle") setPickerOpen(true);
  };
  const applyCycles = (l: CycleLevel, ids: string[]) => setParams((p) => {
    const n = new URLSearchParams(p);
    n.set("niveau", l);
    if (ids.length) n.set("cycles", ids.join(",")); else n.delete("cycles");
    return n;
  }, { replace: true });
  const cyc = useCycleRange(period === "cycle" ? athleteId : "", level, cycleIds);
  const cycRange = period === "cycle" ? cyc.data ?? null : null;

  const head = (
    <div className="mb-1 flex flex-wrap items-center gap-4">
      <Segmented<"jour" | "chronique"> value={mode} options={[{ value: "jour", label: "Jour" }, { value: "chronique", label: "Chronique" }]} onChange={setMode} width={96} ariaLabel="Jour ou chronique" />
      {mode === "chronique" && (
        <div className="flex items-center gap-3">
          <span className="text-[12.5px] text-agon-tx3">Période</span>
          <div className="w-[400px]"><PeriodTabs value={period} onChange={(p) => setPeriod(p as ChroniquePeriod)} options={CHRONIQUE_PERIODS} /></div>
        </div>
      )}
      {mode === "chronique" && period === "cycle" && (
        <div className="flex items-center gap-3">
          <CyclePicker athleteId={athleteId} level={level} ids={cycleIds} label={cycRange?.label ?? null}
            open={pickerOpen} onOpenChange={setPickerOpen} onApply={applyCycles} />
          {cycRange && <span className="text-[12.5px] text-agon-tx2">{cycRange.days} jours</span>}
        </div>
      )}
    </div>
  );

  if (mode === "jour") {
    return (
      <>
        {head}
        <AthleteSantePage
          coachView={{ firstName }}
          period="day"
          top={
            <section className="mb-3 flex flex-col gap-2.5">
              <SanteKicker n={1}>Ce matin · ressenti et mesures</SanteKicker>
              <CoachWellnessPanel athleteId={athleteId} firstName={firstName} mode="jour" onChronique={() => setMode("chronique")} />
            </section>
          }
          montreTitle={<SanteKicker n={2} style={{ marginTop: 14 }}>Sommeil · cette nuit</SanteKicker>}
          bottom={<NutritionPeriod athleteId={athleteId} firstName={firstName} n={3} period="day" bmr={bmr} />}
        />
      </>
    );
  }

  if (period === "cycle" && !cycRange) {
    return (
      <>
        {head}
        <div className="py-6 text-[13px] text-agon-tx3">
          {cyc.isLoading ? "Chargement des cycles…" : `Aucun ${CYCLE_LEVEL_NAME[level][0]} commencé pour ${firstName} : à créer dans Planning.`}
        </div>
      </>
    );
  }

  return (
    <SanteRangeContext.Provider value={cycRange}>
      {head}
      <AthleteSantePage
        coachView={{ firstName }}
        period={period}
        top={
          <CoachWellnessPanel athleteId={athleteId} firstName={firstName} mode="chronique" part="mesures" span={period}
            wellnessSlot={<WellnessTrend athleteId={athleteId} firstName={firstName} n={2} period={period} />} />
        }
        montreTitle={<SanteKicker n={3} style={{ marginTop: 14 }}>Sommeil</SanteKicker>}
        bottom={
          <>
            <NutritionPeriod athleteId={athleteId} firstName={firstName} n={4} period={period} bmr={bmr} />
            <CoachWellnessPanel athleteId={athleteId} firstName={firstName} mode="chronique" part="courbatures" span={period} />
          </>
        }
      />
    </SanteRangeContext.Provider>
  );
}

import { isUnconfirmed, UNCONFIRMED_LABEL } from "@shared/domain/sessionEntry";
import { sessionPainText } from "@/lib/sessionPain";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { WatchRunTag } from "@/features/shared/components/WatchRunTag";
import { isToday, format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { sessionDisplayStatus, SESSION_STATUS_LABEL, type SessionDisplayStatus, isDoneStatus, isOutStatus, isUnansweredStatus } from "@/lib/sessionStatus";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { Check, X, ChevronDown, ChevronUp, Heart, Hourglass, Plus } from "lucide-react";
import { C } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { localISO } from "@/lib/date";
import { wellnessView } from "@/lib/wellness";
import { WELLNESS_ITEMS, WELLNESS_ITEM_LABEL } from "@shared/domain/wellness";
import { exerciseMark, groupExercisesByBloc } from "@/lib/blocGroups";
import { BlocFrame } from "./BlocFrame";
import { DayDetailPanel } from "./DayDetailPanel";
import { LinkActivityButton } from "./LinkActivityDialog";
import { SessionEvolutionDrawer } from "./SessionEvolutionDrawer";
import { VideoRequestsPill } from "./VideoRequestsList";
import { ROLE_COLOR, ROLE_LABEL_FR } from "@/features/coach/components/energy/energyLabels";
import { formatS, formatTarget } from "@/lib/energy/formatTarget";
import type { WeeklyRetourData, WellnessDay, EnergyStepLog, FreeActivityDetail } from "@/features/shared/types/retours.types";
import { useOpenLinkedActivity } from "@/features/coach/hooks/useOpenLinkedActivity";
import { useSeancePreview } from "@/features/coach/components/seance/SeancePreview";
import { dayThemeChipLabel, dayThemeColors, dayThemeFullLabel, isDayThemeEmpty, type DayThemeLike } from "@/lib/dayTheme";

type DayWorkout = WeeklyRetourData["workouts"][number];
type DayEnergy  = WeeklyRetourData["energy_sessions"][number];
type DayTest    = WeeklyRetourData["test_sessions"][number];

/** Type de test : filet 19 % du résultat ouvert, pastille 12,5 %. */
const TEST_TYPE_TONE: Record<string, { border: string; badge: string }> = {
  musculation: { border: "border-agon-accent/[0.188]", badge: "bg-agon-accent/[0.125] text-agon-accent" },
  endurance:   { border: "border-agon-info/[0.188]",   badge: "bg-agon-info/[0.125] text-agon-info" },
  vitesse:     { border: "border-agon-erreur/[0.188]", badge: "bg-agon-erreur/[0.125] text-agon-erreur" },
  puissance:   { border: "border-agon-alerte/[0.188]", badge: "bg-agon-alerte/[0.125] text-agon-alerte" },
  souplesse:   { border: "border-agon-succes/[0.188]", badge: "bg-agon-succes/[0.125] text-agon-succes" },
};
const TEST_TYPE_OTHER = { border: "border-agon-pierre/[0.188]", badge: "bg-agon-pierre/[0.125] text-agon-pierre" };

/** Liseré gauche (3 px) d'une carte, couleur de la famille de séance. */
const BAR = {
  muscu:  "shadow-[inset_3px_0_0_var(--agon-accent)]",
  energy: "shadow-[inset_3px_0_0_var(--agon-info)]",
  test:   "shadow-[inset_3px_0_0_var(--agon-amethyste)]",
  free:   "shadow-[inset_3px_0_0_var(--agon-succes)]",
} as const;

const ROW_HEAD = "flex flex-col items-start gap-[7px] py-[9px] pl-3 pr-[9px]";
const MINI = "tabular-nums flex-none text-[9.5px]";

/** Douleur de séance (fin de séance) : repère court, détail dans le panneau du jour. */
function PainMini({ levels }: { levels?: Record<string, number> | null }) {
  const text = sessionPainText(levels);
  if (!text) return null;
  // ≤ 3/10 : à garder à l'œil (orange) ; ≥ 4/10 : à regarder (rouge)
  const max = Math.max(0, ...Object.values(levels ?? {}));
  return <span title={"Douleur pendant la séance : " + text} className={cn(MINI, "font-semibold", max >= 4 ? "text-agon-erreur" : "text-agon-alerte")}>DOULEUR {max}/10</span>;
}
const CHECK_DONE = "text-[8px] font-bold text-agon-succes";
const CHECK_PARTIAL = "text-[8px] font-bold text-agon-alerte";

export interface DayItem {
  kind: "workout" | "energy";
  id:   string;
  node: React.ReactNode;
}

export interface DayColumnProps {
  date:                   string;
  workouts:               DayWorkout[];
  energy:                 DayEnergy[];
  tests:                  DayTest[];
  wellness:               WellnessDay | null;
  previousWorkouts?:      DayWorkout[];
  rescheduledWorkoutIds?: Set<string>;
  rescheduledEnergyIds?:  Set<string>;
  freeActivities?:        FreeActivityDetail[];
  /** Pour ouvrir la vue évolutive (Prévu / Réalisé / Séance +1) */
  athleteId?:             string;
  /** Habille une séance (ex. la rendre glissable dans le Planning). Garder `key={id}`. */
  renderItem?:            (kind: "workout" | "energy" | "test", id: string, node: React.ReactElement) => React.ReactNode;
  /**
   * Range ensemble muscu + énergie du jour (déjà passées par `renderItem`), ex. pour réunir
   * les séances d'un enchaînement dans un seul cadre. Absent : muscu puis énergie, chacune dans sa liste.
   */
  arrangeItems?:          (items: DayItem[]) => React.ReactNode;
  /** Planning : bandeaux en tête du jour (compétitions, événements de l'athlète). */
  topSlot?:               React.ReactNode;
  /** Clic sur l'en-tête du jour (ex. ouvrir le panneau du jour dans le Planning). */
  onHeaderClick?:         () => void;
  /** Planning : « + » en bas du jour, ajoute une séance ou un test à cette date. */
  onAddSession?:          () => void;
  /** Thème du jour posé par le coach : visible sur l'en-tête, sans clic. */
  dayTheme?:              DayThemeLike | null;
}

// ── Status color helper ───────────────────────────────────────────────────────

type StatusTone = { card: string; pill: string; label: string; filled: boolean };

function statusColors(st: SessionDisplayStatus, rescheduled = false): StatusTone {
  // Charte statuts (src/lib/sessionStatus.ts) : pleine verte « Faite » (ou en partie),
  // pleine rouge « Manquée », contour discret « À faire » / « À confirmer » / « Annulée ».
  const label = SESSION_STATUS_LABEL[st];
  // Fond léger : vert si faite, rouge si le jour est passé sans la faire ; « À faire » reste neutre (chantier ergonomie 17/12).
  if (isDoneStatus(st))      return { card: "border-agon-succes/[0.25] bg-agon-succes/[0.07]", pill: "bg-agon-succes", label, filled: true };
  if (st === "missed")       return { card: "border-agon-erreur/[0.25] bg-agon-erreur/[0.07]", pill: "bg-agon-erreur", label, filled: true };
  if (st === "to_confirm")   return { card: "border-agon-erreur/[0.25] bg-agon-erreur/[0.04]", pill: "", label, filled: false };
  if (rescheduled)           return { card: "border-agon-brd-l bg-agon-s2", pill: "", label: "Déplacée", filled: false };
  if (isOutStatus(st))       return { card: "border-agon-brd bg-agon-s2",   pill: "", label, filled: false };
  return                            { card: "border-agon-brd-l bg-agon-s2", pill: "", label, filled: false };
}

function StatusPill({ cols }: { cols: StatusTone }) {
  return (
    <span className={cn(
      "flex-none whitespace-nowrap rounded-full text-[11px] font-medium",
      cols.filled
        ? cn("px-[9px] py-1 text-agon-ink", cols.pill)
        : "border border-agon-sable/30 bg-transparent px-2 py-0.5 text-agon-tx2",
      "leading-[1.3]",
    )}>{cols.label}</span>
  );
}

/** Ligne titre d'une carte de séance : point de type + nom sur deux lignes. */
function CardTitle({ dot, done, children }: { dot: string; done: boolean; children: React.ReactNode }) {
  return (
    <span className={cn("flex min-w-0 items-start gap-1.5 text-[12px] font-medium leading-[15.5px]", done ? "text-agon-tx" : "text-agon-tx2")}>
      <span aria-hidden className={cn("mt-[4.5px] size-1.5 flex-none rounded-full", dot)} />
      <span className="line-clamp-2 min-w-0">{children}</span>
    </span>
  );
}

const cardShell = (cols: StatusTone, bar: string) => cn("group relative overflow-hidden rounded-[9px] border", cols.card, bar);
/** « Délier » n'est utile qu'à l'occasion : visible au survol de la carte seulement. */
const HOVER_ONLY = "flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100";

/** RPE : rouge à partir de 8, orange à partir de 6. */
/** « Séance validée si… » : la réponse de l'athlète, en une ligne. */
function CriterionLine({ text, met }: { text?: string | null; met?: boolean | null }) {
  if (!text) return null;
  return (
    <div className="text-[9px] text-agon-tx3 [overflow-wrap:anywhere]">
      Critère : <span className={cn("font-semibold", met == null ? "text-agon-tx3" : met ? "text-agon-succes" : "text-agon-alerte")}>{met == null ? "pas de réponse" : met ? "oui" : "non"}</span> · {text}
    </div>
  );
}

const rpeText = (rpe: number) => (rpe >= 8 ? "text-agon-rouge" : rpe >= 6 ? "text-agon-alerte" : "text-agon-tx3");

function StatusIcon({ status }: { status: string }) {
  if (status === "completed") return <Check size={10} color={C.g} />;
  if (status === "partial")   return <Check size={10} color={C.tx3} />;
  if (status === "planned" || status === "in-progress") return <Hourglass size={10} color={C.tx3} />;
  return <X size={10} color={C.tx3} />;
}

// ── Wellness mini-block ───────────────────────────────────────────────────────

function WellnessBlock({ wellness, onClick }: { wellness: WellnessDay; onClick: () => void }) {
  // Score recalculé par le domaine (le `score` reçu n'est pas lu : il valait 0
  // quand il manquait). Le feu du matin est le seul verdict coloré (29/11) : la note /100 reste neutre.
  // Note et 5 réponses toujours visibles, sur leur propre ligne : dans l'en-tête, la pastille
  // de thème poussait la note hors du cadre (retour d'Hugo du 22/12).
  const { items, score } = wellnessView(wellness);
  const answers = WELLNESS_ITEMS.map((k) => `${WELLNESS_ITEM_LABEL[k]} ${items[k] ?? "—"}`).join(" · ");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Wellness du jour : ${score ?? "—"} sur 100. Voir le détail`}
      title={`Wellness du jour — ${answers}`}
      className="flex w-full cursor-pointer flex-col gap-1.5 rounded-[9px] border border-agon-brd-l bg-agon-s1 px-1.5 py-1.5 text-left hover:bg-agon-s2"
    >
      <span className="flex w-full items-center gap-1 whitespace-nowrap">
        <span className="text-[10px] tracking-tight text-agon-tx2">Wellness</span>
        <span className="ml-auto flex flex-none items-baseline gap-0.5">
          <span className="tabular-nums text-[15px] font-semibold leading-none text-agon-tx">{score ?? "—"}</span>
          <span className="tabular-nums text-[9.5px] text-agon-tx3">/100</span>
        </span>
      </span>
      <span className="grid w-full grid-cols-5 gap-0.5 border-t border-agon-brd pt-1 text-center tabular-nums text-[11px] text-agon-tx">
        {WELLNESS_ITEMS.map((k) => (
          <span key={k} title={`${WELLNESS_ITEM_LABEL[k]} : ${items[k] ?? "—"} / 5`}>{items[k] ?? "—"}</span>
        ))}
      </span>
    </button>
  );
}

/** Jour passé ou en cours sans wellness : on le dit, au lieu de laisser un vide. */
function WellnessMissing() {
  return (
    <div title="Wellness non rempli" className="flex items-center gap-1 rounded-[9px] border border-dashed border-agon-brd px-2 py-1.5 text-[11px] text-agon-tx3">
      <Heart size={11} aria-hidden className="flex-none" />
      <span className="min-w-0 truncate">Wellness</span>
      <span className="ml-auto">—</span>
    </div>
  );
}

// ── Workout row ───────────────────────────────────────────────────────────────

function WorkoutRow({ workout, day, prevWorkout, isRescheduled, onShowDetail, onOpenEvolution, athleteId }: { workout: DayWorkout; day: string; prevWorkout?: DayWorkout | null; isRescheduled?: boolean; onShowDetail: () => void; onOpenEvolution?: () => void; athleteId?: string }) {
  const [open, setOpen] = useState(false);
  const done = workout.status === "completed";
  const shown = sessionDisplayStatus({ ...workout, kind: "workout", date: day });
  const cols = statusColors(shown, isRescheduled);
  const perfCount = workout.performed_exercises.length;
  // Séries prévues non faites (seulement si l'athlète a saisi sa séance)
  const skipped = done && perfCount > 0
    ? Math.max(0, workout.planned_exercises.reduce((a, p) => a + (p.sets || 0), 0)
        - workout.performed_exercises.reduce((a, p) => a + p.sets.filter(st => st.done).length, 0))
    : 0;

  return (
    <div className={cardShell(cols, BAR.muscu)}>
      {/* Header */}
      <div
        onClick={onOpenEvolution ?? (done ? () => setOpen(v => !v) : undefined)}
        title={onOpenEvolution ? "Récap de la séance et séance suivante" : undefined}
        className={cn(ROW_HEAD, onOpenEvolution || done ? "cursor-pointer" : "cursor-default")}
      >
        <CardTitle dot="bg-agon-accent" done={done}>{workout.session_name}</CardTitle>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-[5px]">
        <StatusPill cols={cols} />
        {(isUnansweredStatus(shown) || workout.plan_linked) && (
          <span className={isUnansweredStatus(shown) ? "flex" : HOVER_ONLY}>
          <LinkActivityButton
            athleteId={athleteId}
            planned={{ kind: "workout", id: workout.id, date: day, label: workout.session_name }}
            linked={!!workout.plan_linked}
            size={8}
          />
          </span>
        )}
        <span className="flex-1" />
        <VideoRequestsPill requests={workout.video_requests} />
        {done && workout.rpe_score != null && (
          <span className={cn(MINI, rpeText(workout.rpe_score))}>RPE {workout.rpe_score}</span>
        )}
        <PainMini levels={workout.pain_levels} />
        {skipped > 0 && (
          <span title="Séries prévues non faites" className={cn(MINI, "font-semibold text-agon-alerte")}>{skipped} SAUTÉE{skipped > 1 ? "S" : ""}</span>
        )}
        {done && (
          <span
            onClick={onOpenEvolution ? (e) => { e.stopPropagation(); setOpen(v => !v); } : undefined}
            className={cn("flex flex-none", onOpenEvolution && "-m-0.5 p-0.5")}
          >
            {open ? <ChevronUp size={9} color={C.tx3} /> : <ChevronDown size={9} color={C.tx3} />}
          </span>
        )}
        </div>
      </div>

      {/* Expanded: summary + voir le détail */}
      {done && open && (() => {
        return (
          <div className="flex flex-col gap-1 border-t border-agon-succes/[0.188] px-[7px] py-1.5">
            {workout.duration_s != null && (
              <div className="text-[9px] text-agon-tx3">{Math.round(workout.duration_s / 60)} min</div>
            )}
            <CriterionLine text={workout.criterion} met={workout.criterion_met} />
            {workout.notes && (
              <div className="text-[9px] italic text-agon-tx3">« {workout.notes} »</div>
            )}
            {/* Quick summary of performed exercises */}
            {workout.performed_exercises.length > 0 && (
              <div className="flex flex-col gap-0.5">
                {workout.performed_exercises.slice(0, 4).map((ex) => {
                  const bestSet = ex.sets.reduce((best, s) => (s.kg ?? 0) > (best.kg ?? 0) ? s : best, ex.sets[0]);
                  return (
                    <div key={ex.exercise_id} className="flex items-center gap-1 text-[9px]">
                      <span className="flex-1 truncate font-semibold text-agon-tx">{ex.exercise_name}</span>
                      <span className="flex-none text-agon-tx2">
                        {bestSet.kg != null ? `${bestSet.kg}kg` : "—"} × {bestSet.reps ?? "—"}
                      </span>
                      <span className="flex-none text-agon-tx3">{ex.sets.length}s</span>
                    </div>
                  );
                })}
                {workout.performed_exercises.length > 4 && (
                  <span className="text-[8px] text-agon-tx3">+{workout.performed_exercises.length - 4} autres</span>
                )}
              </div>
            )}
            {/* Comments indicators */}
            {workout.exercise_comments.length > 0 && (
              <div className="text-[8px] text-agon-accent">{workout.exercise_comments.length} com. coach</div>
            )}
            {(workout.athlete_session_comment || Object.keys(workout.athlete_exercise_comments ?? {}).length > 0) && (
              <div className="text-[8px] text-agon-alerte">
                {[
                  workout.athlete_session_comment ? "séance" : "",
                  Object.keys(workout.athlete_exercise_comments ?? {}).length > 0
                    ? `${Object.keys(workout.athlete_exercise_comments ?? {}).length} exo`
                    : "",
                ].filter(Boolean).join(" + ")} (athlète)
              </div>
            )}
            {/* Voir le détail link */}
            <div
              onClick={(e) => { e.stopPropagation(); onShowDetail(); }}
              className="mt-0.5 cursor-pointer border-t border-agon-brd py-1 text-center text-[9px] font-bold text-agon-accent"
            >
              Voir le détail →
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ── Energy step row (compact) ─────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function EnergyStepRow({ step, log, index }: { step: any; log: Record<string, EnergyStepLog> | null; index: number }) {
  const id    = step.id ?? String(index);
  const entry = log?.[id];

  if (step.type === "interval") {
    const rc  = ROLE_COLOR[step.role as string] ?? C.pierre;
    const dur = step.duration?.kind === "time"     ? formatS(step.duration.value ?? 0)
              : step.duration?.kind === "distance" ? `${step.duration.value ?? 0} m`
              : "Lap";
    const tgt = step.target ? formatTarget(step.target) : null;

    return (
      <div className="px-1 py-[3px]">
        <div className="flex items-center gap-1.5">
          <div className="h-5 w-0.5 flex-none rounded-[1px]" style={{ background: rc }} />
          <span className="text-[9px] font-bold" style={{ color: rc }}>{ROLE_LABEL_FR[step.role as string] ?? step.role}</span>
          <span className="text-[9px] text-agon-tx">{dur}</span>
          {tgt && tgt !== "Libre" && <span className="text-[8px] text-agon-tx3">{tgt}</span>}
          <div className="ml-auto flex-none">
            {entry?.status === "done"    && <span className={CHECK_DONE}>✓</span>}
            {entry?.status === "partial" && <span className={CHECK_PARTIAL}>~</span>}
            {!entry && log !== null      && <span className="text-[8px] text-agon-tx3">—</span>}
          </div>
        </div>
        {entry?.status === "partial" && entry.comment && (
          <div className="mt-0.5 pl-2 text-[8px] italic text-agon-alerte">
            {entry.comment}
          </div>
        )}
      </div>
    );
  }

  // Group
  return (
    <div className="rounded-[4px] bg-agon-info/[0.06] px-1 py-[3px]">
      <div className="flex items-center gap-1.5">
        <span className="text-[9px] font-extrabold text-agon-info">× {step.repeat}</span>
        <span className="text-[8px] text-agon-tx3">{(step.children as unknown[])?.length ?? 0} étapes</span>
        <div className="ml-auto">
          {entry?.status === "done"    && <span className={CHECK_DONE}>✓</span>}
          {entry?.status === "partial" && <span className={CHECK_PARTIAL}>~</span>}
        </div>
      </div>
      {entry?.status === "partial" && entry.comment && (
        <div className="mt-0.5 text-[8px] italic text-agon-alerte">
          {entry.comment}
        </div>
      )}
    </div>
  );
}

// ── Energy row ────────────────────────────────────────────────────────────────

function EnergyRow({ session, day, isRescheduled, athleteId }: { session: DayEnergy; day: string; isRescheduled?: boolean; athleteId?: string }) {
  const [open, setOpen] = useState(false);
  // Liée à une sortie de montre : le clic ouvre l'activité réalisée.
  const openLinked = useOpenLinkedActivity(athleteId, "Retours");
  const toActivity = () => openLinked({ type: "energy", id: session.id }, { watchRun: session.watch_run });
  const done     = session.status === "completed";
  const shown    = sessionDisplayStatus({ ...session, kind: "energy", date: day, energy_sessions: { intervals: session.intervals } });
  const cols     = statusColors(shown, isRescheduled);
  const hasSteps = (session as { intervals?: unknown[] }).intervals?.length ?? 0 > 0;
  const hasDetail = done || session.note || session.duration_min != null;

  return (
    <div className={cardShell(cols, BAR.energy)}>
      {/* Header */}
      <div
        onClick={() => { if (!toActivity() && hasDetail) setOpen(v => !v); }}
        title={session.watch_run ? "Ouvrir l’activité réalisée (FC, allure, tours)" : undefined}
        className={cn(ROW_HEAD, hasDetail || session.watch_run ? "cursor-pointer" : "cursor-default")}
      >
        <CardTitle dot="bg-agon-info" done={done}>{session.session_label}</CardTitle>
        <div className="flex w-full min-w-0 flex-wrap items-center gap-[5px]">
        {session.watch_run ? <WatchRunTag match={session.watch_run} size={8} /> : <StatusPill cols={cols} />}
        {((isUnansweredStatus(shown) && !session.watch_run) || session.plan_linked) && (
          <span className={isUnansweredStatus(shown) ? "flex" : HOVER_ONLY}>
          <LinkActivityButton
            athleteId={athleteId}
            planned={{ kind: "energy", id: session.id, date: day, label: session.session_label }}
            linked={!!session.plan_linked}
            size={8}
          />
          </span>
        )}
        <span className="flex-1" />
        {session.rpe_score != null && (
          <span className={cn(MINI, rpeText(session.rpe_score))}>
            RPE {session.rpe_score}
          </span>
        )}
        <PainMini levels={session.pain_levels} />
        {hasDetail && (open ? <ChevronUp size={9} color={C.tx3} /> : <ChevronDown size={9} color={C.tx3} />)}
        </div>
        {/* Liée à la montre : le clic ouvre l'activité, le commentaire reste lisible ici. */}
        {session.watch_run && session.note && (
          <div className="w-full text-[9px] italic leading-snug text-agon-tx2">« {session.note} »</div>
        )}
      </div>

      {/* Expanded: step log */}
      {open && (
        <div className={cn("flex flex-col gap-0.5 border-t px-[7px] py-1.5", done ? "border-agon-succes/[0.188]" : "border-agon-brd")}>
          {/* Duration: actual vs planned */}
          {(session.actual_duration_min != null || session.duration_min != null) && (
            <div className="mb-0.5 text-[9px] text-agon-tx3">
              {session.actual_duration_min != null
                ? <>{session.actual_duration_min} min réalisées{session.duration_min != null && session.actual_duration_min !== session.duration_min && <span className="text-agon-tx3"> / {session.duration_min} min prévues</span>}{isUnconfirmed(session.planned_fields, "duree") && <span className="text-agon-alerte"> · {UNCONFIRMED_LABEL}</span>}</>
                : <>{session.duration_min} min prévues</>
              }
            </div>
          )}
          {session.actual_distance_km != null ? (
            <div className="mb-0.5 text-[9px] text-agon-tx3">
              {session.actual_distance_km} km réalisés
              {isUnconfirmed(session.planned_fields, "distance") && <span className="text-agon-alerte"> · {UNCONFIRMED_LABEL}</span>}
            </div>
          ) : session.distance_m != null && session.distance_m > 0 && (
            <div className="mb-0.5 text-[9px] text-agon-tx3">{(session.distance_m / 1000).toFixed(1)} km prévus</div>
          )}
          {done && <CriterionLine text={session.criterion} met={session.criterion_met} />}
          {session.note && (
            <div className="mb-0.5 text-[9px] italic text-agon-tx3">« {session.note} »</div>
          )}
          {/* Block logs (new system) */}
          {session.block_logs && Object.entries(session.block_logs).length > 0 ? (
            Object.entries(session.block_logs).map(([key, b], i) => (
              <div key={key} className="flex items-center gap-[5px] text-[9px]">
                <span className={cn(
                  "flex size-[13px] flex-none items-center justify-center rounded-full border text-[7px] text-agon-tx",
                  b.done ? "border-agon-succes bg-agon-succes" : "border-agon-tx3 bg-transparent",
                )}>
                  {b.done ? "✓" : ""}
                </span>
                <span className={b.done ? "text-agon-tx" : "text-agon-tx3"}>Bloc {i + 1}</span>
                {(b as { note?: string }).note && <span className="italic text-agon-tx3">{(b as { note?: string }).note}</span>}
              </div>
            ))
          ) : hasSteps ? (
            ((session as { intervals?: unknown[] }).intervals ?? []).map((step, i) => (
              <EnergyStepRow
                key={(step as { id?: string }).id ?? i}
                step={step}
                log={(session as { step_log?: Record<string, EnergyStepLog> | null }).step_log ?? null}
                index={i}
              />
            ))
          ) : (
            <span className="text-[9px] italic text-agon-tx3">Aucun détail disponible</span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Test row ──────────────────────────────────────────────────────────────────

function TestRow({ test }: { test: DayTest }) {
  const [open, setOpen] = useState(false);
  const tone = TEST_TYPE_TONE[test.type] ?? TEST_TYPE_OTHER;
  const done = test.completed;

  // Parse structured results if available
  const structuredVars = test.results_structured
    ? (test.results_structured as Record<string, Record<string, number>>).variables ?? null
    : null;
  const hasResults = done && (test.results_note || structuredVars);

  return (
    <div className={cardShell(done ? statusColors("done") : statusColors("todo"), BAR.test)}>
      {/* Header */}
      <div
        onClick={hasResults ? () => setOpen(v => !v) : undefined}
        className={cn(ROW_HEAD, hasResults ? "cursor-pointer" : "cursor-default")}
      >
        <CardTitle dot="bg-agon-amethyste" done={done}>{test.title}</CardTitle>
        <div className="flex w-full items-center gap-[5px]">
          <StatusPill cols={done ? statusColors("done") : statusColors("todo")} />
          <span className="flex-1" />
          {hasResults && (open ? <ChevronUp size={9} color={C.tx3} /> : <ChevronDown size={9} color={C.tx3} />)}
        </div>
      </div>

      {/* Expanded: results */}
      {hasResults && open && (
        <div className={cn("flex flex-col gap-1 border-t px-[7px] py-1.5", tone.border)}>
          {/* Type badge */}
          <span className={cn("self-start rounded-[4px] px-[5px] py-px text-[8px] font-bold capitalize", tone.badge)}>
            {test.type}
          </span>

          {test.results_note && (
            <div className="text-[9px] text-agon-tx2 leading-[1.4]">
              {test.results_note}
            </div>
          )}

          {!test.results_note && !structuredVars && (
            <span className="text-[9px] italic text-agon-tx3">Aucun résultat saisi</span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Free activity compact row ─────────────────────────────────────────────────

function FreeActivityRow({ activity, athleteId }: { activity: FreeActivityDetail; athleteId?: string }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const preview = useSeancePreview();
  // Activité de montre : la séance complète (FC, allure, tours) plutôt qu'un dépliant, en aperçu centré dans les Retours.
  const seance = activity.activityId && athleteId ? `/coach/athletes/${athleteId}/seance/${activity.activityId}` : null;
  const openSeance = () => { if (!activity.activityId) return; if (preview) preview(activity.activityId); else if (seance) navigate(seance); };
  const hasDetail = !seance && (activity.duration != null || activity.intensity != null || !!activity.note);

  return (
    <div className={cardShell(statusColors("done"), BAR.free)}>
      <div
        onClick={() => (seance ? openSeance() : hasDetail && setOpen((v) => !v))}
        title={seance ? "Ouvrir la séance (FC, allure, tours)" : undefined}
        className={cn(ROW_HEAD, seance || hasDetail ? "cursor-pointer" : "cursor-default")}
      >
        <CardTitle dot="bg-agon-succes" done>{activity.sportEmoji ? activity.sportEmoji + " " : ""}{activity.name}</CardTitle>
        <div className="flex w-full items-center gap-[5px]">
          <StatusPill cols={{ ...statusColors("done"), label: "Activité" }} />
          <span className="flex-1" />
          {seance && activity.duration != null && <span className={cn(MINI, "text-agon-tx3")}>{activity.duration} min</span>}
          {activity.intensity != null && (
            <span className={cn(MINI, "text-agon-tx3")}>RPE {activity.intensity}</span>
          )}
          {hasDetail && (open ? <ChevronUp size={9} color={C.tx3} /> : <ChevronDown size={9} color={C.tx3} />)}
        </div>
      </div>

      {open && (
        <div className="flex flex-col gap-[3px] border-t border-agon-brd px-[7px] py-[5px]">
          {activity.duration != null && (
            <div className="text-[9px] text-agon-tx2">{activity.duration} min</div>
          )}
          {activity.intensity != null && (
            <div className="text-[9px] text-agon-tx2">RPE {activity.intensity}/10</div>
          )}
          {activity.note && (
            <div className="text-[8px] italic text-agon-tx3">{activity.note}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Workout detail modal ──────────────────────────────────────────────────────

const SET_ROW = "mb-[3px] flex items-center gap-2 rounded-[7px] border px-2 py-[5px]";
const SET_NUM = "min-w-[22px] text-[11px] font-bold text-agon-tx3";
const SET_KG = "text-[12px] font-bold text-agon-tx";
const SET_REPS = "text-[12px] text-agon-tx";
const SET_RIR = "text-[11px] text-agon-tx3";
const BLOCK_LABEL = "text-[9px] font-extrabold uppercase tracking-[0.5px]";
const METHOD_CHIP = "bg-agon-accent/[0.12] py-px text-[8px] font-semibold text-agon-accent";

/** Forme déclarée /5 : vert à partir de 4, orange à 3, rouge en dessous. */
const formeTone = (f: number) =>
  f >= 4 ? "bg-agon-succes/10 text-agon-succes" : f >= 3 ? "bg-agon-alerte/10 text-agon-alerte" : "bg-agon-erreur/10 text-agon-erreur";

function WorkoutDetailModal({ workout, prevWorkout, onClose }: { workout: DayWorkout; prevWorkout?: DayWorkout | null; onClose: () => void }) {
  const groups = groupExercisesByBloc(workout.planned_exercises, workout.performed_exercises);

  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-[80] bg-black/65" />
      <div className="fixed inset-x-0 bottom-0 z-[81] flex max-h-[85vh] animate-[slideUp_200ms_ease-out] flex-col rounded-t-[6px] border border-b-0 border-agon-brd bg-agon-s1">
        <style>{`@keyframes slideUp { from { transform: translateY(100%) } to { transform: translateY(0) } }`}</style>

        {/* Drag handle */}
        <div className="flex justify-center pt-2.5">
          <div className="h-1 w-9 rounded-[2px] bg-agon-brd-l" />
        </div>

        {/* Header */}
        <div className="flex items-center gap-2.5 border-b border-agon-brd px-[18px] pb-3 pt-2.5">
          <div className="flex-1">
            <div className="text-[15px] font-extrabold text-agon-tx">{workout.session_name}</div>
            <div className="mt-[3px] flex gap-2 text-[10px] text-agon-tx3">
              <SessionStatusBadge status={sessionDisplayStatus({ ...workout, kind: "workout", date: workout.scheduled_date })} size="sm" />
              {workout.duration_s != null && <span>{Math.round(workout.duration_s / 60)} min</span>}
              {workout.rpe_score != null && <span>RPE {workout.rpe_score}</span>}
            </div>
          </div>
          <button onClick={onClose} className="flex size-7 cursor-pointer items-center justify-center rounded-[7px] border border-agon-brd-l bg-transparent text-agon-tx3">
            <X size={13} />
          </button>
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto px-[18px] pb-5 pt-3.5">
          {/* Notes */}
          {workout.notes && (
            <div className="rounded-[4px] border border-agon-brd bg-agon-s2 px-3 py-2 text-[11px] text-agon-tx2 leading-normal">
              <span className="mb-[3px] block text-[9px] font-bold uppercase text-agon-tx3">Notes</span>
              {workout.notes}
            </div>
          )}

          {/* Athlete session comment + forme */}
          {(workout.athlete_forme != null || workout.athlete_session_comment) && (
            <div className="flex flex-col gap-1 rounded-[4px] border border-agon-alerte/20 bg-agon-alerte/[0.08] px-3 py-2">
              {workout.athlete_forme != null && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-bold uppercase text-agon-alerte">Forme athlète</span>
                  <span className={cn("rounded-[5px] px-1.5 py-px text-[11px] font-bold", formeTone(workout.athlete_forme))}>
                    {workout.athlete_forme}/5
                  </span>
                </div>
              )}
              {workout.athlete_session_comment && (
                <div className="text-[11px] italic text-agon-tx2">« {workout.athlete_session_comment} »</div>
              )}
            </div>
          )}

          {/* Exercises */}
          {groups.length > 0 ? groups.map((g) => (
            <BlocFrame key={g.key} index={g.index} name={g.name} color={g.color}>
            <div className="flex flex-col gap-2.5 p-2.5">
            {g.exerciseIds.map((exId, exIndex) => {
            const planned   = workout.planned_exercises.find((p) => p.exercise_id === exId);
            const performed = workout.performed_exercises.find((p) => p.exercise_id === exId);
            const prevEx    = prevWorkout?.performed_exercises.find((p) => p.exercise_id === exId);
            const name      = planned?.exercise_name ?? performed?.exercise_name ?? "Exercice";
            const comment   = workout.exercise_comments.find((c) => c.exercise_id === exId || c.exercise_name === name);
            const plannedMinReps = planned?.reps_range ? parseInt(planned.reps_range.match(/^(\d+)/)?.[1] ?? "0") || undefined : undefined;

            return (
              <div key={exId} className="rounded-[4px] border border-agon-brd bg-agon-s2 px-3 py-2.5">
                <div className="mb-2 flex items-center gap-1.5">
                  {g.index != null && <span className="text-[12px] text-agon-tx3">{exerciseMark(g.index, exIndex, g.exerciseIds.length)}</span>}
                  <span className="text-[12px] font-bold text-agon-tx">{name}</span>
                  {planned?.method && (
                    <span className={cn("rounded-[4px] px-[5px]", METHOD_CHIP)}>
                      {planned.method}
                    </span>
                  )}
                  {!planned && performed && (
                    <span className="rounded-[4px] bg-agon-accent-doux px-[5px] py-px text-[8px] font-semibold text-agon-accent">
                      Ajouté
                    </span>
                  )}
                </div>

                {/* Planned — chip style */}
                {planned && planned.sets > 0 && (
                  <div className="mb-2">
                    <div className={cn(BLOCK_LABEL, "mb-[5px] text-agon-accent")}>Prévu</div>
                    <div className="flex flex-wrap gap-[5px]">
                      {[
                        { l: "Séries", v: String(planned.sets) },
                        { l: planned.is_iso ? "Durée" : "Reps", v: planned.reps_range ?? "—" },
                        ...(planned.kg != null ? [{ l: "Charge", v: `${planned.kg}kg` }] : []),
                        ...(planned.rir != null ? [{ l: "RIR", v: String(planned.rir) }] : []),
                      ].map(({ l, v }) => (
                        <div key={l} className="flex flex-col gap-px rounded-[6px] border border-agon-brd-l bg-agon-s1 px-2 py-1">
                          <span className="text-[7px] font-bold uppercase tracking-[0.3px] text-agon-tx3">{l}</span>
                          <span className="text-[10px] font-bold text-agon-tx">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Performed sets — colored rows */}
                {performed && performed.sets.length > 0 ? (
                  <div>
                    <div className={cn(BLOCK_LABEL, "mb-1 text-agon-succes")}>
                      Réalisé ({performed.sets.length} série{performed.sets.length > 1 ? "s" : ""})
                    </div>
                    {performed.sets.map((s) => {
                      if (!s.done) {
                        const hasData = s.kg != null || s.reps != null;
                        return (
                          <div key={s.set_num} className={cn(SET_ROW, "border-agon-erreur/40 bg-agon-erreur/10")}>
                            <span className={SET_NUM}>S{s.set_num}</span>
                            {hasData ? (
                              <>
                                {s.kg != null && <span className={SET_KG}>{s.kg} kg</span>}
                                {s.reps != null && <span className={SET_REPS}>× {s.reps}</span>}
                                {s.rir != null && <span className={SET_RIR}>RIR {s.rir}</span>}
                                <span className="ml-auto text-[12px] font-bold text-agon-erreur">✗</span>
                              </>
                            ) : (
                              <span className="text-[11px] text-agon-erreur">Non réalisé</span>
                            )}
                          </div>
                        );
                      }
                      const ok = plannedMinReps === undefined || (s.reps != null && s.reps >= plannedMinReps);
                      return (
                        <div key={s.set_num} className={cn(SET_ROW, ok ? "border-agon-succes/25 bg-agon-succes/10" : "border-agon-alerte/25 bg-agon-alerte/10")}>
                          <span className={SET_NUM}>S{s.set_num}</span>
                          {s.kg != null && <span className={SET_KG}>{s.kg} kg</span>}
                          {s.reps != null && <span className={SET_REPS}>× {s.reps}</span>}
                          {s.rir != null && <span className={SET_RIR}>RIR {s.rir}</span>}
                          {s.method && <span className={cn("rounded-[3px] px-1", METHOD_CHIP)}>{s.method}</span>}
                          <span className={cn("ml-auto text-[12px] font-bold", ok ? "text-agon-succes" : "text-agon-alerte")}>{ok ? "✓" : "~"}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[7px] border border-agon-erreur/40 bg-agon-erreur/10 px-2.5 py-[7px] text-[11px] font-semibold text-agon-erreur">
                    Aucune série enregistrée
                  </div>
                )}

                {/* S-1 comparison */}
                {prevEx && prevEx.sets.length > 0 && (
                  <div className="mt-1.5">
                    <div className={cn(BLOCK_LABEL, "mb-[3px] text-agon-tx3")}>S-1</div>
                    <div className="rounded-[6px] border border-agon-brd-l bg-agon-s1 px-2 py-[5px]">
                      {prevEx.sets.map((s) => (
                        <div key={s.set_num} className="flex items-center gap-2 py-px text-[11px] text-agon-tx3">
                          <span className="min-w-[22px] text-[10px] font-semibold">S{s.set_num}</span>
                          {s.kg != null && <span>{s.kg} kg</span>}
                          {s.reps != null && <span>× {s.reps}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Athlete comment on exercise */}
                {workout.athlete_exercise_comments?.[exId] && (
                  <div className="mt-1.5 rounded-[5px] border border-agon-alerte/30 bg-agon-alerte/10 px-2 py-[5px] text-[10px] italic text-agon-tx2">
                    {workout.athlete_exercise_comments[exId]}
                  </div>
                )}

                {/* Coach comment */}
                {comment && (
                  <div className="mt-1.5 rounded-[5px] bg-agon-accent-doux px-2 py-[5px] text-[10px] text-agon-accent">
                    {comment.comment}
                  </div>
                )}
              </div>
            );
            })}
            </div>
            </BlocFrame>
          )) : (
            <div className="p-5 text-center text-[11px] italic text-agon-tx3">
              Aucun exercice enregistré
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export function DayColumn({ date, workouts, energy, tests, wellness, previousWorkouts, rescheduledWorkoutIds, rescheduledEnergyIds, freeActivities = [], athleteId, renderItem = (_k, _id, node) => node, arrangeItems, onHeaderClick, onAddSession, topSlot, dayTheme }: DayColumnProps) {
  const today    = isToday(parseISO(date));
  const dayLabel = format(parseISO(date), "EEE", { locale: fr });
  const dayNum   = format(parseISO(date), "d");
  const [showWellness, setShowWellness] = useState(false);
  const themeColors = isDayThemeEmpty(dayTheme) ? null : dayThemeColors(dayTheme);
  const injuryNote = wellness ? wellnessView(wellness).injuryNote : null;
  const [detailWorkout, setDetailWorkout] = useState<DayWorkout | null>(null);
  const [evolutionWorkout, setEvolutionWorkout] = useState<DayWorkout | null>(null);

  return (
    <>
      <div className={cn("flex min-h-[262px] min-w-[120px] flex-col overflow-hidden rounded-[12px] border bg-agon-bg", today ? "border-agon-accent/70" : "border-agon-brd")}>
        {/* En-tête : filet accent le jour même */}
        <div
          className={cn("relative flex items-baseline gap-2 border-b border-agon-brd px-3 pb-2.5 pt-3.5", onHeaderClick && "cursor-pointer hover:bg-agon-s2")}
          onClick={onHeaderClick}
        >
          {/* Thème du jour : filet de couleur en haut + pastille, lisibles sans ouvrir le jour */}
          {themeColors && <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: themeColors.bg }} />}
          <span className={cn("text-[12px] capitalize", today ? "text-agon-accent" : "text-agon-tx3")}>
            {dayLabel}
          </span>
          <span className={cn("tabular-nums text-[17px] font-semibold leading-none", today ? "text-agon-accent" : "text-agon-tx")}>
            {dayNum}
          </span>
          {themeColors && (
            <span
              title={`Thème du jour : ${dayThemeFullLabel(dayTheme)}`}
              className="min-w-0 truncate self-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em]"
              style={{ background: themeColors.bg, color: themeColors.fg }}
            >
              {dayThemeChipLabel(dayTheme)}
            </span>
          )}
        </div>

        {/* Body */}
        <div className="flex flex-1 flex-col gap-1.5 p-2">

          {/* Wellness : premier de la colonne, aligné d'un jour à l'autre */}
          {wellness
            ? <WellnessBlock wellness={wellness} onClick={() => setShowWellness(true)} />
            : date <= localISO(new Date()) && <WellnessMissing />}

          {topSlot}

          {/* Blessé / malade (réponse du wellness) : le seul endroit où la semaine le montre */}
          {injuryNote && (
            <div title={injuryNote} className="rounded-[6px] border border-agon-erreur/30 bg-agon-erreur/[0.08] px-2 py-1">
              <div className="text-[10px] font-bold uppercase tracking-[0.06em] text-agon-erreur">Blessé / malade</div>
              <div className="line-clamp-2 text-[11px] leading-[1.3] text-agon-tx">{injuryNote}</div>
            </div>
          )}

          {/* Muscu puis énergie (ou rangées par l'appelant, ex. enchaînements) */}
          {(() => {
            const workoutItems: DayItem[] = workouts.map(w => ({ kind: "workout", id: w.id, node: renderItem("workout", w.id,
                <WorkoutRow
                  key={w.id}
                  workout={w}
                  day={date}
                  prevWorkout={previousWorkouts?.find(pw => pw.session_name === w.session_name) ?? null}
                  isRescheduled={rescheduledWorkoutIds?.has(w.id)}
                  onShowDetail={() => setDetailWorkout(w)}
                  onOpenEvolution={athleteId && w.session_id ? () => setEvolutionWorkout(w) : undefined}
                  athleteId={athleteId}
                />,
              ) }));
            const energyItems: DayItem[] = energy.map(e => ({ kind: "energy", id: e.id, node: renderItem("energy", e.id,
                <EnergyRow key={e.id} session={e} day={date} isRescheduled={rescheduledEnergyIds?.has(e.id)} athleteId={athleteId} />,
              ) }));
            if (arrangeItems) {
              const all = [...workoutItems, ...energyItems];
              return all.length > 0 ? <div className="flex flex-col gap-1.5">{arrangeItems(all)}</div> : null;
            }
            return (
              <>
                {workoutItems.length > 0 && <div className="flex flex-col gap-1.5">{workoutItems.map(it => it.node)}</div>}
                {energyItems.length > 0 && <div className="flex flex-col gap-1.5">{energyItems.map(it => it.node)}</div>}
              </>
            );
          })()}

          {/* Tests */}
          {tests.length > 0 && (
            <div className="flex flex-col gap-1">
              {tests.map(t => renderItem("test", t.id, <TestRow key={t.id} test={t} />))}
            </div>
          )}

          {/* Free activities */}
          {freeActivities.length > 0 && (
            <div className="flex flex-col gap-1">
              {freeActivities.map((f) => (
                <FreeActivityRow key={f.id} activity={f} athleteId={athleteId} />
              ))}
            </div>
          )}

          {/* Rest day */}
          {workouts.length === 0 && energy.length === 0 && tests.length === 0 && freeActivities.length === 0 && !wellness && (
            <div className="flex flex-1 items-center justify-center">
              <span className="text-[12px] text-agon-tx3">Repos</span>
            </div>
          )}

          {onAddSession && (
            <button
              type="button"
              onClick={onAddSession}
              aria-label={`Ajouter une séance le ${format(parseISO(date), "EEEE d MMMM", { locale: fr })}`}
              title="Ajouter une séance ou un test"
              className="mt-auto flex min-h-8 w-full cursor-pointer items-center justify-center rounded-[9px] border border-dashed border-agon-brd-l bg-transparent text-agon-tx3 hover:bg-agon-s2 hover:text-agon-tx"
            >
              <Plus size={15} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {/* Wellness detail overlay */}
      {showWellness && wellness && (
        <DayDetailPanel date={date} wellness={wellness} onClose={() => setShowWellness(false)} />
      )}

      {/* Vue évolutive : Prévu / Réalisé / Séance +1 */}
      {evolutionWorkout && athleteId && evolutionWorkout.session_id && (
        <SessionEvolutionDrawer
          athleteId={athleteId}
          sessionId={evolutionWorkout.session_id}
          occurrence={evolutionWorkout.occurrence ?? 1}
          onClose={() => setEvolutionWorkout(null)}
        />
      )}

      {/* Workout detail modal */}
      {detailWorkout && (
        <WorkoutDetailModal
          workout={detailWorkout}
          prevWorkout={previousWorkouts?.find(pw => pw.session_name === detailWorkout.session_name) ?? null}
          onClose={() => setDetailWorkout(null)}
        />
      )}
    </>
  );
}

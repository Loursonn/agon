/**
 * Bilan d'une période de coaching (P45, étape 3 ; règles d'Hugo du 23/12/2026,
 * docs/DECISIONS.md). Le même calcul sert l'app et l'API coach.
 *
 * - Semaines de 7 jours comptées depuis le premier jour de la période, par
 *   défaut les 4 premières depuis le « Début du coaching ».
 * - L'état d'une séance et l'assiduité viennent de `sessionState.ts`, le prescrit
 *   de `workoutPlan.ts` et `sessionEntry.ts` : aucune deuxième règle ici.
 * - Un taux porte toujours son numérateur et son dénominateur. Une mesure
 *   absente est `null` (« — »), jamais 0. Aucune note globale.
 * - « Prévu, non confirmé » n'est pas une mesure : compté à part.
 * - La montre n'entre que par `BilanInput.watch`, rempli par l'app seule. L'API
 *   ne le remplit jamais.
 *
 * Pur, sans dépendance : front (`@shared/domain/bilan`) et Edge Functions.
 * Le résultat est du JSON simple, versionné, pour être figé tel quel au partage
 * (étape 4).
 */
import { addDays, fmtDay, isIsoDay, type IsoDay } from "./dates.ts";
import { addedExercisesOf } from "./athleteMods.ts";
import { evaluateLoggedDay, nutritionDays, type NutritionStrategy } from "./nutrition.ts";
import { estimateOneRm, resolveRecordRef } from "./performance.ts";
import { plannedRuns, rpeInText, type PlannedRun, type RunPlanContext } from "./plannedRunKm.ts";
import { computeOccurrences } from "./programParams.ts";
import { energyCriterion, isUnconfirmed, parsePlannedFields, parsePrescribedEnergy, readsFrozen, type PlannedField } from "./sessionEntry.ts";
import {
  attendanceOf, CANCEL_REASONS, energyFacts, eventFacts, excuseFinder, isDoneSet, judge, PAIN_EXCUSE, workoutFacts,
  type Attendance, type CancelReason, type EnergyRow, type ExcuseSources, type Judged, type SessionState, type StateContext, type WorkoutRow,
} from "./sessionState.ts";
import type { PlanStepForLoad } from "./trainingLoad.ts";
import { WELLNESS_ITEMS, wellnessScore, type WellnessEntry, type WellnessItem } from "./wellness.ts";
import { planExercises, workoutPlanOf, type PlanExercise } from "./workoutPlan.ts";

export const BILAN_VERSION = 1;
export const BILAN_DAYS = 28;
export const BILAN_MAX_DAYS = 90;
/** Une séance repoussée au-delà de la période est signalée à part : on lit jusque-là. */
export const BILAN_POSTPONED_DAYS = 60;
/** Réponses minimum dans la semaine pour donner une moyenne de bien-être. */
export const MIN_WELLNESS_DAYS = 3;

// ── Période et semaines ──────────────────────────────────────────────────────

export interface BilanWeek {
  /** 1 = S1. */
  n: number;
  from: IsoDay;
  to: IsoDay;
  /** Faux : la période s'arrête avant le 7e jour. */
  full: boolean;
}

export interface BilanPeriod {
  from: IsoDay;
  to: IsoDay;
  weeks: BilanWeek[];
}

/** Période demandée, sinon les 4 semaines qui suivent le début du coaching. */
export function bilanPeriod(
  from: string | null | undefined,
  to: string | null | undefined,
  coachingStart: IsoDay | null,
): { ok: true; period: BilanPeriod } | { ok: false; error: string } {
  if (from && !isIsoDay(from)) return { ok: false, error: "from : date AAAA-MM-JJ attendue" };
  if (to && !isIsoDay(to)) return { ok: false, error: "to : date AAAA-MM-JJ attendue" };
  const start = from || (to ? addDays(to, -(BILAN_DAYS - 1)) : coachingStart);
  if (!start) return { ok: false, error: "aucun début de coaching connu : donne from et to" };
  const end = to || addDays(start, BILAN_DAYS - 1);
  if (start > end) return { ok: false, error: "from doit précéder to" };
  if (addDays(start, BILAN_MAX_DAYS - 1) < end) return { ok: false, error: `${BILAN_MAX_DAYS} jours maximum par bilan` };
  const weeks: BilanWeek[] = [];
  for (let d = start; d <= end; d = addDays(d, 7)) {
    const last = addDays(d, 6);
    weeks.push({ n: weeks.length + 1, from: d, to: last < end ? last : end, full: last <= end });
  }
  return { ok: true, period: { from: start, to: end, weeks } };
}

// ── Entrées : lignes de la base, lues par `bilanRead.ts` ─────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const positive = (v: unknown): number | null => {
  const n = num(v);
  return n != null && n > 0 ? n : null;
};

export interface BilanWorkoutRow extends WorkoutRow {
  id: string;
  session_id?: string | null;
  session_name?: string | null;
  duration_s?: number | string | null;
  run_distance_km?: number | string | null;
  criterion_met?: boolean | null;
  prescribed?: unknown;
}

export interface BilanEnergyRow extends EnergyRow {
  id: string;
  actual_duration_min?: number | string | null;
  distance_km?: number | string | null;
  activity_type?: string | null;
  planned_fields?: unknown;
  criterion_met?: boolean | null;
  prescribed?: unknown;
}

export interface BilanTestResult {
  id: string;
  day: IsoDay;
  test: string;
  values: { key: string; label: string; unit: string | null; value: number; lowerIsBetter: boolean }[];
}

export interface BilanInput {
  period: BilanPeriod;
  today: IsoDay;
  coachingStart: IsoDay | null;
  /** Lues jusqu'à `BILAN_POSTPONED_DAYS` après la période. */
  workouts: readonly BilanWorkoutRow[];
  energy: readonly BilanEnergyRow[];
  /** `asp:prog` : seulement pour les séances sans prévu figé. */
  program: unknown;
  /** Toutes les places d'une séance sans prévu figé, pour son occurrence. */
  occurrenceLogs: readonly { id: string; session_id: string | null; scheduled_date: string }[];
  tests: readonly { id: string; date: string; title: string | null; completed: boolean | null }[];
  /** Compétitions et matchs maintenus ; `filled` : l'athlète a saisi résultat, RPE ou bilan. */
  competitions: readonly { id: string; date: string; name: string | null; filled: boolean }[];
  excuses: ExcuseSources;
  wellness: readonly WellnessEntry[];
  sleepTargetH: number | null;
  /** Weekly review activée par le coach pour cet athlète (désactivée par défaut). */
  reviewsEnabled: boolean;
  /** Reviews envoyées. */
  reviews: readonly { weekStart: IsoDay; kept: readonly (string | null)[] }[];
  /** Semaines (lundi) où le coach a écrit un retour. */
  coachReplies: readonly IsoDay[];
  habits: { enabled: boolean; list: readonly { id: string; name: string; byCoach: boolean; since: IsoDay | null }[]; logs: readonly { habit_id: string; date: string }[] };
  /** App seulement : la nutrition n'est pas citée par l'accord IA. `null` : pas de plan. */
  nutrition: { strategy: NutritionStrategy; log: unknown; bmr: number | null } | null;
  /** Records jusqu'à la fin de la période, historique compris. */
  records: readonly { exercise_ref: string; kg: number | string; date: string }[];
  testResults: readonly BilanTestResult[];
  runContext: RunPlanContext;
  /** App seulement : sortie de montre rattachée à une séance d'endurance (id de la séance). */
  watch?: ReadonlyMap<string, { durationS: number | null; distanceM: number | null; running: boolean }>;
}

// ── Séances ──────────────────────────────────────────────────────────────────

export type BilanType = "muscu" | "course" | "velo" | "natation" | "rameur" | "specifique" | "autre";
export const BILAN_TYPES: readonly BilanType[] = ["muscu", "course", "velo", "natation", "rameur", "specifique", "autre"];
export const BILAN_TYPE_LABEL: Record<BilanType, string> = {
  muscu: "Musculation", course: "Course", velo: "Vélo", natation: "Natation", rameur: "Rameur", specifique: "Spécifique", autre: "Autre",
};

/** `declared` : saisi ou confirmé ; `unknown` : séance d'avant le 23/12/2026, peut-être un prévu repris. */
export type MeasureSource = "declared" | "unknown" | "watch";
export interface Measure { value: number; source: MeasureSource }

interface SetPair {
  targetKg: number | null;
  kg: number | null;
  targetRir: number | null;
  rir: number | null;
  /** Charge prescrite en % sans 1RM connu. */
  noTarget: boolean;
}

export interface BilanItem {
  id: string;
  kind: "workout" | "energy";
  name: string;
  type: BilanType;
  judged: Judged;
  rpe: number | null;
  /** RPE écrit par le coach pour toute la séance. */
  rpeTarget: number | null;
  plannedMin: number | null;
  minutes: Measure | null;
  /** Valeurs restées au prévu, jamais confirmées. */
  unconfirmed: readonly PlannedField[];
  unconfirmedMin: number | null;
  unconfirmedKm: number | null;
  planned: PlannedRun | null;
  /** Km courus ; `null` hors course ou non connus. */
  km: Measure | null;
  running: boolean;
  /** Km courus pendant une séance de musculation. */
  strengthKm: number | null;
  sets: { planned: number; done: number; added: number; planFrozen: boolean } | null;
  pairs: SetPair[];
  /** Kg soulevés (charge × répétitions des séries faites). */
  tonnage: number | null;
  /** Exercices prescrits, série par série (muscu). */
  prescribed: PlanExercise[];
  /** Meilleur 1RM estimé par exercice. */
  best: { name: string; kg: number }[];
  /** Blocs d'effort cochés et prévus. */
  blocks: { done: number; planned: number } | null;
  criterion: string | null;
  criterionMet: boolean | null;
}

const isRunSport = (s: string | null | undefined) => s === "course";
const ENERGY_TYPES = new Set<BilanType>(["course", "velo", "natation", "rameur", "autre"]);

/** Contenu d'une séance d'endurance : celui du jour où elle a été faite, sinon l'actuel. */
export function energySessionOf(r: { status: string | null; scheduled_date: string; energy_sessions?: unknown; prescribed?: unknown }, today: IsoDay): Obj | null {
  const live = isObj(r.energy_sessions) ? r.energy_sessions : null;
  const frozen = parsePrescribedEnergy(r.prescribed);
  return frozen && readsFrozen(r.status, r.scheduled_date.slice(0, 10), today) ? { ...(live ?? {}), ...frozen.session } : live;
}

/**
 * RPE visé d'une séance : écrit dans sa consigne, ou dans son bloc d'effort si
 * elle n'en a qu'un. Le RPE d'un intervalle n'est pas celui de la séance.
 */
function rpeTargetOf(session: Obj | null): number | null {
  if (!session) return null;
  const fromNotes = typeof session.notes === "string" ? rpeInText(session.notes) : null;
  if (fromNotes != null) return fromNotes;
  const steps = Array.isArray(session.intervals) ? session.intervals.filter(isObj) : [];
  const efforts = steps.filter((s) => s.type === "group" || s.type === "exercise" || s.role === "work" || s.role === "open");
  if (efforts.length !== 1 || efforts[0].type !== "interval") return null;
  const target = isObj(efforts[0].target) && typeof efforts[0].target.value === "string" ? efforts[0].target.value : "";
  return rpeInText(`${target} ${typeof efforts[0].notes === "string" ? efforts[0].notes : ""}`);
}

function plannedRunOf(id: string, day: IsoDay, session: Obj | null, ctx: RunPlanContext): PlannedRun | null {
  if (!session) return null;
  return plannedRuns([{
    id, day, status: "planned",
    sessionKind: typeof session.session_kind === "string" ? session.session_kind : null,
    modality: typeof session.modality === "string" ? session.modality : null,
    intervals: Array.isArray(session.intervals) ? (session.intervals as PlanStepForLoad[]) : null,
    totalDistanceM: num(session.total_distance_m),
  }], ctx)[0] ?? null;
}

function energyItem(r: BilanEnergyRow, judged: Judged, input: BilanSessionsInput): BilanItem {
  const session = energySessionOf(r, input.today);
  const kind = session?.session_kind;
  const modality = (typeof session?.modality === "string" ? session.modality : "course") as BilanType;
  const type: BilanType = kind === "specifique" ? "specifique" : ENERGY_TYPES.has(modality) ? modality : "course";
  const fields = parsePlannedFields(r.planned_fields);
  const source: MeasureSource = fields ? "declared" : "unknown";
  const watch = input.watch?.get(r.id) ?? null;
  const done = judged.verdict.done;
  const min = positive(r.actual_duration_min);
  const km = positive(r.distance_km);
  const running = watch ? watch.running : isRunSport(r.activity_type ?? (type === "specifique" ? null : type));
  const minutes: Measure | null = !done ? null
    : positive(watch?.durationS) ? { value: watch!.durationS! / 60, source: "watch" }
    : min != null && !isUnconfirmed(fields, "duree") ? { value: min, source } : null;
  const ran: Measure | null = !done || !running ? null
    : positive(watch?.distanceM) ? { value: watch!.distanceM! / 1000, source: "watch" }
    : km != null && !isUnconfirmed(fields, "distance") ? { value: km, source } : null;
  const seconds = positive(session?.total_duration_s);
  const units = judged.facts;
  return {
    id: r.id, kind: "energy", type, judged,
    name: typeof session?.name === "string" ? session.name : "Séance",
    rpe: units.rpe,
    rpeTarget: rpeTargetOf(session),
    plannedMin: seconds == null ? null : seconds / 60,
    minutes,
    unconfirmed: done ? (fields ?? []).filter((f) => (f === "duree" ? min != null && !minutes : f === "distance" ? km != null && running && !ran : false)) : [],
    unconfirmedMin: done && !minutes && isUnconfirmed(fields, "duree") ? min : null,
    unconfirmedKm: done && running && !ran && isUnconfirmed(fields, "distance") ? km : null,
    planned: plannedRunOf(r.id, units.date, session, input.runContext),
    km: ran,
    running,
    strengthKm: null,
    sets: null, pairs: [], tonnage: null, prescribed: [], best: [],
    blocks: units.unitsTotal > 0 ? { done: units.unitsDone, planned: units.unitsTotal } : null,
    criterion: energyCriterion(session as never),
    criterionMet: typeof r.criterion_met === "boolean" ? r.criterion_met : null,
  };
}

/** 1RM connu avant la séance, par la référence de record de l'exercice. */
function oneRmBefore(input: Pick<BilanInput, "records">, day: IsoDay) {
  return (ex: { exercise_name: string; exercise_id: string | null; rm_ref: string | null }): number | null => {
    const ref = resolveRecordRef(ex);
    let best: number | null = null;
    for (const r of input.records) {
      const kg = num(r.kg);
      if (r.exercise_ref === ref && String(r.date).slice(0, 10) < day && kg != null && (best == null || kg > best)) best = kg;
    }
    return best;
  };
}

function workoutItem(r: BilanWorkoutRow, judged: Judged, input: BilanSessionsInput, occurrence: Map<string, number>, sessions: Map<string, Obj>): BilanItem {
  const day = judged.facts.date;
  const done = judged.verdict.done;
  const plan = workoutPlanOf(
    { status: r.status, scheduled_date: day, prescribed: r.prescribed as never, athlete_modifications: r.athlete_modifications },
    sessions.get(r.session_id ?? "") as never,
    // Prévu figé vide (séance absente du programme ce jour-là) : son rang, lui, est gardé.
    occurrence.get(r.id) ?? (isObj(r.prescribed) ? positive(r.prescribed.rank) : null) ?? 1, input.today,
  );
  const exercises = planExercises(plan, oneRmBefore(input, day));
  const byId = new Map<string, PlanExercise>(exercises.map((e) => [e.id, e]));
  const added = new Map(addedExercisesOf(r.athlete_modifications).map((a) => [a.id, a]));
  const rows = isObj(r.athlete_modifications) && isObj(r.athlete_modifications.sessionSets) ? r.athlete_modifications.sessionSets : {};

  let doneSets = 0, addedSets = 0, tonnage = 0, weighed = false;
  const pairs: SetPair[] = [];
  const best = new Map<string, number>();
  for (const [exId, list] of Object.entries(done ? rows : {})) {
    const ex = byId.get(exId);
    // Une note libre n'a pas de série : sa case cochée ne compte pas.
    if (!Array.isArray(list) || ex?.mode === "libre") continue;
    list.forEach((s, i) => {
      if (!isDoneSet(s)) return;
      if (added.has(exId)) addedSets++;
      else doneSets++;
      const o = s as Obj;
      const kg = positive(o.kg), reps = positive(o.reps), rir = num(o.rir);
      if (kg != null && reps != null && !ex?.iso) {
        tonnage += kg * reps;
        weighed = true;
        // Un ajout au nom libre est un texte de l'athlète, pas un exercice suivi.
        const name = ex?.name ?? (added.get(exId)?.exercise_id ? added.get(exId)!.name : null);
        const rm = reps <= 15 ? estimateOneRm(kg, reps) : 0;
        if (name && rm > (best.get(name) ?? 0)) best.set(name, rm);
      }
      const t = ex?.sets[i];
      if (t) pairs.push({ targetKg: t.kg, kg, targetRir: t.rir, rir, noTarget: t.charge != null && t.kg == null && ex?.chargeUnit === "%RM" });
    });
  }
  const seconds = positive(r.duration_s);
  return {
    id: r.id, kind: "workout", type: "muscu", judged,
    name: r.session_name?.trim() || "Séance",
    rpe: judged.facts.rpe,
    rpeTarget: null,
    plannedMin: null,
    minutes: done && seconds != null ? { value: seconds / 60, source: "declared" } : null,
    unconfirmed: [], unconfirmedMin: null, unconfirmedKm: null,
    planned: null, km: null, running: false,
    strengthKm: done ? positive(r.run_distance_km) : null,
    sets: { planned: exercises.reduce((n, e) => n + e.sets.length, 0), done: doneSets, added: addedSets, planFrozen: plan.frozen },
    pairs,
    tonnage: weighed ? tonnage : null,
    prescribed: exercises,
    best: [...best].map(([name, kg]) => ({ name, kg })),
    blocks: null,
    criterion: plan.criterion,
    criterionMet: typeof r.criterion_met === "boolean" ? r.criterion_met : null,
  };
}

/** Ce qu'il faut pour juger et lire les séances (le reste du bilan n'y sert pas). */
export type BilanSessionsInput = Pick<
  BilanInput,
  "today" | "coachingStart" | "excuses" | "workouts" | "energy" | "program" | "occurrenceLogs" | "records" | "runContext" | "watch"
>;

/** Jour, excuses et début du coaching : le contexte de `sessionState`. */
function contextOf(input: Pick<BilanInput, "today" | "coachingStart" | "excuses">): StateContext {
  return { today: input.today, coachingStart: input.coachingStart, excused: excuseFinder(input.excuses) };
}

/** Séances lues, chacune avec son verdict, son prescrit et son réalisé. */
export function bilanItems(input: BilanSessionsInput): BilanItem[] {
  const ctx = contextOf(input);
  const occurrence = computeOccurrences([...input.occurrenceLogs]);
  const sessions = new Map((Array.isArray(input.program) ? input.program : []).filter(isObj).map((s) => [String(s.id), s]));
  return [
    ...input.workouts.map((r) => workoutItem(r, judge([workoutFacts(r)], ctx)[0], input, occurrence, sessions)),
    ...input.energy.map((r) =>
      energyItem(r, judge([energyFacts(r, input.watch?.has(r.id) ?? false)], ctx)[0], input)),
  ];
}

// ── Chiffres ─────────────────────────────────────────────────────────────────

export interface Rate { n: number; of: number; /** `null` sans dénominateur. */ pct: number | null }
const rate = (n: number, of: number): Rate => ({ n, of, pct: of > 0 ? Math.round((n / of) * 100) : null });

const round1 = (x: number) => Math.round(x * 10) / 10;
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: readonly number[], min = 1): number | null => (xs.length >= Math.max(1, min) ? round1(sum(xs) / xs.length) : null);
const present = <T>(xs: readonly (T | null | undefined)[]): T[] => xs.filter((x): x is T => x != null);

/** Prévu et réel d'une grandeur, et la comparaison sur les seules séances qui ont les deux. */
export interface PlannedReal {
  /** Total prévu des séances dues ; `null` si rien n'est chiffré. */
  planned: number | null;
  /** Séances dues sans valeur prévue. */
  plannedMissing: number;
  /** Total réel des séances faites. */
  real: number | null;
  /** Séances faites qui ont une valeur réelle. */
  measured: Rate;
  /** Dont valeurs relevées par la montre (app seulement). */
  fromWatch: number;
  /** Dont valeurs d'avant le 23/12/2026 : peut-être un prévu repris. */
  unknownOrigin: number;
  /** « Prévu, non confirmé » : hors du réel. */
  unconfirmed: { total: number | null; n: number };
  compared: { planned: number; real: number; n: number } | null;
}

function plannedReal(rows: readonly { due: boolean; done: boolean; planned: number | null; real: Measure | null; unconfirmed: number | null }[]): PlannedReal {
  const due = rows.filter((r) => r.due), done = rows.filter((r) => r.done);
  const planned = present(due.map((r) => r.planned));
  const real = present(done.map((r) => r.real));
  const both = done.filter((r) => r.planned != null && r.real != null);
  const waiting = present(done.map((r) => r.unconfirmed));
  const total = (xs: readonly number[]) => (xs.length > 0 ? round1(sum(xs)) : null);
  return {
    planned: total(planned),
    plannedMissing: due.length - planned.length,
    real: total(real.map((m) => m.value)),
    measured: rate(real.length, done.length),
    fromWatch: real.filter((m) => m.source === "watch").length,
    unknownOrigin: real.filter((m) => m.source === "unknown").length,
    unconfirmed: { total: total(waiting), n: waiting.length },
    compared: both.length > 0
      ? { planned: round1(sum(both.map((r) => r.planned!))), real: round1(sum(both.map((r) => r.real!.value))), n: both.length }
      : null,
  };
}

export interface BilanVolume {
  /** Minutes d'endurance, prévues et réelles. */
  enduranceMin: PlannedReal;
  /** Minutes de musculation : le programme ne prévoit pas de durée. */
  strengthMin: { real: number | null; measured: Rate };
  /** Km de course des séances d'endurance. */
  runKm: PlannedReal & { plannedEstimated: number };
  sets: {
    planned: number | null;
    done: number | null;
    /** Séries d'exercices ajoutés par l'athlète, en plus. */
    added: number;
    /** Séances faites où au moins une série est cochée. */
    compared: { planned: number; done: number; pct: number | null; n: number } | null;
  };
  /** Moyenne par série, sur les séries faites qui ont une charge visée et une charge réelle. */
  load: { targetKg: number; realKg: number; deltaPct: number; sets: number } | null;
  /** Séries faites prescrites en % sans 1RM connu : hors comparaison. */
  loadNoTarget: number;
  tonnageKg: number | null;
  rir: { target: number; real: number; delta: number; sets: number } | null;
  rpe: { avg: number | null; rated: Rate; compared: { target: number; real: number; n: number } | null };
  /** Charge interne : RPE × minutes des séances faites qui ont les deux. */
  internalLoad: { points: number | null; measured: Rate };
}

// Écarts calculés sur les moyennes arrondies : ils se retrouvent à la main.
const gapPct = (targetKg: number, realKg: number, sets: number) =>
  ({ targetKg, realKg, deltaPct: targetKg > 0 ? round1(((realKg - targetKg) / targetKg) * 100) : 0, sets });
const gapRir = (target: number, real: number, sets: number) => ({ target, real, delta: round1(real - target), sets });

function volumeOf(items: readonly BilanItem[]): BilanVolume {
  const counted = items.filter((i) => i.judged.verdict.counted);
  const done = counted.filter((i) => i.judged.verdict.done);
  const energy = counted.filter((i) => i.kind === "energy");
  const strength = counted.filter((i) => i.kind === "workout");
  const flags = (i: BilanItem) => ({ due: i.judged.verdict.due, done: i.judged.verdict.done });

  const runs = energy.filter((i) => i.planned != null || (i.running && i.judged.verdict.done));
  const plannedKm = (i: BilanItem) => (i.planned && (i.planned.km > 0 || i.planned.complete) ? i.planned.km : null);
  const strengthDone = strength.filter((i) => i.judged.verdict.done);
  const minutes = present(strengthDone.map((i) => i.minutes?.value));
  const dueSets = strength.filter((i) => i.judged.verdict.due && i.sets!.planned > 0);
  const ticked = strengthDone.filter((i) => i.sets!.done > 0 && i.sets!.planned > 0);

  const pairs = done.flatMap((i) => i.pairs);
  const loads = pairs.filter((p) => p.targetKg != null && p.kg != null);
  const rirs = pairs.filter((p) => p.targetRir != null && p.rir != null);
  const targetKg = sum(loads.map((p) => p.targetKg!)), realKg = sum(loads.map((p) => p.kg!));
  const tonnes = present(done.map((i) => i.tonnage));
  const rated = done.filter((i) => i.rpe != null);
  const aimed = rated.filter((i) => i.rpeTarget != null);
  const loaded = rated.filter((i) => i.minutes != null);
  const cmp = ticked.length > 0
    ? rate(sum(ticked.map((i) => i.sets!.done)), sum(ticked.map((i) => i.sets!.planned)))
    : null;

  return {
    enduranceMin: plannedReal(energy.map((i) => ({ ...flags(i), planned: i.plannedMin, real: i.minutes, unconfirmed: i.unconfirmedMin }))),
    strengthMin: { real: minutes.length ? round1(sum(minutes)) : null, measured: rate(minutes.length, strengthDone.length) },
    runKm: {
      ...plannedReal(runs.map((i) => ({ ...flags(i), planned: plannedKm(i), real: i.km, unconfirmed: i.unconfirmedKm }))),
      plannedEstimated: round1(sum(runs.filter((i) => i.judged.verdict.due).map((i) => i.planned?.estimatedKm ?? 0))),
    },
    sets: {
      planned: dueSets.length ? sum(dueSets.map((i) => i.sets!.planned)) : null,
      done: strengthDone.length ? sum(strengthDone.map((i) => i.sets!.done)) : null,
      added: sum(strengthDone.map((i) => i.sets!.added)),
      compared: cmp ? { planned: cmp.of, done: cmp.n, pct: cmp.pct, n: ticked.length } : null,
    },
    load: loads.length > 0 && targetKg > 0
      ? gapPct(round1(targetKg / loads.length), round1(realKg / loads.length), loads.length)
      : null,
    loadNoTarget: pairs.filter((p) => p.noTarget && p.kg != null).length,
    tonnageKg: tonnes.length ? Math.round(sum(tonnes)) : null,
    rir: rirs.length > 0
      ? gapRir(mean(rirs.map((p) => p.targetRir!))!, mean(rirs.map((p) => p.rir!))!, rirs.length)
      : null,
    rpe: {
      avg: mean(rated.map((i) => i.rpe!)),
      rated: rate(rated.length, done.length),
      compared: aimed.length > 0
        ? { target: mean(aimed.map((i) => i.rpeTarget!))!, real: mean(aimed.map((i) => i.rpe!))!, n: aimed.length }
        : null,
    },
    internalLoad: {
      points: loaded.length ? Math.round(sum(loaded.map((i) => i.rpe! * i.minutes!.value))) : null,
      measured: rate(loaded.length, done.length),
    },
  };
}

export interface BilanSessions {
  attendance: Attendance;
  /** Parmi les dues, celles qui ont changé de jour, et combien ont été faites. */
  moved: { n: number; done: number };
  /** Annulées par l'athlète, avec excuse (maladie, douleur, blessure, indisponibilité) : non dues. */
  excused: number;
  /** Raisons des annulations, dues ou excusées. API : seulement avec l'accord IA qui les nomme. */
  reasons: { reason: CancelReason | null; n: number }[];
  /** « Séance validée si… » : oui, sur les réponses données. */
  criteria: Rate & { /** Séances faites avec un critère. */ sessions: number };
}

function sessionsOf(items: readonly BilanItem[], events: readonly Judged[], from: IsoDay, to: IsoDay): BilanSessions {
  const mine = items.filter((i) => i.judged.facts.date >= from && i.judged.facts.date <= to && i.judged.verdict.counted);
  const due = mine.filter((i) => i.judged.verdict.due);
  const moved = due.filter((i) => i.judged.verdict.moved);
  const cancelled = mine.filter((i) => i.judged.verdict.state === "cancelled");
  const withCriterion = mine.filter((i) => i.judged.verdict.done && i.criterion);
  const answered = withCriterion.filter((i) => i.criterionMet != null);
  const reasons = [...CANCEL_REASONS, null]
    .map((reason) => ({ reason, n: cancelled.filter((i) => i.judged.facts.cancelReason === reason).length }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n);
  return {
    attendance: attendanceOf([...items.map((i) => i.judged), ...events], from, to),
    moved: { n: moved.length, done: moved.filter((i) => i.judged.verdict.done).length },
    excused: cancelled.filter((i) => i.judged.verdict.excused).length,
    reasons,
    criteria: { ...rate(answered.filter((i) => i.criterionMet).length, answered.length), sessions: withCriterion.length },
  };
}

// ── Bien-être ────────────────────────────────────────────────────────────────

export type WellnessMetric = WellnessItem | "score" | "envie" | "sleepH";
export const WELLNESS_METRICS: readonly WellnessMetric[] = ["score", ...WELLNESS_ITEMS, "envie", "sleepH"];

export interface BilanWellness {
  /** Jours remplis sur jours attendus ; aujourd'hui n'est attendu qu'une fois rempli. */
  days: Rate;
  /** Moyennes ; `null` sous `MIN_WELLNESS_DAYS` réponses. Notes de 1 à 5, 5 = mieux. */
  avg: Record<WellnessMetric, number | null>;
  nights: number;
  pain: { max: number | null; /** Jours à 4/10 ou plus. */ days: number; answered: number };
  sickDays: number;
}

const metricOf = (e: WellnessEntry, m: WellnessMetric): number | null =>
  m === "score" ? wellnessScore(e) : m === "envie" ? e.envie : m === "sleepH" ? positive(e.sleep.hours) : e.items[m];
const isFilled = (e: WellnessEntry) => WELLNESS_ITEMS.some((k) => e.items[k] != null);

export function wellnessOf(entries: readonly WellnessEntry[], from: IsoDay, to: IsoDay, input: Pick<BilanInput, "today" | "coachingStart">): BilanWellness {
  const start = input.coachingStart && input.coachingStart > from ? input.coachingStart : from;
  const mine = entries.filter((e) => e.day >= start && e.day <= to && e.day <= input.today);
  const filled = new Set(mine.filter(isFilled).map((e) => e.day));
  let expected = 0;
  for (let d = start; d <= to && d <= input.today; d = addDays(d, 1)) if (d < input.today || filled.has(d)) expected++;
  const pains = present(mine.map((e) => e.pain));
  return {
    days: rate(filled.size, expected),
    avg: Object.fromEntries(WELLNESS_METRICS.map((m) => [m, mean(present(mine.map((e) => metricOf(e, m))), MIN_WELLNESS_DAYS)])) as Record<WellnessMetric, number | null>,
    nights: mine.filter((e) => positive(e.sleep.hours) != null).length,
    pain: { max: pains.length ? Math.max(...pains) : null, days: pains.filter((p) => p >= PAIN_EXCUSE).length, answered: pains.length },
    sickDays: mine.filter((e) => e.sick === true).length,
  };
}

// ── Weekly reviews, habitudes, nutrition ─────────────────────────────────────

export interface BilanReviews {
  sent: Rate;
  /** Retours écrits du coach, sur les reviews envoyées. */
  replies: Rate;
  /** « Tenu » et « En partie » comptent (Hugo, 23/12/2026), sur les engagements évalués. */
  commitments: Rate & { partly: number };
}

/** Une review couvre lundi → dimanche : elle appartient à la semaine de son dimanche. */
function reviewsOf(input: BilanInput, from: IsoDay, to: IsoDay): BilanReviews | null {
  if (!input.reviewsEnabled && input.reviews.length === 0) return null;
  const sent = new Map(input.reviews.map((r) => [r.weekStart, r]));
  const start = input.coachingStart && input.coachingStart > from ? input.coachingStart : from;
  const mine: IsoDay[] = [];
  let expected = 0;
  for (let d = start; d <= to; d = addDays(d, 1)) {
    if (new Date(`${d}T00:00:00Z`).getUTCDay() !== 0) continue;
    const week = addDays(d, -6);
    const has = sent.has(week);
    // Ouverte jusqu'au lundi soir : attendue seulement une fois fermée.
    if (has || input.today > addDays(d, 1)) expected++;
    if (has) mine.push(week);
  }
  const kept = mine.flatMap((w) => sent.get(w)!.kept).filter((k) => k === "kept" || k === "partly" || k === "missed");
  const partly = kept.filter((k) => k === "partly").length;
  return {
    sent: rate(mine.length, expected),
    replies: rate(mine.filter((w) => input.coachReplies.includes(w)).length, mine.length),
    commitments: { ...rate(kept.filter((k) => k !== "missed").length, kept.length), partly },
  };
}

export interface BilanHabits {
  total: Rate;
  list: { id: string; name: string; byCoach: boolean; days: Rate }[];
}

function habitsOf(input: BilanInput, from: IsoDay, to: IsoDay): BilanHabits | null {
  if (!input.habits.enabled) return null;
  const list = input.habits.list.map((h) => {
    const start = [from, input.coachingStart, h.since].reduce<IsoDay>((a, b) => (b && b > a ? b : a), from);
    const ticked = new Set(input.habits.logs.filter((l) => l.habit_id === h.id && l.date >= start && l.date <= to && l.date <= input.today).map((l) => l.date));
    let expected = 0;
    for (let d = start; d <= to && d <= input.today; d = addDays(d, 1)) if (d < input.today || ticked.has(d)) expected++;
    return { id: h.id, name: h.name, byCoach: h.byCoach, days: rate(ticked.size, expected) };
  });
  return { total: rate(sum(list.map((h) => h.days.n)), sum(list.map((h) => h.days.of))), list };
}

export interface BilanNutrition {
  /** Jours avec des calories saisies. */
  logged: Rate;
  /** Jours dans l'objectif, sur les jours évalués. */
  onTarget: Rate;
}

function nutritionOf(input: BilanInput, from: IsoDay, to: IsoDay): BilanNutrition | null {
  if (!input.nutrition) return null;
  const { strategy, log, bmr } = input.nutrition;
  const start = input.coachingStart && input.coachingStart > from ? input.coachingStart : from;
  const last = to < input.today ? to : input.today;
  const days = nutritionDays(log, start, last).filter((d) => (d.total_calories_consumed ?? 0) > 0);
  let expected = 0;
  for (let d = start; d <= last; d = addDays(d, 1)) if (d < input.today || days.some((x) => x.date === d)) expected++;
  const evals = present(days.map((d) => evaluateLoggedDay(strategy, bmr, d)));
  return { logged: rate(days.length, expected), onTarget: rate(evals.filter((e) => e.status === "ok").length, evals.length) };
}

// ── Progrès ──────────────────────────────────────────────────────────────────

export interface BilanProgress {
  /** Records battus dans la période ; `previous` null = premier record enregistré. */
  records: { exercise: string; kg: number; previous: number | null; gain: number | null; date: IsoDay }[];
  /** 1RM estimé (Epley, séries de 15 répétitions au plus), meilleure série de chaque semaine. */
  exercises: { name: string; weeks: (number | null)[]; first: number; last: number; deltaPct: number }[];
  tests: { test: string; label: string; unit: string | null; date: IsoDay; value: number; previous: number | null; previousDate: IsoDay | null; better: boolean | null }[];
  /** Km de course par semaine, séances de musculation et séances en plus comprises. */
  runKm: { weeks: (number | null)[]; total: number | null };
}

const MAX_EXERCISES = 5;

function progressOf(input: BilanInput, items: readonly BilanItem[]): BilanProgress {
  const { from, to, weeks } = input.period;
  const start = input.coachingStart && input.coachingStart > from ? input.coachingStart : from;

  const refs = new Map<string, { kg: number; date: IsoDay }[]>();
  for (const r of input.records) {
    const kg = positive(r.kg);
    const date = String(r.date).slice(0, 10);
    if (kg != null && r.exercise_ref && date <= to) refs.set(r.exercise_ref, [...(refs.get(r.exercise_ref) ?? []), { kg, date }]);
  }
  const records: BilanProgress["records"] = [];
  for (const [exercise, rows] of refs) {
    const inside = rows.filter((r) => r.date >= start);
    if (!inside.length) continue;
    const top = inside.reduce((m, r) => (r.kg > m.kg ? r : m));
    const before = rows.filter((r) => r.date < start).map((r) => r.kg);
    const previous = before.length ? Math.max(...before) : null;
    if (previous != null && top.kg <= previous) continue;
    records.push({ exercise, kg: top.kg, previous, gain: previous == null ? null : round1(top.kg - previous), date: top.date });
  }
  records.sort((a, b) => (b.gain ?? 0) / (b.previous || 1) - (a.gain ?? 0) / (a.previous || 1) || a.exercise.localeCompare(b.exercise));

  const doneIn = (w: BilanWeek) => items.filter((i) =>
    i.judged.verdict.done && !i.judged.verdict.beforeStart && i.judged.facts.date >= w.from && i.judged.facts.date <= w.to);
  const byWeek = weeks.map(doneIn);
  const names = [...new Set(byWeek.flat().flatMap((i) => i.best.map((b) => b.name)))];
  const exercises = names.flatMap((name) => {
    const vals = byWeek.map((list) => {
      const v = list.flatMap((i) => i.best.filter((b) => b.name === name).map((b) => b.kg));
      return v.length ? Math.max(...v) : null;
    });
    const known = present(vals);
    if (known.length < 2) return [];
    const first = known[0], last = known[known.length - 1];
    return [{ name, weeks: vals, first, last, deltaPct: round1(((last - first) / first) * 100) }];
  });
  exercises.sort((a, b) => present(b.weeks).length - present(a.weeks).length || b.last - a.last || a.name.localeCompare(b.name));

  const tests = new Map<string, BilanProgress["tests"][number]>();
  const results = [...input.testResults].filter((r) => r.day <= to).sort((a, b) => a.day.localeCompare(b.day));
  const seen = new Map<string, { value: number; day: IsoDay }>();
  for (const r of results) {
    for (const v of r.values) {
      const key = `${r.test}|${v.key}`;
      const prev = seen.get(key) ?? null;
      if (r.day >= start) {
        tests.set(key, {
          test: r.test, label: v.label, unit: v.unit, date: r.day, value: v.value,
          previous: prev?.value ?? null, previousDate: prev?.day ?? null,
          better: !prev || prev.value === v.value ? (prev ? false : null) : v.lowerIsBetter ? v.value < prev.value : v.value > prev.value,
        });
      }
      seen.set(key, { value: v.value, day: r.day });
    }
  }

  const km = byWeek.map((list) => {
    const v = present(list.map((i) => i.km?.value ?? i.strengthKm));
    return v.length ? round1(sum(v)) : null;
  });
  return {
    records,
    exercises: exercises.slice(0, MAX_EXERCISES),
    tests: [...tests.values()],
    runKm: { weeks: km, total: present(km).length ? round1(sum(present(km))) : null },
  };
}

// ── Données manquantes ───────────────────────────────────────────────────────

export type GapKey =
  | "sans_reponse" | "rpe" | "duree" | "distance" | "non_confirme" | "origine_inconnue" | "series" | "critere" | "prevu"
  | "wellness" | "sommeil" | "weekly_review";

export const GAP_LABEL: Record<GapKey, string> = {
  sans_reponse: "séances dues sans réponse de l'athlète",
  rpe: "séances faites sans RPE",
  duree: "séances faites sans durée réelle",
  distance: "séances de course faites sans distance réelle",
  non_confirme: "séances d'endurance dont la durée ou la distance est restée au prévu, non confirmée",
  origine_inconnue: "séances d'endurance d'avant le 23/12/2026 : durée ou distance peut-être reprise du prévu",
  series: "séances de musculation faites sans aucune série cochée",
  critere: "séances faites avec un critère, sans réponse de l'athlète",
  prevu: "séances de musculation faites sans prévu gardé : comparées au programme actuel",
  wellness: "jours sans wellness",
  sommeil: "jours remplis sans heures de sommeil déclarées par l'athlète",
  weekly_review: "weekly reviews non envoyées",
};

export interface Gap { key: GapKey; missing: number; of: number }

/** Ce qui manque dans les séances comptées ; les lignes à zéro sont omises. */
export function sessionGaps(items: readonly BilanItem[]): Gap[] {
  const counted = items.filter((i) => i.judged.verdict.counted);
  const due = counted.filter((i) => i.judged.verdict.due);
  const done = counted.filter((i) => i.judged.verdict.done);
  const energy = done.filter((i) => i.kind === "energy");
  const strength = done.filter((i) => i.kind === "workout");
  const runs = energy.filter((i) => i.running);
  const criteria = done.filter((i) => i.criterion);
  const gap = (key: GapKey, list: readonly BilanItem[], test: (i: BilanItem) => boolean): Gap => ({ key, missing: list.filter(test).length, of: list.length });
  return [
    gap("sans_reponse", due, (i) => i.judged.verdict.state === "missed" || i.judged.verdict.state === "to_confirm"),
    gap("rpe", done, (i) => i.rpe == null),
    gap("duree", done, (i) => !i.minutes),
    gap("distance", runs, (i) => !i.km),
    gap("non_confirme", energy, (i) => i.unconfirmed.length > 0),
    gap("origine_inconnue", energy, (i) => i.minutes?.source === "unknown" || i.km?.source === "unknown"),
    gap("series", strength, (i) => i.sets!.done === 0),
    gap("critere", criteria, (i) => i.criterionMet == null),
    gap("prevu", strength, (i) => !i.sets!.planFrozen),
  ].filter((g) => g.missing > 0);
}

export function wellnessGaps(w: Pick<BilanWellness, "days" | "nights">): Gap[] {
  return [
    { key: "wellness" as const, missing: w.days.of - w.days.n, of: w.days.of },
    { key: "sommeil" as const, missing: Math.max(0, w.days.n - w.nights), of: w.days.n },
  ].filter((g) => g.missing > 0);
}

// ── Résultat ─────────────────────────────────────────────────────────────────

export interface BilanWeekResult {
  week: BilanWeek;
  sessions: BilanSessions;
  volume: BilanVolume;
  wellness: BilanWellness;
  /** `null` : weekly review pas activée pour cet athlète. */
  reviews: BilanReviews | null;
}

export interface BilanSession {
  id: string;
  kind: "workout" | "energy" | "test" | "competition";
  date: IsoDay;
  name: string;
  type: BilanType | null;
  state: SessionState;
  due: boolean;
  done: boolean;
  extra: boolean;
  movedFrom: IsoDay | null;
  reason: CancelReason | null;
  excused: boolean;
}

export interface Bilan {
  version: typeof BILAN_VERSION;
  /** Jour du calcul. */
  asOf: IsoDay;
  period: BilanPeriod;
  coachingStart: IsoDay | null;
  /** Faux : la période n'est pas finie. */
  complete: boolean;
  sessions: BilanSessions;
  volume: BilanVolume;
  byType: { type: BilanType; attendance: Attendance; volume: BilanVolume }[];
  weeks: BilanWeekResult[];
  wellness: BilanWellness & {
    /** Première et dernière semaine de la période ; `null` si l'une n'a pas assez de réponses. */
    change: Record<WellnessMetric, { first: number; last: number; delta: number } | null>;
    sleepTargetH: number | null;
  };
  /** `null` : weekly review pas activée pour cet athlète. */
  reviews: BilanReviews | null;
  habits: BilanHabits | null;
  nutrition: BilanNutrition | null;
  progress: BilanProgress;
  /** Chaque séance de la période, pour l'app (l'API donne les siennes dans `/summary`). */
  list: BilanSession[];
  missing: Gap[];
}

const inRange = (d: IsoDay, from: IsoDay, to: IsoDay) => d >= from && d <= to;

export function computeBilan(input: BilanInput): Bilan {
  const { from, to, weeks } = input.period;
  const items = bilanItems(input);
  const ctx = contextOf(input);
  const events = [
    ...input.tests.map((t) => ({ kind: "test" as const, id: t.id, name: t.title ?? "Test", facts: eventFacts("test", t.date, t.completed === true) })),
    ...input.competitions.map((c) => ({ kind: "competition" as const, id: c.id, name: c.name ?? "Compétition", facts: eventFacts("competition", c.date, c.filled) })),
  ].map((e) => ({ ...e, judged: judge([e.facts], ctx)[0] }));
  const judgedEvents = events.map((e) => e.judged);

  const mine = items.filter((i) => inRange(i.judged.facts.date, from, to));
  const between = (a: IsoDay, b: IsoDay) => mine.filter((i) => inRange(i.judged.facts.date, a, b));

  const weekResults = weeks.map((week): BilanWeekResult => ({
    week,
    sessions: sessionsOf(items, judgedEvents, week.from, week.to),
    volume: volumeOf(between(week.from, week.to)),
    wellness: wellnessOf(input.wellness, week.from, week.to, input),
    reviews: reviewsOf(input, week.from, week.to),
  }));
  const wellness = wellnessOf(input.wellness, from, to, input);
  const first = weekResults[0]?.wellness, last = weekResults[weekResults.length - 1]?.wellness;
  const change = Object.fromEntries(WELLNESS_METRICS.map((m) => {
    const a = first?.avg[m], b = last?.avg[m];
    return [m, weekResults.length > 1 && a != null && b != null ? { first: a, last: b, delta: round1(b - a) } : null];
  })) as Bilan["wellness"]["change"];

  const reviews = reviewsOf(input, from, to);
  const missing: Gap[] = [
    ...sessionGaps(mine),
    ...wellnessGaps(wellness),
    { key: "weekly_review" as const, missing: reviews ? reviews.sent.of - reviews.sent.n : 0, of: reviews?.sent.of ?? 0 },
  ].filter((g) => g.missing > 0);

  const list: BilanSession[] = [
    ...mine.map((i) => ({ id: i.id, kind: i.kind, name: i.name, type: i.type as BilanType | null, judged: i.judged })),
    ...events.filter((e) => inRange(e.judged.facts.date, from, to)).map((e) => ({ id: e.id, kind: e.kind, name: e.name, type: null, judged: e.judged })),
  ].map(({ judged: { facts: f, verdict: v }, ...s }) => ({
    ...s,
    date: f.date, state: v.state, due: v.due && (v.counted || f.kind === "test" || f.kind === "competition") && !v.beforeStart, done: v.done,
    extra: v.extra,
    movedFrom: f.originalDate && f.originalDate !== f.date ? f.originalDate : null,
    reason: f.cancelReason, excused: v.excused,
  })).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

  return {
    version: BILAN_VERSION,
    asOf: input.today,
    period: input.period,
    coachingStart: input.coachingStart,
    complete: input.today > to,
    sessions: sessionsOf(items, judgedEvents, from, to),
    volume: volumeOf(mine),
    byType: BILAN_TYPES.map((type) => ({ type, items: items.filter((i) => i.type === type) }))
      .filter(({ items: list2 }) => list2.some((i) => inRange(i.judged.facts.date, from, to) && i.judged.verdict.counted))
      .map(({ type, items: list2 }) => ({
        type,
        attendance: attendanceOf(list2.map((i) => i.judged), from, to),
        volume: volumeOf(list2.filter((i) => inRange(i.judged.facts.date, from, to))),
      })),
    weeks: weekResults,
    wellness: { ...wellness, change, sleepTargetH: input.sleepTargetH },
    reviews,
    habits: habitsOf(input, from, to),
    nutrition: nutritionOf(input, from, to),
    progress: progressOf(input, items),
    list,
    missing,
  };
}

// ── À retenir ────────────────────────────────────────────────────────────────

/** Seuils validés par Hugo le 23/12/2026. */
export const TAKEAWAY_RULES = {
  attendanceGood: 85, attendanceMinDue: 6, attendanceLow: 70,
  criteriaGood: 80, criteriaMin: 3,
  commitmentsGood: 75, commitmentsMin: 3,
  wellnessGood: 80, wellnessLow: 50,
  wellnessDelta: 0.5,
  painDays: 3,
  noAnswer: 3,
  sleepGapH: 0.5, sleepMinNights: 7,
  rirDelta: 1, rirMinSets: 10,
  setsLow: 80,
  reviewsLow: 75,
  strengths: 3, levers: 2,
} as const;

export type TakeawayKey =
  | "assiduite" | "records" | "tests" | "criteres" | "weekly_reviews" | "engagements" | "wellness_rempli" | "bien_etre"
  | "douleur" | "sans_reponse" | "sommeil" | "rir" | "series";

export interface Takeaway { key: TakeawayKey; text: string }
export interface Takeaways { strengths: Takeaway[]; levers: Takeaway[] }

/** Règles qui lisent des réponses couvertes par l'accord santé (douleur, bilan hebdo). */
export const HEALTH_TAKEAWAYS: ReadonlySet<TakeawayKey> = new Set<TakeawayKey>(["douleur", "weekly_reviews", "engagements"]);

const fr = (n: number) => String(n).replace(".", ",");
const METRIC_NAME: Partial<Record<WellnessMetric, string>> = {
  fatigue: "Récupération", sommeil: "Qualité du sommeil", stress: "Sérénité", energie: "Énergie", doms: "Fraîcheur musculaire", envie: "Envie de s'entraîner",
};

/** La note (1 à 5) qui a le plus bougé dans le sens demandé, d'au moins 0,5 point. */
function biggestChange(b: Bilan, sign: 1 | -1, skip: ReadonlySet<WellnessMetric>): Takeaway | null {
  const moves = (Object.keys(METRIC_NAME) as WellnessMetric[])
    .filter((m) => !skip.has(m))
    .flatMap((m) => (b.wellness.change[m] ? [{ m, ...b.wellness.change[m]! }] : []))
    .filter((x) => x.delta * sign >= TAKEAWAY_RULES.wellnessDelta)
    .sort((x, y) => (y.delta - x.delta) * sign);
  const top = moves[0];
  if (!top) return null;
  return { key: "bien_etre", text: `${METRIC_NAME[top.m]} : de ${fr(top.first)} à ${fr(top.last)} sur 5 entre S1 et S${b.weeks.length}.` };
}

/**
 * 3 points forts et 1 ou 2 leviers : les premières règles vraies de chaque
 * liste, dans l'ordre validé par Hugo, qui les corrige avant l'appel.
 * `health: false` écarte ce que l'accord IA de l'athlète ne couvre pas.
 */
export function takeaways(b: Bilan, opts: { health: boolean } = { health: true }): Takeaways {
  const R = TAKEAWAY_RULES;
  const { attendance: a, criteria } = b.sessions;
  const { volume: v, wellness: w, progress: p } = b;
  const none = { n: 0, of: 0, pct: null };
  const sent = b.reviews?.sent ?? none;
  const kept = b.reviews?.commitments ?? { ...none, partly: 0 };
  const beaten = p.records.filter((r) => r.gain != null);
  const better = p.tests.filter((t) => t.better);
  const skip = new Set<WellnessMetric>(opts.health ? [] : ["envie"]);
  const noAnswer = a.missed + a.toConfirm;
  const t = (key: TakeawayKey, on: boolean, text: () => string): Takeaway | null => (on ? { key, text: text() } : null);

  const strengths = [
    t("assiduite", a.pct != null && a.due >= R.attendanceMinDue && a.pct >= R.attendanceGood, () => `${a.done} séances faites sur ${a.due} (${a.pct} %).`),
    t("records", beaten.length > 0, () =>
      `${beaten.length > 1 ? `${beaten.length} records battus, dont` : "Record battu :"} ${beaten[0].exercise} à ${fr(beaten[0].kg)} kg (+${fr(beaten[0].gain!)} kg).`),
    t("tests", better.length > 0, () => {
      const x = better[0], unit = x.unit ? ` ${x.unit}` : "";
      return `${x.test} : ${fr(x.value)}${unit}, contre ${fr(x.previous!)}${unit} le ${fmtDay(x.previousDate)}.`;
    }),
    t("criteres", criteria.of >= R.criteriaMin && criteria.pct! >= R.criteriaGood, () => `Critère de séance atteint ${criteria.n} fois sur ${criteria.of}.`),
    t("weekly_reviews", sent.of > 0 && sent.n === sent.of, () => `Toutes les weekly reviews envoyées (${sent.n} sur ${sent.of}).`),
    t("engagements", kept.of >= R.commitmentsMin && kept.pct! >= R.commitmentsGood, () =>
      `${kept.n} engagements tenus sur ${kept.of}${kept.partly ? `, dont ${kept.partly} en partie` : ""}.`),
    t("wellness_rempli", w.days.pct != null && w.days.pct >= R.wellnessGood, () => `Wellness rempli ${w.days.n} jours sur ${w.days.of}.`),
    biggestChange(b, 1, skip),
  ];
  const levers = [
    t("douleur", w.pain.days >= R.painDays, () => `Douleur de ${PAIN_EXCUSE}/10 ou plus pendant ${w.pain.days} jours (maximum ${w.pain.max}/10).`),
    t("assiduite", a.pct != null && a.pct < R.attendanceLow, () => `${a.done} séances faites sur ${a.due} (${a.pct} %).`),
    t("sans_reponse", noAnswer >= R.noAnswer, () => `${noAnswer} séances sans réponse.`),
    t("sommeil", w.sleepTargetH != null && w.avg.sleepH != null && w.nights >= R.sleepMinNights && w.sleepTargetH - w.avg.sleepH >= R.sleepGapH, () =>
      `${fr(w.avg.sleepH!)} h de sommeil en moyenne, pour un objectif de ${fr(w.sleepTargetH!)} h.`),
    biggestChange(b, -1, skip),
    t("rir", v.rir != null && v.rir.sets >= R.rirMinSets && Math.abs(v.rir.delta) >= R.rirDelta, () =>
      `RIR réel de ${fr(v.rir!.real)} pour ${fr(v.rir!.target)} visé : charges ${v.rir!.delta > 0 ? "trop légères" : "trop lourdes"}.`),
    t("series", v.sets.compared?.pct != null && v.sets.compared.pct < R.setsLow, () =>
      `${v.sets.compared!.done} séries faites sur ${v.sets.compared!.planned} dans les séances réalisées.`),
    t("weekly_reviews", sent.pct != null && sent.pct < R.reviewsLow, () => `${sent.n} weekly review${sent.n > 1 ? "s" : ""} envoyée${sent.n > 1 ? "s" : ""} sur ${sent.of}.`),
    t("wellness_rempli", w.days.pct != null && w.days.pct < R.wellnessLow, () => `Wellness rempli ${w.days.n} jours sur ${w.days.of}.`),
  ];
  const keep = (list: (Takeaway | null)[], max: number) =>
    present(list).filter((x) => opts.health || !HEALTH_TAKEAWAYS.has(x.key)).slice(0, max);
  return { strengths: keep(strengths, R.strengths), levers: keep(levers, R.levers) };
}

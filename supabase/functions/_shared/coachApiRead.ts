/**
 * Ce que l'API coach laisse lire à l'assistant IA d'un coach.
 *
 * Même principe que `aiGuard.ts` : on expose des champs nommés, retypés et
 * bornés, jamais le JSON brut d'`app_data`. Un champ ajouté demain dans l'app
 * ne part pas chez un tiers sans que quelqu'un l'ait ajouté ici exprès.
 *
 * Exclu volontairement : tout texte libre écrit par l'athlète (ressenti,
 * commentaires de séance, note d'interruption de sommeil, commentaire de
 * blessure, commentaire de compétition, note de résultat de test). Deux
 * exceptions, que le texte de consentement nomme : le titre des événements de
 * son calendrier (examens, voyages…) et les notes tapées sur les blocs d'une
 * séance d'énergie (chronos, allures), sous le texte IA du 28/12/2026
 * (`blockNotesOut`). Le texte libre est là où une donnée de santé non prévue peut se
 * glisser — un diagnostic, un traitement, un cycle — et l'athlète a consenti
 * à l'analyse de ses données d'entraînement, pas de ses confidences.
 *
 * Douleur et maladie du matin, zones et bilan hebdomadaire : bloc
 * `details_sante` (`coachApiHealthDetails.ts`), sous le texte IA du 15/11/2026.
 *
 * Module pur, testé par vitest.
 */
import { attendanceOf, energyFacts, excuseFinder, judge, PUBLIC_STATE, workoutFacts, type ExcuseSources, type Judged } from "./domain/sessionState.ts";
import { addedExercisesOf } from "./domain/athleteMods.ts";
import { type BilanItem, bilanItems, type BilanSessionsInput, energySessionOf, sessionGaps, wellnessGaps, wellnessOf } from "./domain/bilan.ts";
import { gapsOut } from "./coachApiBilan.ts";
import { isUnconfirmed, parsePlannedFields } from "./domain/sessionEntry.ts";
import { exportableInjuries } from "./domain/injuries.ts";
import { wellnessEntries, wellnessScore } from "./domain/wellness.ts";
import type { SummaryHealth } from "./coachApiHealth.ts";
import { athletePaces, paceTargetsOf } from "./coachApiPaces.ts";
import { S1_REF_KEY } from "./domain/namedPaces.ts";
import {
  isPlannedRunSession,
  plannedKmBetween,
  plannedRuns,
  runPlanContextFromRefs,
  type PlannedRunInput,
} from "./domain/plannedRunKm.ts";
import type { PlanStepForLoad } from "./domain/trainingLoad.ts";
import { buildHealthDetails, type HealthDetailsInput } from "./coachApiHealthDetails.ts";
import { cleanText, type ExerciceParamsShape, isWeekRecord, type ProgSessionShape } from "./coachApiOps.ts";

type Obj = Record<string, unknown>;

function obj(v: unknown): Obj {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}

/** Nombre dans une plage, sinon null — jamais un zéro inventé. */
function num(v: unknown, min: number, max: number): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return Math.round(n * 100) / 100;
}

/** Libellé court issu d'une liste (zone, type, sport) : borné, sans saut de ligne. */
function label(v: unknown, max = 40): string | null {
  if (typeof v !== "string") return null;
  const s = v.replace(/[\r\n`$]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return s || null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: unknown): s is string {
  return typeof s === "string" && DATE.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

function inRange(d: unknown, from: string, to: string): d is string {
  return isIsoDate(d) && d >= from && d <= to;
}

function hm(v: unknown): string | null {
  const o = obj(v);
  const h = num(o.h, 0, 23);
  const m = num(o.m, 0, 59);
  return h === null || m === null ? null : `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ─────────────────────────────── Période ────────────────────────────────────

export const MAX_DAYS = 90;
export const DEFAULT_DAYS = 28;

function addDays(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Période demandée, bornée à 90 jours. `today` au format AAAA-MM-JJ. */
export function parsePeriod(
  fromRaw: string | null,
  toRaw: string | null,
  today: string,
): { ok: true; from: string; to: string } | { ok: false; error: string } {
  const to = toRaw ?? today;
  if (!isIsoDate(to)) return { ok: false, error: "to : date AAAA-MM-JJ attendue" };
  const from = fromRaw ?? addDays(to, -(DEFAULT_DAYS - 1));
  if (!isIsoDate(from)) return { ok: false, error: "from : date AAAA-MM-JJ attendue" };
  if (from > to) return { ok: false, error: "from doit précéder to" };
  if (addDays(from, MAX_DAYS - 1) < to) return { ok: false, error: `${MAX_DAYS} jours maximum par requête` };
  return { ok: true, from, to };
}

// ─────────────────────────────── Programme ──────────────────────────────────

const PARAM_KEYS = [
  "nb_series", "cluster", "reps", "reps_max", "reps_mode", "charge_unit", "charge", "rir", "tempo", "manual_rm",
] as const;

function pickParams(p: unknown): Obj {
  const o = obj(p);
  const out: Obj = {};
  for (const k of PARAM_KEYS) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

function readParams(p: unknown): Obj | Record<string, Obj> {
  if (!isWeekRecord(p)) return pickParams(p);
  const out: Record<string, Obj> = {};
  for (const [k, v] of Object.entries(p as Record<string, ExerciceParamsShape>)) {
    if (/^\d+$/.test(k) && v) out[k] = pickParams(v);
  }
  return out;
}

/**
 * Programme `asp:prog` sous la forme que les propositions réutilisent : mêmes
 * ids, mêmes noms de champs, mêmes paramètres. L'assistant lit ici ce qu'il
 * citera dans ses opérations.
 *
 * `prochaine_occurrence` : numéro de la prochaine fois que la séance aura lieu
 * — c'est la valeur à passer dans `a_partir_de` pour qu'une modification
 * vaille à partir de maintenant.
 */
export function readProgram(prog: unknown, nextOccurrence: Map<string, number>) {
  const sessions = Array.isArray(prog) ? (prog as ProgSessionShape[]) : [];
  return sessions.map((s) => ({
    id: s.id,
    name: label(s.name, 80),
    short: label(s.short, 8),
    day_of_week: typeof s.day_of_week === "number" ? s.day_of_week : null,
    recurrence: s.recurrence === "once" ? "once" : "weekly",
    // Archivée par le coach : hors du calendrier, à ne pas replacer.
    archivee: !!s.archived_at,
    prochaine_occurrence: nextOccurrence.get(s.id) ?? 1,
    blocs: (s.blocs ?? []).map((b) => ({
      id: b.id,
      name: label(b.name, 80),
      category: label(b.category),
      instructions: typeof b.instructions === "string" ? cleanText(b.instructions.slice(0, 1000), 1000, "instructions") : null,
      exercices: (b.exercices ?? []).map((e) => ({
        id: e.id,
        exercise_name: label(e.exercise_name, 80),
        dans_bibliotheque: !!e.exercise_id,
        mode: e.mode,
        libre_text: typeof e.libre_text === "string" ? cleanText(e.libre_text.slice(0, 500), 500, "libre_text") : null,
        comment: typeof e.comment === "string" ? cleanText(e.comment.slice(0, 500), 500, "comment") : null,
        params: e.mode === "methode" ? null : readParams(e.params),
      })),
    })),
  }));
}

// ─────────────────────────────── Synthèse ───────────────────────────────────

/** `{ [key]: list }`, ou rien pour une liste vide : la sortie ne change pas sans données. */
function withList<K extends string, T>(key: K, list: T[]): Partial<Record<K, T[]>> {
  return list.length > 0 ? ({ [key]: list } as Record<K, T[]>) : {};
}

/** Colonnes d'état d'une séance (règle `domain/sessionState`), jamais transmises telles quelles. */
export interface SessionStateColumns {
  validation_source?: string | null;
  cancel_kind?: string | null;
  cancel_reason?: string | null;
  moved_to?: string | null;
  original_scheduled_date?: string | null;
  added_by_athlete?: boolean | null;
  sets_total?: number | null;
  sets_done?: number | null;
  has_entries?: boolean | null;
}

/**
 * Ce que l'assistant lit d'une séance : l'état de la règle commune. « Manquée » et
 * « à confirmer » se confondent (`sans_reponse`) : les distinguer révélerait ce
 * que la montre a vu. La raison d'une annulation (par l'athlète) ne sort que si
 * son accord IA la nomme (`cancelReasons`).
 */
function publicState({ facts, verdict }: Judged, cancelReasons: boolean) {
  return {
    statut: PUBLIC_STATE[verdict.state],
    ...(cancelReasons && verdict.state === "cancelled" ? { raison_annulation: facts.cancelReason } : {}),
    ...(facts.movedTo ? { deplacee_au: facts.movedTo } : {}),
    ...(facts.originalDate && facts.originalDate !== facts.date ? { deplacee_du: facts.originalDate } : {}),
  };
}

export interface SummaryInput {
  athlete: { id: string; first_name: string | null; full_name: string | null };
  from: string;
  to: string;
  /** Jour courant (Paris) : une séance n'est due qu'une fois son jour passé. */
  today: string;
  /** « Début du coaching » (RPC `coaching_start`) : rien n'est compté avant. */
  coachingStart?: string | null;
  /** Valeurs `app_data` par clé : asp:goals. */
  appData: Record<string, unknown>;
  /** Wellness, pesées et objectif de poids : tables santé (`readSummaryHealth`). */
  health: SummaryHealth;
  /**
   * Détails santé (`readHealthDetails`), seulement si l'athlète a accepté le
   * texte IA qui les nomme ; absent sinon, et le bloc `details_sante` aussi.
   */
  healthDetails?: HealthDetailsInput | null;
  /** L'athlète a accepté le texte IA qui nomme les raisons d'annulation (`AI_CANCEL_REASONS_SINCE`). */
  cancelReasons?: boolean;
  /** L'athlète a accepté le texte IA qui nomme les notes de bloc (`AI_BLOCK_NOTES_SINCE`). */
  blockNotes?: boolean;
  prog: unknown;
  workoutLogs: Array<{
    id?: string;
    /** Réponse de l'athlète à « Séance validée si… ». */
    criterion_met?: boolean | null;
    /** Prévu figé au moment de la séance. */
    prescribed?: unknown;
    scheduled_date: string;
    session_id: string | null;
    session_name: string | null;
    status: string;
    rpe_score: number | null;
    duration_s: number | null;
    athlete_modifications: unknown;
  } & SessionStateColumns>;
  /** Places des séances sans prévu figé, pour lire la bonne occurrence du programme. */
  occurrenceLogs?: BilanSessionsInput["occurrenceLogs"];
  prs: Array<{ date: string; exercise_ref: string; kg: number }>;
  activities: Array<Record<string, unknown>>;
  dailies: Array<Record<string, unknown>>;
  /**
   * Sources de montre jamais transmises à l'IA (`data_source_policies.ai_allowed
   * = false` : Garmin par décision du 27/10/2026, COROS par précaution). Leurs
   * activités n'arrivent pas dans `activities` : l'assistant doit le savoir
   * pour ne pas conclure « aucune sortie ». Les noms seulement, aucun compte.
   */
  excludedSources?: string[];
  /** Compétitions à partir du début de la période (`competitions`). */
  competitions?: Array<{ id?: string; date: string; name: string | null; type: string | null; priority: string | null; location: string | null }>;
  /** Tests planifiés (`test_sessions`). */
  tests?: Array<{ id?: string; date: string; title: string | null; type: string | null; completed: boolean | null; results_structured: unknown }>;
  /** Blessures (`medical_entries`, colonnes `INJURY_EXPORT_COLUMNS` seulement). */
  injuries?: unknown[];
  /** Événements saisis par l'athlète (`athlete_life_events`). */
  lifeEvents?: Array<{ id?: string; date_start: string; date_end: string; title: string | null; kind?: string | null; unavailable?: boolean | null }>;
  /** Thèmes du jour posés par le coach (`day_themes`). */
  dayThemes?: Array<{ date: string; label: string | null; intensity: string | null; dominante: string | null }>;
  /** Séances énergétiques planifiées (`energy_session_assignments`). */
  energyLogs?: Array<{
    id?: string;
    criterion_met?: boolean | null;
    prescribed?: unknown;
    energy_session_id?: string;
    scheduled_date: string;
    status: string;
    rpe_score: number | null;
    actual_duration_min: number | null;
    distance_km: number | null;
    /** Valeurs restées au prévu, jamais confirmées par l'athlète. */
    planned_fields?: unknown;
    energy_sessions: {
      name: string | null;
      session_kind: string | null;
      /** course, velo, natation, rameur, autre ; absente = course. */
      modality?: string | null;
      total_duration_s: number | null;
      total_distance_m: number | null;
      /** Étapes : cibles d'allure (`cibles_allure`) et km prévus. */
      intervals?: unknown;
      /** Lus pour le critère de validation seulement. */
      notes?: string | null;
      classique_structure?: unknown;
      success_criterion?: string | null;
    } | null;
    /** Blocs cochés : comptés. Leurs notes : transmises sous accord (`blockNotesOut`). */
    block_logs?: unknown;
  } & SessionStateColumns>;
  /**
   * Références de course de l'athlète (`paceRefsFrom`) : VMA, VC retenue,
   * seuil 1, allures fixées. Absentes : ni `allures`, ni allure sous les cibles.
   */
  paceRefs?: Record<string, number>;
  /** Bornes FC des 5 zones du jour (`hr_zone_bounds_at`) : km des blocs ciblés en zone FC. */
  zoneBounds?: number[] | null;
}

const ENERGY_MODALITIES = new Set(["course", "velo", "natation", "rameur", "autre"]);

/** Modalité d'une séance énergie : absente ou inconnue = course (défaut de l'app). */
export function energyModality(m: unknown): string {
  return typeof m === "string" && ENERGY_MODALITIES.has(m) ? m : "course";
}

type EnergyLog = NonNullable<SummaryInput["energyLogs"]>[number];

/** Contexte des km prévus : les références de l'athlète, sans valeur de montre (`readPaceRefs`). */
export function apiRunContext(paceRefs: Record<string, number> | null | undefined, zoneBounds?: number[] | null) {
  const refs = { ...(paceRefs ?? {}) };
  const s1 = refs[S1_REF_KEY] ?? null;
  delete refs[S1_REF_KEY];
  return runPlanContextFromRefs(refs, { csKmh: refs.VC ?? null, s1Kmh: s1, bounds: zoneBounds ?? null });
}

/**
 * Km de course prévus de chaque séance, par le calcul de la carte « Course à
 * pied » du Planning (`plannedRunKm`) : chaque bloc en durée converti avec son
 * allure cible, blocs vélo / rameur exclus. Clé : index dans `logs`.
 */
export function energyPlannedKm(logs: readonly EnergyLog[], paceRefs: Record<string, number> | null | undefined, zoneBounds?: number[] | null) {
  const ctx = apiRunContext(paceRefs, zoneBounds);
  const rows: PlannedRunInput[] = logs.map((l, i) => {
    const e = l.energy_sessions;
    return {
      id: String(i),
      day: l.scheduled_date,
      status: l.status ?? null,
      sessionKind: e?.session_kind ?? null,
      modality: e?.modality ?? null,
      intervals: Array.isArray(e?.intervals) ? (e!.intervals as PlanStepForLoad[]) : null,
      totalDistanceM: e?.total_distance_m == null ? null : Number(e.total_distance_m),
    };
  });
  const runs = plannedRuns(rows, ctx);
  return { rows, runs, byIndex: new Map(runs.map((r) => [Number(r.id), r])) };
}

/** `duree_min` / `distance_km` renvoyées telles que prévues, sans confirmation de l'athlète. */
function unconfirmedOut(l: EnergyLog): string[] {
  const f = parsePlannedFields(l.planned_fields);
  return [
    ...(isUnconfirmed(f, "duree") && l.actual_duration_min != null ? ["duree_min"] : []),
    ...(isUnconfirmed(f, "distance") && l.distance_km != null ? ["distance_km"] : []),
  ];
}

/** Ce qui était demandé sur un bloc : « 400 m », « 3 min », « 20 cal ». */
function blockAsk(duration: unknown): string | null {
  const d = obj(duration);
  const v = num(d.value, 1, 1_000_000);
  if (v == null) return null;
  if (d.kind === "distance") return `${v} m`;
  if (d.kind === "calories") return `${v} cal`;
  if (d.kind !== "time") return null;
  const min = Math.floor(v / 60);
  const s = Math.round(v % 60);
  if (!min) return `${s} s`;
  return s ? `${min} min ${s} s` : `${min} min`;
}

/**
 * Notes tapées à la main sur les blocs d'une séance d'énergie (chronos,
 * allures), dans l'ordre de l'écran de saisie (`logBlocks`). `block_logs` n'est
 * écrit que par les écrans de l'athlète : aucune donnée de montre. Seule la note
 * sort, bornée. Celle d'un bloc disparu de la séance suit, sans numéro.
 */
export function blockNotesOut(blockLogs: unknown, intervals: unknown) {
  const logs = obj(blockLogs);
  const blocks: Array<{ id: string; rep: string | null; ask: string | null }> = [];
  const walk = (list: unknown, repeat: number) => {
    if (!Array.isArray(list)) return;
    for (const step of list) {
      const s = obj(step);
      if (s.type === "interval" && s.role === "work") {
        for (let r = 0; r < repeat && blocks.length < 200; r++) {
          blocks.push({
            id: repeat > 1 ? `${s.id}__r${r}` : String(s.id),
            rep: repeat > 1 ? `${r + 1}/${repeat}` : null,
            ask: blockAsk(s.duration),
          });
        }
      } else if (s.type === "group") {
        walk(s.children, (num(s.repeat, 1, 200) ?? 1) * repeat);
      }
    }
  };
  walk(intervals, 1);
  const noteOf = (id: string) => label(obj(logs[id]).note, 200);
  const known = new Set(blocks.map((b) => b.id));
  const out: Array<{ bloc?: number; repetition?: string; demande?: string; note: string }> = [];
  blocks.forEach((b, i) => {
    const note = noteOf(b.id);
    if (!note) return;
    out.push({ bloc: i + 1, ...(b.rep ? { repetition: b.rep } : {}), ...(b.ask ? { demande: b.ask } : {}), note });
  });
  for (const id of Object.keys(logs)) {
    const note = known.has(id) ? null : noteOf(id);
    if (note) out.push({ note });
  }
  return out.slice(0, 60);
}

/**
 * Séances énergie, prévues et réalisées : km de course du Planning
 * (`energyPlannedKm`), modalité, cibles d'allure. Ni les notes de l'athlète ni
 * ses validations de blocs : texte libre. Les notes de bloc ne sortent que par
 * le résumé, sous accord (`blockNotesOut`).
 */
export function energySessionsOut(
  logs: readonly EnergyLog[],
  paceRefs: Record<string, number> | null | undefined,
  zoneBounds?: number[] | null,
  planned = energyPlannedKm(logs, paceRefs, zoneBounds),
) {
  return logs.map((l, i) => {
    const e = l.energy_sessions ?? { name: null, session_kind: null, total_duration_s: null, total_distance_m: null };
    const run = planned.byIndex.get(i);
    const isRun = isPlannedRunSession(planned.rows[i]);
    // Course : km du Planning (temps converti avec l'allure cible). Autre
    // sport : la distance saisie de la séance, s'il y en a une.
    const distKm = isRun
      ? run && (run.km > 0 || run.complete) ? num(Math.round(run.km * 10) / 10, 0, 1000) : null
      : e.total_distance_m == null || Number(e.total_distance_m) <= 0 ? null : num(Number(e.total_distance_m) / 1000, 0, 1000);
    return {
      date: l.scheduled_date,
      energy_session_id: l.energy_session_id ?? null,
      nom: label(e.name, 80),
      type: label(e.session_kind, 20),
      modality: energyModality(e.modality),
      statut: label(l.status, 20),
      duree_prevue_min: e.total_duration_s == null ? null : num(Math.round(Number(e.total_duration_s) / 60), 0, 2000),
      distance_prevue_km: distKm,
      ...(isRun && run && run.estimatedKm > 0 ? { distance_prevue_estimee_km: Math.round(run.estimatedKm * 10) / 10 } : {}),
      ...(isRun && run && !run.complete ? { distance_prevue_incomplete: true } : {}),
      rpe: num(l.rpe_score, 1, 10),
      duree_min: num(l.actual_duration_min, 0, 2000),
      distance_km: num(l.distance_km, 0, 1000),
      // Prévu repris tel quel, jamais confirmé : à ne pas lire comme un réalisé mesuré.
      ...withList("non_confirme", unconfirmedOut(l)),
      // Cibles « zone d'allure » (SV2…) et « % VMA / VC », avec l'allure de l'athlète.
      ...withList("cibles_allure", paceTargetsOf(l.energy_sessions?.intervals, paceRefs ?? null)),
    };
  });
}

/** Prénom seul : l'assistant n'a pas besoin du nom de famille pour analyser. */
export function firstName(a: { first_name: string | null; full_name: string | null }): string {
  return label(a.first_name, 40) ?? label((a.full_name ?? "").split(" ")[0], 40) ?? "Athlète";
}

function exerciseNames(prog: unknown): Map<string, string> {
  const names = new Map<string, string>();
  for (const s of Array.isArray(prog) ? (prog as ProgSessionShape[]) : []) {
    for (const b of s.blocs ?? []) for (const e of b.exercices ?? []) {
      const n = label(e.exercise_name, 80);
      if (n) names.set(e.id, n);
    }
  }
  return names;
}

function performedSets(mods: unknown, progNames: Map<string, string>) {
  const sets = obj(obj(mods).sessionSets);
  // Exercices ajoutés par l'athlète pendant la séance. Pris dans la banque : son
  // nom. Nom libre : c'est un texte de l'athlète, il ne sort pas.
  const added = addedExercisesOf(mods);
  const names = added.length
    ? new Map([...progNames, ...added.map((a) => [a.id, a.exercise_id ? `${a.name} (ajouté par l'athlète)` : "Exercice ajouté par l'athlète"] as [string, string])])
    : progNames;
  const out: Array<{ exercice_id: string; exercice: string; series: Array<{ kg: number | null; reps: number | null; rir: number | null; faite: boolean }> }> = [];
  for (const [exId, rows] of Object.entries(sets)) {
    const name = names.get(exId);
    // Exercice retiré du programme depuis : on ne sait plus ce que c'était,
    // et un nom deviné serait une donnée fausse.
    if (!name || !Array.isArray(rows)) continue;
    out.push({
      exercice_id: exId.slice(0, 80),
      exercice: name,
      series: rows.slice(0, 30).map((r) => {
        const o = obj(r);
        return {
          kg: num(o.kg, 0, 1000),
          reps: num(o.reps, 0, 200),
          rir: num(o.rir, 0, 10),
          faite: o.done === true && o.skipped !== true,
        };
      }),
    });
  }
  return out;
}

/** Le prescrit d'une séance passée, en face de `exercices` (même `exercice_id`). */
function prescribedOut(item: BilanItem) {
  return item.prescribed.map((e) => ({
    exercice_id: e.id,
    exercice: label(e.name, 80),
    unite_charge: e.chargeUnit,
    ...(e.iso ? { reps_en_secondes: true } : {}),
    series: e.sets.slice(0, 30).map((s) => ({
      reps: num(s.reps, 0, 3600), ...(s.repsMax != null ? { reps_max: num(s.repsMax, 0, 3600) } : {}),
      charge: num(s.charge, 0, 1000), rir: num(s.rir, 0, 10),
    })),
  }));
}

/** Critère « Séance validée si… » écrit par le coach, et la réponse de l'athlète. */
function criterionOut(item: BilanItem) {
  const texte = item.criterion ? cleanText(item.criterion.slice(0, 300), 300, "critere") : null;
  return texte ? { critere: { texte, atteint: item.criterionMet } } : {};
}

/** Séance à venir ou retirée : rien à mettre en face du prescrit. */
const isPastSession = (j: Judged) => j.verdict.state !== "todo" && j.verdict.state !== "removed";

/** `results_structured.variables` : nombres seulement, clés bornées. */
function testValues(raw: unknown): Record<string, number> | null {
  const vars = obj(obj(raw).variables);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(vars).slice(0, 30)) {
    const key = label(k, 40);
    const n = num(v, -1_000_000, 1_000_000);
    if (key && n !== null) out[key] = n;
  }
  return Object.keys(out).length ? out : null;
}

const SOURCE_NAMES: Record<string, string> = { garmin: "Garmin", coros: "COROS", file_import: "fichiers importés", manual: "saisie manuelle" };

/**
 * `montre.sources_exclues` : ce que l'assistant ne verra jamais, et pourquoi
 * une liste vide ne veut pas dire « pas de sortie ». Rien n'est lu dans les
 * tables de ces sources : ni nombre, ni date.
 */
function montreExclusions(sources: string[] | undefined) {
  const list = [...new Set((sources ?? []).map((s) => label(s, 20)).filter((s): s is string => !!s))].sort();
  if (list.length === 0) return {};
  const names = list.map((s) => SOURCE_NAMES[s] ?? s).join(" et ");
  return {
    sources_exclues: list,
    sources_exclues_note: `Les activités et journées ${names} ne sont jamais transmises à l'IA. Une liste vide ne veut pas dire que l'athlète ne s'est pas entraîné : le coach voit ces sorties dans Agon (Retours).`,
  };
}

export function buildSummary(input: SummaryInput) {
  const { from, to, appData, health } = input;
  const goals = obj(appData["asp:goals"]);
  // Jours ISO, bornés à la période.
  const wellness = wellnessEntries(health.wellness, from, to);
  const names = exerciseNames(input.prog);
  const energyLogs = (input.energyLogs ?? []).filter((l) => inRange(l.scheduled_date, from, to));
  const planned = energyPlannedKm(energyLogs, input.paceRefs, input.zoneBounds);
  const kmTotal = plannedKmBetween(planned.runs, from, to);
  // Même règle et mêmes nombres que l'application (`domain/sessionState`), montre écartée.
  const ctx = {
    today: input.today,
    coachingStart: input.coachingStart ?? null,
    excused: excuseFinder({
      wellness,
      injuries: (input.injuries ?? []) as ExcuseSources["injuries"],
      events: (input.lifeEvents ?? []) as ExcuseSources["events"],
    }),
  };
  const workouts = judge(input.workoutLogs.map((l) => workoutFacts(l as never)), ctx);
  const energy = judge((input.energyLogs ?? []).map((l) => energyFacts(l as never)), ctx);
  const attendance = attendanceOf([...workouts, ...energy], from, to);
  const energyStates = energy.filter((j) => inRange(j.facts.date, from, to));
  // Prescrit, critère et manques : la lecture du bilan (`domain/bilan`), sans montre.
  const items = bilanItems({
    today: input.today, coachingStart: input.coachingStart ?? null,
    excuses: { wellness, injuries: (input.injuries ?? []) as ExcuseSources["injuries"], events: (input.lifeEvents ?? []) as ExcuseSources["events"] },
    workouts: input.workoutLogs.map((l, i) => ({ ...l, id: l.id ?? `w${i}` })) as never,
    energy: energyLogs.map((l, i) => ({ ...l, id: l.id ?? `e${i}` })) as never,
    program: input.prog, occurrenceLogs: input.occurrenceLogs ?? [], records: [],
    runContext: apiRunContext(input.paceRefs, input.zoneBounds),
  });
  const workoutItems = items.slice(0, input.workoutLogs.length);
  const energyItems = items.slice(input.workoutLogs.length);
  // Une séance faite ou passée se relit avec ce qui était prévu ce jour-là. Le
  // total `km_course_prevus` reste celui de la carte du Planning (`planned`).
  const readLogs = energyLogs.map((l) => ({ ...l, energy_sessions: energySessionOf(l, input.today) as EnergyLog["energy_sessions"] }));

  return {
    athlete: { id: input.athlete.id, prenom: firstName(input.athlete) },
    periode: { du: from, au: to },
    echelles: {
      fatigue_sommeil_stress_energie_fraicheur_musculaire: "1 à 5, 5 = mieux",
      score_bien_etre: "0 à 100",
      rpe: "1 à 10",
      rir: "répétitions en réserve",
      douleur: "0 à 10",
    },
    objectifs: {
      seances_par_semaine: num(goals.sessionsPerWeek, 1, 14),
      sommeil_cible_h: num(goals.sleepTarget, 0, 24),
      coucher: hm(goals.sleepBedtime),
      lever: hm(goals.sleepWakeup),
      poids_cible_kg: num(health.targetKg, 20, 400),
    },
    bien_etre: wellness.map((e) => ({
      date: e.day,
      score: wellnessScore(e),
      fatigue: e.items.fatigue,
      sommeil: e.items.sommeil,
      stress: e.items.stress,
      energie: e.items.energie,
      fraicheur_musculaire: e.items.doms,
      sommeil_h: num(e.sleep.hours, 0, 24),
      // Oui / non seulement : le commentaire est du texte libre.
      blesse_malade: e.injuryNote != null,
    })),
    poids: health.weights
      .filter((p) => inRange(p.day, from, to))
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((p) => ({ date: p.day, kg: num(p.kg, 20, 400) }))
      .filter((p) => p.kg !== null),
    blessures: exportableInjuries(input.injuries ?? [], from, to),
    // Faites ÷ dues, muscu et énergie ; tests et compétitions sont à part (`evenements`).
    assiduite: {
      debut_du_coaching: input.coachingStart ?? null,
      faites: attendance.done,
      dues: attendance.due,
      pourcentage: attendance.pct,
      dont_faites_en_partie: attendance.partial,
      sans_reponse: attendance.toConfirm + attendance.missed,
      annulees: attendance.cancelled,
      en_plus: attendance.extra,
      repoussees_apres_la_periode: attendance.postponed,
    },
    seances: input.workoutLogs
      .map((l, i) => ({ l, state: workouts[i], item: workoutItems[i] }))
      .filter(({ l }) => inRange(l.scheduled_date, from, to))
      .sort((a, b) => a.l.scheduled_date.localeCompare(b.l.scheduled_date))
      .map(({ l, state, item }) => ({
        date: l.scheduled_date,
        // Pour retirer une séance prévue (remove_placement).
        session_id: l.session_id,
        nom: label(l.session_name, 80),
        ...publicState(state, input.cancelReasons === true),
        rpe: num(l.rpe_score, 1, 10),
        duree_min: l.duration_s === null ? null : num(Math.round(l.duration_s / 60), 0, 600),
        forme: num(obj(l.athlete_modifications).sessionForme, 1, 5),
        exercices: performedSets(l.athlete_modifications, new Map([...names, ...item.prescribed.map((e) => [e.id, label(e.name, 80) ?? ""] as [string, string]).filter(([, n]) => n)])),
        ...(isPastSession(state) ? { ...withList("prescrit", prescribedOut(item)), ...criterionOut(item) } : {}),
      })),
    // Événements de la période : ce qui contraint ou rythme le planning.
    evenements: {
      competitions: (input.competitions ?? [])
        .filter((c) => inRange(c.date, from, to))
        .map((c) => ({ id: c.id ?? null, date: c.date, nom: label(c.name, 80), type: label(c.type, 20), priorite: label(c.priority, 2), lieu: label(c.location, 80) })),
      // Les suivantes, pour périodiser vers elles.
      competitions_a_venir: (input.competitions ?? [])
        .filter((c) => isIsoDate(c.date) && c.date > to)
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(0, 5)
        .map((c) => ({ id: c.id ?? null, date: c.date, nom: label(c.name, 80), type: label(c.type, 20), priorite: label(c.priority, 2) })),
      tests: (input.tests ?? [])
        .filter((t) => inRange(t.date, from, to))
        .map((t) => ({
          id: t.id ?? null,
          date: t.date,
          titre: label(t.title, 80),
          type: label(t.type, 20),
          fait: t.completed === true,
          // Valeurs mesurées seulement ; la note libre de l'athlète reste chez lui.
          resultats: testValues(t.results_structured),
        })),
      // Titre écrit par l'athlète, transmis en clair (consentement du 30/10/2026).
      vie: (input.lifeEvents ?? [])
        .filter((e) => isIsoDate(e.date_start) && isIsoDate(e.date_end) && e.date_start <= to && e.date_end >= from)
        .map((e) => ({
          // L'id sert à modifier ou supprimer l'événement (update_life_event / delete_life_event).
          ...(typeof e.id === "string" ? { id: e.id } : {}),
          du: e.date_start,
          au: e.date_end,
          titre: label(e.title, 80),
          type: label(e.kind ?? "autre", 20),
          indisponible: e.unavailable !== false,
        })),
    },
    // Ce que le coach avait prévu pour chaque jour : à comparer avec ce qui a
    // été fait. La note du thème n'est pas transmise.
    themes_du_jour: (input.dayThemes ?? [])
      .filter((t) => inRange(t.date, from, to))
      .map((t) => ({
        date: t.date,
        label: label(t.label),
        intensite: label(t.intensity, 20),
        dominante: label(t.dominante, 20),
      })),
    seances_energie: energySessionsOut(readLogs, input.paceRefs, input.zoneBounds)
      .map((out, i) => ({
        ...out,
        ...publicState(energyStates[i], input.cancelReasons === true),
        ...(input.blockNotes === true
          ? withList("notes_blocs", blockNotesOut(energyLogs[i].block_logs, readLogs[i].energy_sessions?.intervals))
          : {}),
        ...(isPastSession(energyStates[i])
          ? { ...(energyItems[i].blocks ? { blocs: { coches: energyItems[i].blocks!.done, prevus: energyItems[i].blocks!.planned } } : {}), ...criterionOut(energyItems[i]) }
          : {}),
      })),
    // Total de la carte « Course à pied » du Planning sur la période.
    km_course_prevus: {
      km: kmTotal.km,
      dont_estimes_km: kmTotal.estimatedKm,
      seances: kmTotal.sessions,
      seances_sans_allure: kmTotal.missing,
    },
    records: input.prs
      .filter((p) => inRange(p.date, from, to))
      .map((p) => ({ date: p.date, exercice: label(p.exercise_ref, 80), kg: num(p.kg, 0, 1000) })),
    montre: {
      activites: input.activities
        .filter((a) => inRange(a.local_date, from, to))
        .map((a) => ({
          date: a.local_date as string,
          sport: label(a.sport),
          duree_min: a.duration_s == null ? null : num(Math.round(Number(a.duration_s) / 60), 0, 2000),
          distance_km: a.distance_m == null ? null : num(Number(a.distance_m) / 1000, 0, 1000),
          fc_moy: num(a.avg_hr, 20, 250),
          fc_max: num(a.max_hr, 20, 250),
          denivele_m: num(a.elevation_gain_m, 0, 20000),
          source: label(a.source, 20),
        })),
      journees: input.dailies
        .filter((d) => inRange(d.day, from, to))
        .map((d) => ({
          date: d.day as string,
          sommeil_min: num(d.sleep_total_min, 0, 1440),
          sommeil_score: num(d.sleep_score, 0, 100),
          fc_repos: num(d.resting_hr, 20, 200),
          vfc_ms: num(d.hrv_ms, 0, 500),
          stress: num(d.stress_avg, 0, 100),
          pas: num(d.steps, 0, 200000),
          charge: num(d.training_load, 0, 10000),
          source: label(d.source, 20),
        })),
      ...montreExclusions(input.excludedSources),
    },
    // Les 7 allures de course de l'athlète (EF → VMA), pour lire et écrire ses cibles.
    ...(input.paceRefs ? { allures: athletePaces(input.paceRefs) } : {}),
    ...(input.healthDetails ? { details_sante: buildHealthDetails(wellness, input.healthDetails, from, to) } : {}),
    // Ce qui manque pour conclure : à dire au coach plutôt qu'à deviner.
    donnees_manquantes: gapsOut([
      ...sessionGaps(items.filter((i) => inRange(i.judged.facts.date, from, to))),
      ...wellnessGaps(wellnessOf(wellness, from, to, { today: input.today, coachingStart: input.coachingStart ?? null })),
    ], { health: !!input.healthDetails }),
  };
}

// ─────────────────────────────── Périodisation ──────────────────────────────

export interface PeriodisationInput {
  macros: Array<{ id: string; name: string; start_date: string; end_date: string; objective: string | null }>;
  mesos: Array<{
    id: string; macrocycle_id: string; name: string; start_date: string; end_date: string; objective: string | null;
    frequency: number | null; deload_week: number | null; volume_config: unknown; intensity_config: unknown;
  }>;
  cycles: Array<{ id: string; mesocycle_id: string | null; name: string; start_date: string; end_date: string; objective: string | null }>;
  micros: Array<{ id: string; cycle_id: string; week_number: number; start_date: string; end_date: string; is_deload: boolean }>;
  competitions: Array<{ id: string; date: string; name: string | null; type: string | null; priority: string | null; location: string | null }>;
  tests: Array<{ id: string; date: string; title: string | null; type: string | null; completed: boolean | null }>;
}

/**
 * Arbre de la périodisation de l'athlète, avec les ids qu'une planification
 * cite pour modifier ou supprimer. Textes du coach seulement (noms,
 * objectifs) : le commentaire de l'athlète sur une compétition n'y est pas.
 */
export function buildPeriodisation(input: PeriodisationInput) {
  const byStart = <T extends { start_date: string }>(a: T, b: T) => a.start_date.localeCompare(b.start_date);
  const cycle = (c: PeriodisationInput["cycles"][number]) => ({
    id: c.id,
    nom: label(c.name, 80),
    du: c.start_date,
    au: c.end_date,
    objectif: label(c.objective, 500),
    semaines: input.micros
      .filter((w) => w.cycle_id === c.id)
      .sort((a, b) => a.week_number - b.week_number)
      .map((w) => ({ numero: w.week_number, du: w.start_date, au: w.end_date, decharge: w.is_deload === true })),
  });
  return {
    macrocycles: [...input.macros].sort(byStart).map((m) => ({
      id: m.id,
      nom: label(m.name, 80),
      du: m.start_date,
      au: m.end_date,
      objectif: label(m.objective, 500),
      mesocycles: input.mesos.filter((x) => x.macrocycle_id === m.id).sort(byStart).map((x) => ({
        id: x.id,
        nom: label(x.name, 80),
        du: x.start_date,
        au: x.end_date,
        objectif: label(x.objective, 500),
        frequence: num(x.frequency, 1, 14),
        semaine_decharge: num(x.deload_week, 1, 53),
        volume: label(obj(x.volume_config).type, 20),
        zones: (Array.isArray(obj(x.intensity_config).zones) ? obj(x.intensity_config).zones as unknown[] : [])
          .map((z) => label(z, 4)).filter(Boolean),
        cycles: input.cycles.filter((c) => c.mesocycle_id === x.id).sort(byStart).map(cycle),
      })),
    })),
    // Cycles posés seuls (« créer un cycle depuis le bloc »).
    cycles_hors_mesocycle: input.cycles.filter((c) => !c.mesocycle_id).sort(byStart).map(cycle),
    competitions: [...input.competitions].sort((a, b) => a.date.localeCompare(b.date)).map((c) => ({
      id: c.id, date: c.date, nom: label(c.name, 80), type: label(c.type, 20), priorite: label(c.priority, 2), lieu: label(c.location, 80),
    })),
    tests: [...input.tests].sort((a, b) => a.date.localeCompare(b.date)).map((t) => ({
      id: t.id, date: t.date, titre: label(t.title, 80), type: label(t.type, 20), fait: t.completed === true,
    })),
  };
}

// ─────────────────────────────── Fiches ─────────────────────────────────────

export interface FichesInput {
  /** Fiches du coach visibles pour cet athlète : banque et fiches personnelles (hors ajouts de l'athlète). */
  docs: {
    id: string; title: string; description: string | null; category: string; kind: string;
    athlete_id: string | null; origin_id: string | null; variant_label: string | null; tags: string[] | null;
  }[];
  assignments: { doc_id: string; source: string; coach_note: string | null; seen_at: string | null }[];
  /** Séances qui portent des fiches (niveau séance). */
  links: { doc_id: string; session_id: string; session_name: string; type: "muscu" | "energie" }[];
}

const SOURCE_LABEL: Record<string, string> = { manuel: "à la main", programme: "par une séance de musculation", energie: "par une séance énergétique" };

/** Fiches que l'assistant peut donner à l'athlète, et ce que l'athlète a déjà. */
export function buildFiches(input: FichesInput) {
  const title = new Map(input.docs.map((d) => [d.id, label(d.title, 120)]));
  return {
    fiches: input.docs.map((d) => ({
      id: d.id,
      titre: label(d.title, 120),
      description: label(d.description, 500),
      categorie: label(d.category, 20),
      format: d.kind === "pdf" ? "pdf" : "image",
      rangement: d.athlete_id ? "perso" : "banque",
      variante_de: d.origin_id,
      variante: label(d.variant_label, 40),
      deposee_par_claude: Array.isArray(d.tags) && d.tags.includes("claude"),
    })),
    attribuees: input.assignments.map((a) => ({
      fiche_id: a.doc_id,
      titre: title.get(a.doc_id) ?? null,
      attribuee: SOURCE_LABEL[a.source] ?? a.source,
      note: label(a.coach_note, 500),
      vue: !!a.seen_at,
    })),
    rattachees: input.links.map((l) => ({
      fiche_id: l.doc_id,
      titre: title.get(l.doc_id) ?? null,
      ...(l.type === "muscu" ? { session_id: l.session_id } : { energy_session_id: l.session_id }),
      seance: label(l.session_name, 80),
    })),
  };
}

// ─────────────────────────────── Habitudes ──────────────────────────────────

export interface HabitsInput {
  today: string;
  tracker: boolean;
  habits: { id: string; name: string; emoji: string; color: string; created_by: string | null; sort_order: number | null }[];
  logs: { habit_id: string; date: string }[];
}

/**
 * Habitudes et assiduité. Le nom d'une habitude que l'athlète s'est donnée
 * est un texte libre de l'athlète : il ne sort pas, seule son assiduité.
 */
export function buildHabits(input: HabitsInput) {
  const since7 = addDays(input.today, -6);
  const since28 = addDays(input.today, -27);
  let n = 0;
  const sorted = [...input.habits].sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
  return {
    suivi_active: input.tracker,
    habitudes: sorted.map((h) => {
      const days = input.logs.filter((l) => l.habit_id === h.id && l.date <= input.today).map((l) => l.date).sort();
      const mine = h.created_by !== null;
      return {
        id: h.id,
        posee_par: mine ? "coach" : "athlete",
        ...(mine
          ? { nom: label(h.name, 40), icone: label(h.emoji, 20), couleur: label(h.color, 7) }
          : { nom: null, libelle: `habitude de l'athlète n°${++n}` }),
        jours_coches_7j: days.filter((d) => d >= since7).length,
        jours_coches_28j: days.filter((d) => d >= since28).length,
        derniere_coche: days.at(-1) ?? null,
      };
    }),
  };
}

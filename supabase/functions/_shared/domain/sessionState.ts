/**
 * L'état d'une séance et l'assiduité : UNE seule règle pour l'app athlète,
 * l'app coach, la weekly review, l'API coach et la synthèse IA (P45, règles
 * d'Hugo du 22/12/2026, docs/DECISIONS.md).
 *
 * Assiduité = faites ÷ dues (muscu + énergie / spécifique). Les tests et les
 * compétitions ont leur propre ligne.
 *
 * La montre ne change jamais un compte : une séance d'endurance vue par la
 * montre seule est « à confirmer » au lieu de « manquée », les deux sont dues
 * et non faites. L'API et l'IA n'ont donc rien à lire de la montre.
 *
 * Pur, sans dépendance : front (`@shared/domain/sessionState`) et Edge Functions.
 */
import { isIsoDay, toIsoDay, type IsoDay } from "./dates.ts";

export type SessionKind = "workout" | "energy" | "test" | "competition";

/**
 * todo « À faire » · done « Faite » · partial « Faite en partie » ·
 * to_confirm « À confirmer » · missed « Manquée » · cancelled « Annulée »
 * (par l'athlète) · removed « Retirée » (par le coach, ou ancienne place d'une
 * séance déplacée).
 */
export type SessionState = "todo" | "done" | "partial" | "to_confirm" | "missed" | "cancelled" | "removed";

export type CancelReason =
  | "temps" | "fatigue" | "douleur" | "blessure" | "maladie" | "materiel" | "motivation" | "imprevu" | "autre";
/** Une seule liste, dans Programme et dans « Ta semaine » (Hugo, 22/12/2026). */
export const CANCEL_REASONS: readonly CancelReason[] = [
  "temps", "fatigue", "douleur", "blessure", "maladie", "materiel", "motivation", "imprevu", "autre",
];
export const CANCEL_REASON_LABEL: Record<CancelReason, string> = {
  temps: "Temps", fatigue: "Fatigue", douleur: "Douleur", blessure: "Blessure", maladie: "Maladie",
  materiel: "Matériel", motivation: "Motivation", imprevu: "Imprévu", autre: "Autre",
};
/** Raisons choisies à l'annulation qui rendent la séance non due. */
export const EXCUSING_REASONS: ReadonlySet<CancelReason> = new Set<CancelReason>(["maladie", "douleur", "blessure"]);

/** Douleur du wellness (0-10) à partir de laquelle une annulation est excusée. */
export const PAIN_EXCUSE = 4;
/** Sous cette part des séries ou blocs prévus, la séance est « en partie ». */
export const PARTIAL_UNDER = 0.8;

export interface SessionFacts {
  kind: SessionKind;
  date: IsoDay;
  status: string | null;
  rpe: number | null;
  /** Séries (muscu) ou blocs (énergie) faits et prévus ; 0 / 0 si inconnus. */
  unitsDone: number;
  unitsTotal: number;
  /** L'athlète a saisi quelque chose dans la séance. */
  started: boolean;
  /** Une sortie de montre ou de fichier est rattachée (jamais prise en muscu). */
  watch: boolean;
  /** Validée sans « Terminer » : RPE noté, clôture de nuit, ou « Faite » dans « Ta semaine ». */
  validation: "rpe" | "auto" | "review" | null;
  cancelKind: "athlete" | "coach" | null;
  cancelReason: CancelReason | null;
  /** Ancienne place d'une séance déplacée : la séance vit à cette date. */
  movedTo: IsoDay | null;
  originalDate: IsoDay | null;
  /** Ajoutée par l'athlète, hors programme. */
  addedByAthlete: boolean;
}

export interface StateContext {
  today: IsoDay;
  /** Jour couvert par une maladie, une douleur, une blessure ou une indisponibilité. */
  excused?: (day: IsoDay) => boolean;
  /** « Début du coaching » : rien n'est compté avant. */
  coachingStart?: IsoDay | null;
}

export interface SessionVerdict {
  state: SessionState;
  due: boolean;
  done: boolean;
  /** Étiquette « Déplacée ». */
  moved: boolean;
  excused: boolean;
  /** « En plus » : hors calcul. */
  extra: boolean;
  beforeStart: boolean;
  /** Entre dans l'assiduité (muscu et énergie prévues, depuis le début du coaching). */
  counted: boolean;
}

export function isCancelled(status: string | null | undefined): boolean {
  return status === "skipped" || status === "cancelled";
}

export function sessionVerdict(f: SessionFacts, ctx: StateContext): SessionVerdict {
  const beforeStart = !!ctx.coachingStart && f.date < ctx.coachingStart;
  const moved = !!f.movedTo || (!!f.originalDate && f.originalDate !== f.date);
  const training = f.kind === "workout" || f.kind === "energy";
  const out = (state: SessionState, due: boolean, done: boolean, excused = false): SessionVerdict => ({
    state, due, done, moved, excused,
    extra: f.addedByAthlete,
    beforeStart,
    counted: training && !f.addedByAthlete && !beforeStart && state !== "removed",
  });
  const past = f.date < ctx.today;
  const ratio = f.unitsTotal > 0 ? f.unitsDone / f.unitsTotal : null;

  if (isCancelled(f.status)) {
    if (f.movedTo || f.cancelKind !== "athlete") return out("removed", false, false);
    const excused = (!!f.cancelReason && EXCUSING_REASONS.has(f.cancelReason)) || !!ctx.excused?.(f.date);
    return out("cancelled", past && !excused, false, excused);
  }

  // Une ancienne clôture automatique d'une séance à peine commencée n'est pas
  // une validation de l'athlète.
  const weakAuto = f.validation === "auto" && f.rpe == null && ratio != null && ratio < PARTIAL_UNDER;
  const validated = f.status === "completed" && !weakAuto;
  if (validated || f.rpe != null) {
    // Rien de coché : la part faite n'est pas mesurable, la séance est faite.
    const partial = f.unitsDone > 0 && ratio != null && ratio < PARTIAL_UNDER;
    return out(partial ? "partial" : "done", true, true);
  }

  if (!past) return out("todo", false, false);
  if (f.kind === "workout" && ratio != null && ratio >= PARTIAL_UNDER) return out("done", true, true);
  const sign = f.started || f.unitsDone > 0 || (f.watch && f.kind !== "workout") || weakAuto;
  return out(sign && training ? "to_confirm" : "missed", true, false);
}

// ── Lecture des lignes en base ───────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const day = (v: unknown): IsoDay | null => (typeof v === "string" ? toIsoDay(v.slice(0, 10)) : null);
const numOrNull = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Une série est faite quand l'athlète l'a cochée sans la marquer « sautée ». */
export function isDoneSet(s: unknown): boolean {
  return isObj(s) && s.done === true && s.skipped !== true;
}

/** Séries faites par exercice, d'après `sessionSets` (exercices ajoutés compris, zéros omis). */
export function doneSetsByExercise(sessionSets: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [exId, rows] of Object.entries(isObj(sessionSets) ? sessionSets : {})) {
    const n = Array.isArray(rows) ? rows.filter(isDoneSet).length : 0;
    if (n > 0) out[exId] = n;
  }
  return out;
}

/**
 * Séries prévues, faites et saisie présente d'après `athlete_modifications`
 * (les exercices ajoutés en cours de séance ne sont pas « prévus »). Même
 * calcul que les colonnes générées `sets_total`, `sets_done`, `has_entries`.
 */
export function setUnits(mods: unknown): { done: number; total: number; started: boolean } {
  let done = 0, total = 0, started = false;
  const sets = isObj(mods) && isObj(mods.sessionSets) ? mods.sessionSets : {};
  for (const [exId, rows] of Object.entries(sets)) {
    if (!Array.isArray(rows)) continue;
    for (const s of rows) {
      if (!isObj(s)) continue;
      if (s.kg != null || s.reps != null) started = true;
      if (exId.startsWith("ajout-")) continue;
      total++;
      if (isDoneSet(s)) done++;
    }
  }
  return { done, total, started };
}

/** Identifiants des blocs d'effort d'une séance énergie, répétitions comprises. */
export function workBlockIds(steps: unknown, parentRepeat = 1): string[] {
  if (!Array.isArray(steps)) return [];
  const out: string[] = [];
  for (const s of steps) {
    if (!isObj(s)) continue;
    if (s.type === "interval" && s.role === "work") {
      for (let r = 0; r < parentRepeat; r++) out.push(parentRepeat > 1 ? `${s.id}__r${r}` : String(s.id));
    } else if (s.type === "group") {
      out.push(...workBlockIds(s.children, (numOrNull(s.repeat) ?? 1) * parentRepeat));
    }
  }
  return out;
}

export function blockUnits(blockLogs: unknown, intervals: unknown): { done: number; total: number } {
  const logs = isObj(blockLogs) ? blockLogs : {};
  const keys = Object.keys(logs);
  const done = keys.filter((k) => isObj(logs[k]) && (logs[k] as Obj).done === true).length;
  const ids = new Set(workBlockIds(intervals));
  // Les blocs des séances spécifiques ont leurs propres identifiants : on ne
  // compare aux intervalles que si la saisie les reprend.
  const total = keys.length > 0 && keys.every((k) => ids.has(k)) ? ids.size : keys.length;
  return { done, total };
}

/** Colonnes communes aux deux tables de séances. */
export interface SessionRow {
  scheduled_date: string;
  status: string | null;
  rpe_score?: number | string | null;
  validation_source?: string | null;
  cancel_kind?: string | null;
  cancel_reason?: string | null;
  moved_to?: string | null;
  original_scheduled_date?: string | null;
}

export interface WorkoutRow extends SessionRow {
  sets_done?: number | null;
  sets_total?: number | null;
  has_entries?: boolean | null;
  athlete_modifications?: unknown;
  added_by_athlete?: boolean | null;
}

export interface EnergyRow extends SessionRow {
  block_logs?: unknown;
  energy_sessions?: unknown;
}

type CommonFacts = Pick<SessionFacts, "date" | "status" | "rpe" | "validation" | "cancelKind" | "cancelReason" | "movedTo" | "originalDate">;

function common(r: SessionRow): CommonFacts {
  return {
    date: day(r.scheduled_date) ?? r.scheduled_date,
    status: r.status,
    rpe: numOrNull(r.rpe_score),
    validation: r.validation_source === "rpe" || r.validation_source === "auto" || r.validation_source === "review"
      ? r.validation_source : null,
    cancelKind: r.cancel_kind === "athlete" || r.cancel_kind === "coach" ? r.cancel_kind : null,
    cancelReason: CANCEL_REASONS.includes(r.cancel_reason as CancelReason) ? (r.cancel_reason as CancelReason) : null,
    movedTo: day(r.moved_to),
    originalDate: day(r.original_scheduled_date),
  };
}

export function workoutFacts(r: WorkoutRow): SessionFacts {
  const u = r.sets_total != null
    ? { done: r.sets_done ?? 0, total: r.sets_total, started: r.has_entries === true }
    : setUnits(r.athlete_modifications);
  return {
    kind: "workout",
    ...common(r),
    unitsDone: u.done,
    unitsTotal: u.total,
    started: u.started,
    watch: false,
    addedByAthlete: r.added_by_athlete === true,
  };
}

export function energyFacts(r: EnergyRow, watch = false): SessionFacts {
  const intervals = isObj(r.energy_sessions) ? r.energy_sessions.intervals : null;
  const u = blockUnits(r.block_logs, intervals);
  return {
    kind: "energy",
    ...common(r),
    unitsDone: u.done,
    unitsTotal: u.total,
    started: u.done > 0,
    watch,
    addedByAthlete: false,
  };
}

/** Test ou compétition : faite ou non, sans séries ni annulation. */
export function eventFacts(kind: "test" | "competition", date: string, done: boolean, watch = false): SessionFacts {
  return {
    kind,
    date: day(date) ?? date,
    status: done ? "completed" : "planned",
    rpe: null,
    unitsDone: 0,
    unitsTotal: 0,
    started: false,
    watch,
    validation: null,
    cancelKind: null,
    cancelReason: null,
    movedTo: null,
    originalDate: null,
    addedByAthlete: false,
  };
}

// ── Excuses ──────────────────────────────────────────────────────────────────

export interface ExcuseSources {
  wellness?: ReadonlyArray<{ day: string; sick?: boolean | null; pain?: number | null }>;
  injuries?: ReadonlyArray<{ kind?: string | null; status?: string | null; date?: string | null; return_date?: string | null }>;
  events?: ReadonlyArray<{ date_start: string; date_end: string; unavailable?: boolean | null }>;
}

/** Jour couvert par « malade », une douleur d'au moins 4/10, une blessure ou une indisponibilité. */
export function excuseFinder(src: ExcuseSources): (d: IsoDay) => boolean {
  const ill = new Set(
    (src.wellness ?? []).filter((w) => w.sick === true || (w.pain ?? 0) >= PAIN_EXCUSE).map((w) => w.day),
  );
  const injuries = (src.injuries ?? []).filter((i) => (i.kind ?? "blessure") === "blessure" && isIsoDay(i.date));
  const events = (src.events ?? []).filter((e) => e.unavailable !== false);
  return (d) =>
    ill.has(d)
    || events.some((e) => e.date_start <= d && d <= e.date_end)
    || injuries.some((i) => {
      const start = i.date as string;
      if (d < start) return false;
      if (i.return_date) return d <= i.return_date;
      return i.status === "gueri" ? d === start : true;
    });
}

// ── Assiduité ────────────────────────────────────────────────────────────────

export interface Judged {
  facts: SessionFacts;
  verdict: SessionVerdict;
}

export function judge(facts: readonly SessionFacts[], ctx: StateContext): Judged[] {
  return facts.map((f) => ({ facts: f, verdict: sessionVerdict(f, ctx) }));
}

export interface Attendance {
  done: number;
  due: number;
  /** `null` sans séance due : s'affiche « — », jamais 0. */
  pct: number | null;
  /** Parmi les faites. */
  partial: number;
  /** Parmi les dues non faites. */
  toConfirm: number;
  missed: number;
  cancelled: number;
  /** Séances en plus faites par l'athlète, hors calcul. */
  extra: number;
  /** Prévues dans la période puis repoussées après elle. */
  postponed: number;
  tests: { done: number; due: number };
  competitions: { done: number; due: number };
}

export function attendanceOf(items: readonly Judged[], from: IsoDay, to: IsoDay): Attendance {
  const a: Attendance = {
    done: 0, due: 0, pct: null, partial: 0, toConfirm: 0, missed: 0, cancelled: 0, extra: 0, postponed: 0,
    tests: { done: 0, due: 0 }, competitions: { done: 0, due: 0 },
  };
  for (const { facts: f, verdict: v } of items) {
    if (f.date > to && v.counted && f.originalDate && f.originalDate >= from && f.originalDate <= to) a.postponed++;
    if (f.date < from || f.date > to) continue;
    if (f.kind === "test" || f.kind === "competition") {
      if (v.beforeStart || !v.due) continue;
      const line = f.kind === "test" ? a.tests : a.competitions;
      line.due++;
      if (v.done) line.done++;
      continue;
    }
    if (v.extra && v.done && !v.beforeStart) a.extra++;
    if (!v.counted || !v.due) continue;
    a.due++;
    if (v.done) a.done++;
    if (v.state === "partial") a.partial++;
    else if (v.state === "to_confirm") a.toConfirm++;
    else if (v.state === "missed") a.missed++;
    else if (v.state === "cancelled") a.cancelled++;
  }
  a.pct = a.due > 0 ? Math.round((a.done / a.due) * 100) : null;
  return a;
}

/** « 18 sur 21 », ou « — » sans séance due. */
export function attendanceText(a: Pick<Attendance, "done" | "due">): string {
  return a.due > 0 ? `${a.done} sur ${a.due}` : "—";
}

/**
 * Statut envoyé à l'API et à l'IA : « à confirmer » et « manquée » sont la même
 * réponse (« sans_reponse »), sinon la montre serait révélée.
 */
export const PUBLIC_STATE: Record<SessionState, string> = {
  todo: "a_faire",
  done: "faite",
  partial: "faite_en_partie",
  to_confirm: "sans_reponse",
  missed: "sans_reponse",
  cancelled: "annulee",
  removed: "retiree",
};

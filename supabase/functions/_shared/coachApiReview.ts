/**
 * Bilan de la semaine proposé par l'assistant IA d'un coach, dans une
 * planification (`kind: "plan"`) : écrire le retour du coach (case « Retour
 * coach » de Suivi › Retours) et valider le bilan de la semaine.
 *
 * Mêmes effets que l'app :
 *  - le retour remplace le commentaire de la semaine et remet à zéro la
 *    réaction de l'athlète, qui doit le revoir (`upsertWeeklyRetour`,
 *    `src/api/coachRetours.ts`) ;
 *  - valider ne touche que `validated_at` / `validated_by`, et crée la ligne
 *    au commentaire vide s'il n'y en a pas (RPC `set_week_validation`).
 *
 * La RPC lit `auth.uid()`, absent avec la clé de service de l'API : l'écriture
 * se fait ici, avec les mêmes règles (semaine qui commence un lundi, coach
 * référent ou co-coach : vérifié avant toute application).
 *
 * Annulation : chaque champ revient à sa valeur d'avant s'il a toujours la
 * valeur posée (un changement fait depuis dans l'app reste). Une ligne créée
 * par la proposition et revenue vide est supprimée.
 */
import { check, type Db, type Row, type UndoStep } from "./coachApiDb.ts";
import { cleanText, fail, type Obj, onlyKeys } from "./coachApiCheck.ts";

export const REVIEW_LIMITS = { texte: 4000 } as const;

export type ReviewOp =
  | { op: "set_week_review"; week_start: string; texte: string }
  | { op: "validate_week_review"; week_start: string; validated: boolean };

export const REVIEW_OPS = ["set_week_review", "validate_week_review"] as const;

export function isReviewOpName(v: unknown): boolean {
  return typeof v === "string" && (REVIEW_OPS as readonly string[]).includes(v);
}

export interface ReviewCtx {
  today: string;
  /** `op|semaine` déjà vus dans la proposition. */
  seen: Set<string>;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lundi de la semaine d'un jour. */
export function mondayOf(iso: string): string {
  const dow = (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
  return addDays(iso, -dow);
}

function weekStart(v: unknown, path: string, today: string): string {
  if (typeof v !== "string" || !ISO.test(v) || Number.isNaN(Date.parse(v + "T00:00:00Z"))) {
    fail(path, "date AAAA-MM-JJ attendue (lundi de la semaine)");
  }
  if (mondayOf(v) !== v) fail(path, `un lundi attendu (la semaine du ${mondayOf(v)})`);
  if (v > mondayOf(today)) fail(path, "semaine pas encore commencée : le bilan porte sur une semaine en cours ou passée");
  if (v < addDays(today, -365)) fail(path, "semaine de moins d'un an attendue");
  return v;
}

export function parseReviewOp(raw: Obj, path: string, ctx: ReviewCtx): ReviewOp {
  if (raw.op === "set_week_review") {
    onlyKeys(raw, ["op", "semaine_du", "texte"], path);
    const week = weekStart(raw.semaine_du, `${path}.semaine_du`, ctx.today);
    const texte = cleanText(raw.texte, REVIEW_LIMITS.texte, `${path}.texte`);
    if (!texte) fail(`${path}.texte`, "ne peut pas être vide (le retour s'efface dans Agon)");
    const key = `retour|${week}`;
    if (ctx.seen.has(key)) fail(path, "un seul retour par semaine dans une proposition");
    ctx.seen.add(key);
    return { op: "set_week_review", week_start: week, texte };
  }
  if (raw.op !== "validate_week_review") fail(`${path}.op`, `${REVIEW_OPS.join(", ")} attendu`);
  onlyKeys(raw, ["op", "semaine_du", "valide"], path);
  const week = weekStart(raw.semaine_du, `${path}.semaine_du`, ctx.today);
  if (raw.valide !== undefined && typeof raw.valide !== "boolean") fail(`${path}.valide`, "true ou false attendu");
  const key = `valide|${week}`;
  if (ctx.seen.has(key)) fail(path, "une seule validation par semaine dans une proposition");
  ctx.seen.add(key);
  return { op: "validate_week_review", week_start: week, validated: raw.valide !== false };
}

// ─────────────────────────────── Application ────────────────────────────────

/** Champs d'une ligne `weekly_retours` suivis par l'annulation. */
export interface WeekRetourFields {
  comment: string;
  athlete_reaction: string | null;
  reacted_at: string | null;
  validated_at: string | null;
  validated_by: string | null;
}

const FIELDS = "id, comment, athlete_reaction, reacted_at, validated_at, validated_by";

function fieldsOf(r: Row): WeekRetourFields {
  return {
    comment: typeof r.comment === "string" ? r.comment : "",
    athlete_reaction: (r.athlete_reaction as string | null) ?? null,
    reacted_at: (r.reacted_at as string | null) ?? null,
    validated_at: (r.validated_at as string | null) ?? null,
    validated_by: (r.validated_by as string | null) ?? null,
  };
}

async function current(db: Db, athleteId: string, week: string): Promise<Row | null> {
  return check<Row | null>(
    await db.from("weekly_retours").select(FIELDS).eq("athlete_id", athleteId).eq("week_start", week).maybeSingle(),
    "weekly_retours",
  );
}

export async function applyReviewOp(db: Db, athleteId: string, coachId: string, op: ReviewOp, journal: UndoStep[]): Promise<void> {
  const prev = await current(db, athleteId, op.week_start);
  const before = prev ? fieldsOf(prev) : null;
  const now = new Date().toISOString();

  if (op.op === "set_week_review") {
    const row = check<Row>(
      await db.from("weekly_retours").upsert({
        athlete_id: athleteId,
        coach_id: coachId,
        week_start: op.week_start,
        comment: op.texte,
        updated_at: now,
        athlete_reaction: null,
        reacted_at: null,
      }, { onConflict: "athlete_id,week_start" }).select(FIELDS).single(),
      "weekly_retours",
    );
    journal.push({ t: "week_retour", week_start: op.week_start, before, after: { comment: fieldsOf(row).comment } });
    return;
  }

  if (!op.validated) {
    // Rien à annuler sur une semaine sans ligne, ni sur une semaine pas validée.
    if (!prev || before?.validated_at === null) return;
    check(
      await db.from("weekly_retours").update({ validated_at: null, validated_by: null }).eq("id", prev.id).eq("athlete_id", athleteId),
      "weekly_retours",
    );
    journal.push({ t: "week_retour", week_start: op.week_start, before, after: { validated_at: null } });
    return;
  }

  let row: Row;
  if (prev) {
    row = check<Row>(
      await db.from("weekly_retours").update({ validated_at: now, validated_by: coachId })
        .eq("id", prev.id).eq("athlete_id", athleteId).select(FIELDS).single(),
      "weekly_retours",
    );
  } else {
    row = check<Row>(
      await db.from("weekly_retours").insert({
        athlete_id: athleteId, coach_id: coachId, week_start: op.week_start, validated_at: now, validated_by: coachId,
      }).select(FIELDS).single(),
      "weekly_retours",
    );
  }
  journal.push({ t: "week_retour", week_start: op.week_start, before, after: { validated_at: fieldsOf(row).validated_at } });
}

// ─────────────────────────────── Annulation ─────────────────────────────────

export function parseWeekRetourStep(o: Row): Extract<UndoStep, { t: "week_retour" }> | null {
  if (typeof o.week_start !== "string" || !ISO.test(o.week_start)) return null;
  const b = o.before;
  const before = b && typeof b === "object" ? fieldsOf(b as Row) : null;
  const a = (o.after && typeof o.after === "object" ? o.after : {}) as Row;
  const after: { comment?: string; validated_at?: string | null } = {};
  if (typeof a.comment === "string") after.comment = a.comment;
  if (a.validated_at === null || typeof a.validated_at === "string") after.validated_at = a.validated_at as string | null;
  if (after.comment === undefined && after.validated_at === undefined) return null;
  return { t: "week_retour", week_start: o.week_start, before, after };
}

export async function undoWeekRetour(db: Db, athleteId: string, s: Extract<UndoStep, { t: "week_retour" }>): Promise<number> {
  const cur = await current(db, athleteId, s.week_start);
  if (!cur) return 0;
  const now = fieldsOf(cur);
  const patch: Partial<WeekRetourFields> = {};
  let kept = 0;
  if (s.after.comment !== undefined) {
    if (now.comment === s.after.comment) {
      patch.comment = s.before?.comment ?? "";
      patch.athlete_reaction = s.before?.athlete_reaction ?? null;
      patch.reacted_at = s.before?.reacted_at ?? null;
    } else kept++;
  }
  if (s.after.validated_at !== undefined) {
    if (now.validated_at === s.after.validated_at) {
      patch.validated_at = s.before?.validated_at ?? null;
      patch.validated_by = s.before?.validated_by ?? null;
    } else kept++;
  }
  if (Object.keys(patch).length === 0) return kept;
  const next = { ...now, ...patch };
  // Ligne née de la proposition, revenue vide : elle part.
  if (!s.before && next.comment === "" && next.validated_at === null && next.athlete_reaction === null) {
    check(await db.from("weekly_retours").delete().eq("id", cur.id).eq("athlete_id", athleteId), "weekly_retours");
    return kept;
  }
  check(
    await db.from("weekly_retours").update({ ...patch, ...(patch.comment !== undefined ? { updated_at: new Date().toISOString() } : {}) })
      .eq("id", cur.id).eq("athlete_id", athleteId),
    "weekly_retours",
  );
  return kept;
}

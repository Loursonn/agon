/**
 * Saisies complètes (P45 étape 2) : critère de validation, valeurs prévues non
 * confirmées, prévu figé au moment de la séance. Une seule lecture pour l'app
 * athlète, l'app coach et l'API coach.
 *
 * Pur, sans dépendance : front (`@shared/domain/sessionEntry`) et Edge Functions.
 */
import { isWeekRecord, pickWeekValue } from "./programParams.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

// ── Critère « Séance validée si… » ───────────────────────────────────────────

/** Le champ du coach : une phrase, ou une phrase par occurrence (vaut pour les suivantes). */
export type CriterionField = string | Record<string, string> | null | undefined;

const PHRASE = /s[ée]ance\s+valid[ée]e\s+si\s*:?\s*([^\n\r]+)/i;

/** La phrase « Séance validée si : … » écrite dans une consigne. */
export function criterionFromText(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const plain = text.replace(/<br\s*\/?>|<\/(p|div|li)>/gi, "\n").replace(/<[^>]+>/g, "");
  const m = PHRASE.exec(plain);
  const out = m?.[1].replace(/[*_]+$/g, "").trim();
  return out ? out : null;
}

/** Première phrase trouvée dans les textes d'une séance, dans l'ordre d'écriture. */
function searchCriterion(v: unknown, occurrence: number): string | null {
  if (typeof v === "string") return criterionFromText(v);
  if (Array.isArray(v)) {
    for (const x of v) {
      const hit = searchCriterion(x, occurrence);
      if (hit) return hit;
    }
    return null;
  }
  if (!isObj(v)) return null;
  if (isWeekRecord<unknown>(v)) return searchCriterion(pickWeekValue(v, occurrence), occurrence);
  for (const x of Object.values(v)) {
    const hit = searchCriterion(x, occurrence);
    if (hit) return hit;
  }
  return null;
}

/** Valeur du champ pour une occurrence ; "" = laissé vide exprès, donc pas de champ. */
export function criterionField(field: CriterionField, occurrence: number): string | null {
  const v = typeof field === "string" ? field : isObj(field) ? pickWeekValue(field as Record<string, string>, occurrence, false) : null;
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Écrit le champ pour une occurrence : il vaut jusqu'à la suivante qui a le
 * sien, les occurrences d'avant ne changent pas. `null` = une phrase pour toutes.
 */
export function withCriterionField(field: CriterionField, occurrence: number | null, value: string): CriterionField {
  const v = value.trim();
  if (occurrence == null) return v || undefined;
  const base: Record<string, string> = typeof field === "string" ? (field ? { "1": field } : {}) : { ...(field ?? {}) };
  const next = { ...base, [String(occurrence)]: v };
  return Object.values(next).some((x) => x) ? next : undefined;
}

/** Le champ du coach, sinon la phrase écrite dans la consigne (rien n'est réécrit). */
export function resolveCriterion(field: CriterionField, content: unknown, occurrence = 1): string | null {
  return criterionField(field, occurrence) ?? searchCriterion(content, occurrence);
}

export function workoutCriterion(
  s: { success_criterion?: CriterionField; blocs?: unknown } | null | undefined,
  occurrence: number,
): string | null {
  return s ? resolveCriterion(s.success_criterion, s.blocs, occurrence) : null;
}

export function energyCriterion(
  s: { success_criterion?: string | null; notes?: unknown; intervals?: unknown; classique_structure?: unknown } | null | undefined,
): string | null {
  return s ? resolveCriterion(s.success_criterion, [s.notes, s.intervals, s.classique_structure]) : null;
}

// ── Valeurs prévues, non confirmées ──────────────────────────────────────────

export type PlannedField = "duree" | "distance" | "sport";
export const PLANNED_FIELDS: readonly PlannedField[] = ["duree", "distance", "sport"];
export const UNCONFIRMED_LABEL = "prévu, non confirmé";

/** Champs reçus de la base ; `null` = séance d'avant la règle, on ne sait pas. */
export function parsePlannedFields(v: unknown): PlannedField[] | null {
  return Array.isArray(v) ? PLANNED_FIELDS.filter((f) => v.includes(f)) : null;
}

export function isUnconfirmed(fields: readonly PlannedField[] | null | undefined, f: PlannedField): boolean {
  return !!fields && fields.includes(f);
}

// ── Prévu figé ───────────────────────────────────────────────────────────────

/** `workout_logs.prescribed` : contenu brut de la séance et occurrence lue. */
export interface PrescribedWorkout {
  v: number;
  at?: string;
  name?: string | null;
  occurrence?: number | null;
  rank?: number | null;
  /** `null` : la séance n'était pas (ou plus) dans le programme. */
  blocs: unknown[] | null;
  success_criterion?: CriterionField;
}

/** `energy_session_assignments.prescribed` : champs d'`energy_sessions`. */
export interface PrescribedEnergy {
  v: number;
  at?: string;
  session: Obj;
}

export function parsePrescribedWorkout(v: unknown): PrescribedWorkout | null {
  return isObj(v) && "blocs" in v ? { ...(v as unknown as PrescribedWorkout), blocs: Array.isArray(v.blocs) ? v.blocs : null } : null;
}

export function parsePrescribedEnergy(v: unknown): PrescribedEnergy | null {
  return isObj(v) && isObj(v.session) ? (v as unknown as PrescribedEnergy) : null;
}

/** Une séance faite ou passée se relit avec ce qui était prévu ce jour-là. */
export function readsFrozen(status: string | null | undefined, date: string, today: string): boolean {
  return status === "completed" || date < today;
}

/** Champs d'une séance d'endurance gardés avec la séance faite. */
export const ENERGY_FROZEN_KEYS = [
  "name", "session_kind", "custom_kind", "structure_type", "modality", "format", "intervals",
  "classique_structure", "total_duration_s", "total_distance_m", "notes", "success_criterion",
] as const;

/** Égalité de deux contenus JSON, sans tenir compte de l'ordre des clés ni des vides. */
export function sameContent(a: unknown, b: unknown): boolean {
  const empty = (v: unknown) => v == null || v === "";
  if (empty(a) && empty(b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameContent(x, b[i]));
  if (isObj(a) && isObj(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => sameContent(a[k], b[k]));
  }
  if (typeof a === "number" || typeof b === "number") return a != null && b != null && Number(a) === Number(b);
  return a === b;
}

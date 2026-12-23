/**
 * Durée, distance et sport déclarés à la fin d'une séance d'endurance :
 * préremplis avec le prévu, marqués « prévu, non confirmé » tant que l'athlète
 * n'y a pas touché. La marque est enregistrée avec la séance (`planned_fields`).
 */
import { PLANNED_FIELDS, type PlannedField } from "@shared/domain/sessionEntry";
import { initialRunDistance, parseKm, runDistancePayload, type ActivityType, type RunDistanceValue } from "@/features/shared/components/runDistance";
import { energySportOf } from "./sports";
import { isWodBlock, type SessionBlock } from "@/types/specific";

export interface DeclaredValues {
  /** Minutes, saisie brute. */
  duration: string;
  runDist: RunDistanceValue;
  /** Valeurs encore égales au prévu, jamais touchées. */
  unconfirmed: PlannedField[];
}

export function plannedValues(s: {
  total_duration_s?: number | null;
  total_distance_m?: number | null;
  modality?: string | null;
  session_kind?: string | null;
}): DeclaredValues {
  const activity = energySportOf(s.modality) as ActivityType;
  // Spécifique : les mètres prévus mêlent course, ergos et charges poussées ;
  // ils ne sont pas proposés comme kilomètres courus.
  const km = activity === "course" && s.session_kind !== "specifique" ? initialRunDistance(s.total_distance_m).km : "";
  const duration = s.total_duration_s ? String(Math.round(s.total_duration_s / 60)) : "";
  return {
    duration,
    runDist: { activity, km },
    unconfirmed: PLANNED_FIELDS.filter((f) => (f === "duree" ? duration !== "" : f === "distance" ? km !== "" : true)),
  };
}

export function confirmField(v: DeclaredValues, f: PlannedField): DeclaredValues {
  return v.unconfirmed.includes(f) ? { ...v, unconfirmed: v.unconfirmed.filter((x) => x !== f) } : v;
}

/** Changer une valeur la confirme. */
export const withDuration = (v: DeclaredValues, duration: string): DeclaredValues => confirmField({ ...v, duration }, "duree");
export const withKm = (v: DeclaredValues, km: string): DeclaredValues => confirmField({ ...v, runDist: { ...v.runDist, km } }, "distance");
export const withSport = (v: DeclaredValues, activity: ActivityType): DeclaredValues =>
  confirmField({ ...v, runDist: { ...v.runDist, activity } }, "sport");
export const confirmAll = (v: DeclaredValues): DeclaredValues => ({ ...v, unconfirmed: [] });

/** Champs affichés : la distance n'est demandée qu'en course. */
export function visibleUnconfirmed(v: DeclaredValues): PlannedField[] {
  return v.unconfirmed.filter((f) => f !== "distance" || v.runDist.activity === "course");
}

/** Minutes entières (> 0), sinon `undefined` : rien n'est inventé. */
export function declaredMinutes(v: DeclaredValues): number | undefined {
  const n = parseInt(v.duration, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function declaredPayload(v: DeclaredValues) {
  const minutes = declaredMinutes(v);
  const run = runDistancePayload(v.runDist);
  return {
    actual_duration_min: minutes,
    ...run,
    planned_fields: visibleUnconfirmed(v).filter((f) =>
      f === "duree" ? minutes !== undefined : f === "distance" ? run.distance_km != null : true),
  };
}

/** Distance ± `delta` km, au dixième (« 12,4 »). */
export function stepKm(raw: string, delta: number): string {
  const next = Math.max(0, Math.round(((parseKm(raw) ?? 0) + delta) * 10) / 10);
  return next > 0 ? String(next).replace(".", ",") : "";
}

/**
 * Blocs envoyés à la validation. Rien de coché : on n'écrit pas « pas fait »
 * partout (la part faite n'est pas connue), seulement les notes.
 */
export function blocksToSend<T extends { done?: boolean; note?: string }>(blocks: Record<string, T>): Record<string, T> {
  if (Object.values(blocks).some((b) => b?.done)) return blocks;
  return Object.fromEntries(Object.entries(blocks).filter(([, b]) => b?.note?.trim()));
}

/**
 * Format classique (spécifique) : un bloc est fait si tous ses éléments sont
 * cochés, ou si son minuteur est allé au bout. Un bloc sans élément (une simple
 * consigne) ne peut pas être coché : il n'est pas envoyé, ni « fait » ni « pas fait ».
 */
export function classiqueBlockLogs(
  blocks: readonly SessionBlock[],
  checks: Record<string, boolean>,
  wodDone: ReadonlySet<string>,
): Record<string, { done: boolean }> {
  const out: Record<string, { done: boolean }> = {};
  for (const b of blocks) {
    if (isWodBlock(b)) out[b.id] = { done: wodDone.has(b.id) };
    else if (b.items.length > 0) out[b.id] = { done: b.items.every((it) => checks[it.id]) };
  }
  return blocksToSend(out);
}

/**
 * « Programmer un test VC » et « Semaine de tests endurance » : quels tests,
 * quels jours. Pur, dates « YYYY-MM-DD ».
 */
import { addDaysIso, mondayOf, nextMondayIso } from "@/lib/hyrox/tests/schedule";
import { durationsSpreadEnough } from "@shared/domain/csProfile";

export interface VcTestDef {
  id: string;
  name: string;
  category?: string | null;
  cs_effort_s?: number | null;
  cs_distance_m?: number | null;
}

export type VcEffortKind = "temps" | "distance";
export type VcPlanMode = "vc" | "semaine";

/** Effort saisi librement (« 6 », « 7:30 », « 1 200 ») ou test de la banque (semaine endurance). */
export type VcPlanRow =
  | { type: VcEffortKind; text: string; date: string }
  | { type: "banque"; testId: string; date: string };

export interface VcEffort { kind: VcEffortKind; /** Secondes ou mètres. */ value: number }

/** Nombre d'efforts d'un test VC (décision d'Hugo, 2026-12-22). */
export const VC_EFFORTS_MIN = 3;
export const VC_EFFORTS_MAX = 6;
/** Mêmes bornes que la banque de tests (et que la base pour la distance). */
export const VC_TIME_RANGE_S = [60, 3600] as const;
export const VC_DISTANCE_RANGE_M = [400, 10000] as const;

/** Test commun « Sprint 100 m » : donne la Vmax du profil locomoteur. */
export const SPRINT_100M_ID = "00000000-0000-0000-0000-0000000000eb";

const DEFAULT_TIMES_MIN = ["3", "6", "12"];
const DEFAULT_DISTANCES_M = ["1000", "2000", "3000"];

/** Effort de vitesse critique au temps, à la distance, ou `null`. */
export function vcKindOf(d: VcTestDef): VcEffortKind | null {
  return d.cs_effort_s ? "temps" : d.cs_distance_m ? "distance" : null;
}

const size = (d: VcTestDef) => d.cs_effort_s ?? d.cs_distance_m ?? 0;

/** Valeur saisie → secondes (« 6 », « 7,5 », « 7:30 » min) ou mètres (« 1 200 ») ; `null` si vide ou hors bornes. */
export function parseEffort(kind: VcEffortKind, text: string): number | null {
  const t = text.replace(/\s/g, "").replace(",", ".");
  let v: number;
  if (kind === "distance") {
    if (!/^\d+$/.test(t)) return null;
    v = Number(t);
  } else {
    const clock = /^(\d{1,2}):([0-5]\d)$/.exec(t);
    if (!clock && !/^\d+(\.\d+)?$/.test(t)) return null;
    v = clock ? Number(clock[1]) * 60 + Number(clock[2]) : Math.round(Number(t) * 60);
  }
  const [lo, hi] = kind === "temps" ? VC_TIME_RANGE_S : VC_DISTANCE_RANGE_M;
  return v >= lo && v <= hi ? v : null;
}

/** « 1 200 m », « 6 min », « 7 min 30 » : écrit comme dans la banque commune. */
export function effortLabel({ kind, value }: VcEffort): string {
  if (kind === "distance") return `${String(value).replace(/\B(?=(\d{3})+$)/g, " ")} m`;
  const s = value % 60;
  return `${Math.floor(value / 60)} min${s ? ` ${String(s).padStart(2, "0")}` : ""}`;
}

/** Test de la banque qui correspond exactement à cet effort, sinon `null`. */
export function bankTestFor<T extends VcTestDef>(defs: readonly T[], effort: VcEffort): T | null {
  const same = defs.filter((d) => vcKindOf(d) === effort.kind && size(d) === effort.value);
  // « Course 6 min » plutôt que « Demi-Cooper », de même durée.
  return same.find((d) => /^course/i.test(d.name)) ?? same[0] ?? null;
}

/** Nom du test posé dans le calendrier : celui de la banque, sinon « Course 1 200 m ». */
export function effortTestName(defs: readonly VcTestDef[], effort: VcEffort): string {
  return bankTestFor(defs, effort)?.name ?? `Course ${effortLabel(effort)}`;
}

/** Effort d'une ligne du plan ; `null` pour un test de la banque ou une valeur invalide. */
export function rowEffort(row: VcPlanRow): VcEffort | null {
  if (row.type === "banque") return null;
  const value = parseEffort(row.type, row.text);
  return value == null ? null : { kind: row.type, value };
}

/** Tests de la banque ajoutables à la semaine : endurance et sprint, sauf les efforts qui se saisissent librement. */
export function otherWeekTests<T extends VcTestDef>(defs: readonly T[]): T[] {
  return defs.filter((d) => {
    if (d.id === SPRINT_100M_ID) return true;
    const kind = vcKindOf(d);
    return d.category === "endurance" && (!kind || bankTestFor(defs, { kind, value: size(d) }) !== d);
  });
}

/**
 * Efforts sûrement trop proches pour donner une VC (plus long < 1,3 × plus
 * court). Temps et distances mélangés : la durée d'une distance n'est connue
 * qu'après le test, donc pas d'avertissement.
 */
export function effortsTooClose(rows: readonly VcPlanRow[]): boolean {
  const efforts = rows.flatMap((r) => rowEffort(r) ?? []);
  if (efforts.length < 2 || efforts.some((e) => e.kind !== efforts[0].kind)) return false;
  return !durationsSpreadEnough(efforts.map((e) => e.value));
}

/**
 * Trois dates avec un jour de repos entre chaque : mardi, jeudi, samedi de la
 * semaine qui vient, ou à partir du jour choisi dans le calendrier.
 */
export function proposedVcDates(todayIso: string, startIso?: string | null): string[] {
  const first = startIso ?? addDaysIso(nextMondayIso(todayIso), 1);
  return [0, 2, 4].map((n) => addDaysIso(first, n));
}

/** Plan proposé à l'ouverture : 3 / 6 / 12 min ou 1 000 / 2 000 / 3 000 m. Semaine : sprint la veille des trois efforts. */
export function proposedPlan(defs: readonly VcTestDef[], mode: VcPlanMode, kind: VcEffortKind, todayIso: string, startIso?: string | null): VcPlanRow[] {
  const efforts = kind === "temps" ? DEFAULT_TIMES_MIN : DEFAULT_DISTANCES_M;
  if (mode === "vc") {
    const dates = proposedVcDates(todayIso, startIso);
    return efforts.map((text, i) => ({ type: kind, text, date: dates[i] }));
  }
  // Lundi de la semaine choisie ; s'il est déjà passé, on part du jour choisi.
  const chosen = startIso ? mondayOf(startIso) : nextMondayIso(todayIso);
  const monday = startIso && chosen < todayIso ? startIso : chosen;
  const rows: VcPlanRow[] = efforts.map((text, i) => ({ type: kind, text, date: addDaysIso(monday, 1 + i * 2) }));
  const sprint = defs.find((d) => d.id === SPRINT_100M_ID);
  return sprint ? [{ type: "banque", testId: sprint.id, date: monday }, ...rows] : rows;
}

/** Décale tout le plan pour que son premier test tombe ce jour-là. */
export function shiftPlan(rows: readonly VcPlanRow[], firstIso: string): VcPlanRow[] {
  if (!rows.length || !firstIso) return [...rows];
  const first = rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date);
  const days = Math.round((Date.parse(`${firstIso}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000);
  return rows.map((r) => ({ ...r, date: addDaysIso(r.date, days) }));
}

export type VcPlanIssue = "valeur" | "doublon" | "deja-prevu" | "passe";

/** Nom du test d'une ligne ; `null` si la valeur est invalide ou le test absent de la banque. */
export function rowTestName(row: VcPlanRow, defs: readonly VcTestDef[]): string | null {
  if (row.type === "banque") return defs.find((d) => d.id === row.testId)?.name ?? null;
  const effort = rowEffort(row);
  return effort && effortTestName(defs, effort);
}

/** Ce qui empêche de poser une ligne : valeur invalide, déjà au calendrier ce jour-là, en double dans le plan, date passée. */
export function planIssue(
  row: VcPlanRow, index: number, rows: readonly VcPlanRow[], defs: readonly VcTestDef[],
  existing: ReadonlyArray<{ title: string; date: string }>, todayIso: string,
): VcPlanIssue | null {
  const name = rowTestName(row, defs);
  if (!name) return "valeur";
  if (!row.date || row.date < todayIso) return "passe";
  const key = name.trim().toLowerCase();
  if (existing.some((e) => e.date.slice(0, 10) === row.date && e.title.trim().toLowerCase() === key)) return "deja-prevu";
  return rows.findIndex((r) => r.date === row.date && rowTestName(r, defs) === name) < index ? "doublon" : null;
}

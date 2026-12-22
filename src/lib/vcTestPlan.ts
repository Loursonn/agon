/**
 * « Programmer un test VC » et « Semaine de tests endurance » : quels tests,
 * quels jours. Pur, dates « YYYY-MM-DD ».
 */
import { addDaysIso, mondayOf, nextMondayIso } from "@/lib/hyrox/tests/schedule";

export interface VcTestDef {
  id: string;
  name: string;
  category?: string | null;
  cs_effort_s?: number | null;
  cs_distance_m?: number | null;
}

export type VcEffortKind = "temps" | "distance";
export type VcPlanMode = "vc" | "semaine";

export interface VcPlanRow { testId: string; date: string }

/** Test commun « Sprint 100 m » : donne la Vmax du profil locomoteur. */
export const SPRINT_100M_ID = "00000000-0000-0000-0000-0000000000eb";

const DEFAULT_TIMES_S = [180, 360, 720];
const DEFAULT_DISTANCES_M = [1000, 2000, 3000];

/** Effort de vitesse critique au temps, à la distance, ou `null`. */
export function vcKindOf(d: VcTestDef): VcEffortKind | null {
  return d.cs_effort_s ? "temps" : d.cs_distance_m ? "distance" : null;
}

const size = (d: VcTestDef) => d.cs_effort_s ?? d.cs_distance_m ?? 0;

/** Efforts de VC de la banque pour ce type, du plus court au plus long. */
export function vcTests<T extends VcTestDef>(defs: readonly T[], kind: VcEffortKind): T[] {
  return defs.filter((d) => vcKindOf(d) === kind).sort((a, b) => size(a) - size(b) || a.name.localeCompare(b.name));
}

/** Les 3 efforts proposés : 3 / 6 / 12 min, ou 1 000 / 2 000 / 3 000 m ; un manquant est sauté. */
export function defaultVcTests<T extends VcTestDef>(defs: readonly T[], kind: VcEffortKind): T[] {
  const list = vcTests(defs, kind);
  return (kind === "temps" ? DEFAULT_TIMES_S : DEFAULT_DISTANCES_M).flatMap((v) => {
    const same = list.filter((d) => size(d) === v);
    // « Course 6 min » plutôt que « Demi-Cooper », de même durée.
    const hit = same.find((d) => /^course/i.test(d.name)) ?? same[0];
    return hit ? [hit] : [];
  });
}

/**
 * Trois dates avec un jour de repos entre chaque : mardi, jeudi, samedi de la
 * semaine qui vient, ou à partir du jour choisi dans le calendrier.
 */
export function proposedVcDates(todayIso: string, startIso?: string | null): string[] {
  const first = startIso ?? addDaysIso(nextMondayIso(todayIso), 1);
  return [0, 2, 4].map((n) => addDaysIso(first, n));
}

/** Tests proposés à l'ouverture. Semaine : sprint la veille des trois efforts. */
export function proposedPlan(defs: readonly VcTestDef[], mode: VcPlanMode, kind: VcEffortKind, todayIso: string, startIso?: string | null): VcPlanRow[] {
  const efforts = defaultVcTests(defs, kind);
  if (mode === "vc") {
    const dates = proposedVcDates(todayIso, startIso);
    return efforts.map((d, i) => ({ testId: d.id, date: dates[i] }));
  }
  // Lundi de la semaine choisie ; s'il est déjà passé, on part du jour choisi.
  const chosen = startIso ? mondayOf(startIso) : nextMondayIso(todayIso);
  const monday = startIso && chosen < todayIso ? startIso : chosen;
  const rows = efforts.map((d, i) => ({ testId: d.id, date: addDaysIso(monday, 1 + i * 2) }));
  const sprint = defs.find((d) => d.id === SPRINT_100M_ID);
  return sprint ? [{ testId: sprint.id, date: monday }, ...rows] : rows;
}

/** Décale tout le plan pour que son premier test tombe ce jour-là. */
export function shiftPlan(rows: readonly VcPlanRow[], firstIso: string): VcPlanRow[] {
  if (!rows.length || !firstIso) return [...rows];
  const first = rows.reduce((m, r) => (r.date < m ? r.date : m), rows[0].date);
  const days = Math.round((Date.parse(`${firstIso}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86_400_000);
  return rows.map((r) => ({ ...r, date: addDaysIso(r.date, days) }));
}

export type VcPlanIssue = "doublon" | "deja-prevu" | "passe";

/** Ce qui empêche de poser une ligne : déjà au calendrier ce jour-là, en double dans le plan, date passée. */
export function planIssue(
  row: VcPlanRow, index: number, rows: readonly VcPlanRow[], defs: readonly VcTestDef[],
  existing: ReadonlyArray<{ title: string; date: string }>, todayIso: string,
): VcPlanIssue | null {
  if (!row.date || row.date < todayIso) return "passe";
  const name = defs.find((d) => d.id === row.testId)?.name.trim().toLowerCase();
  if (existing.some((e) => e.date.slice(0, 10) === row.date && e.title.trim().toLowerCase() === name)) return "deja-prevu";
  return rows.findIndex((r) => r.testId === row.testId && r.date === row.date) < index ? "doublon" : null;
}

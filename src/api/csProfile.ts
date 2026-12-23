import type { QueryClient } from "@tanstack/react-query";
import type { CsEffort } from "@shared/domain/csProfile";
import { check, db, unwrapRows } from "./client";
import { invalidateTests } from "./tests";

/**
 * Profil de vitesse critique rempli par les tests de course (migration
 * 20261214120000) : efforts lus par `cs_efforts` (athlète ou son coach),
 * choix du coach par `set_cs_effort_included`, qui recalcule et écrit les
 * références (VC, facteur d'endurance, vitesse au seuil 1). Calcul affiché :
 * `@shared/domain/csProfile`.
 */

export const csProfileKeys = {
  efforts: (athleteId: string) => ["csProfile", athleteId, "efforts"] as const,
  hr: (athleteId: string) => ["csProfile", athleteId, "hr"] as const,
  hrAvg: (athleteId: string) => ["csProfile", athleteId, "hrAvg"] as const,
};

export interface CsEffortRow extends CsEffort {
  /** Retenu par le calcul (choix du coach, sinon le plus récent de sa durée). */
  used: boolean;
}

/** Efforts de VC de l'athlète, du plus récent au plus ancien. */
export async function listCsEfforts(athleteId: string): Promise<CsEffortRow[]> {
  const rows = unwrapRows(await db().rpc("cs_efforts", { p_athlete: athleteId }), "efforts de vitesse critique");
  return rows
    .map((r) => ({
      resultId: r.result_id,
      day: String(r.performed_at).slice(0, 10),
      createdAt: r.created_at,
      durationS: Number(r.duration_s),
      distanceM: Number(r.distance_m),
      included: r.cs_included as boolean | null,
      used: !!r.used,
    }))
    .sort((a, b) => b.day.localeCompare(a.day) || a.durationS - b.durationS);
}

/** Le coach coche (true), décoche (false) ou rend à la règle par défaut (null) un effort. */
export async function setCsEffortIncluded(resultId: string, included: boolean | null): Promise<void> {
  // null = « règle par défaut » ; le type généré ne sait pas qu'un argument SQL peut être NULL.
  check(
    await db().rpc("set_cs_effort_included", { p_result_id: resultId, p_included: included as boolean }),
    "choix de l'effort",
  );
}

/**
 * FC max saisie sur chaque effort de VC (`cs_efforts_hr`, migration 20261221163000),
 * par résultat. Un effort sans FC n'apparaît pas.
 */
export async function listCsEffortsHr(athleteId: string): Promise<Record<string, number>> {
  const rows = unwrapRows(await db().rpc("cs_efforts_hr", { p_athlete: athleteId }), "FC des efforts de vitesse critique");
  const out: Record<string, number> = {};
  for (const r of rows) if (r.hr_max != null && r.hr_max > 0) out[r.result_id] = Number(r.hr_max);
  return out;
}

/** FC moyenne saisie sur chaque effort de VC (`cs_efforts_hr_avg`, migration 20261222100000), par résultat. */
export async function listCsEffortsHrAvg(athleteId: string): Promise<Record<string, number>> {
  const rows = unwrapRows(await db().rpc("cs_efforts_hr_avg", { p_athlete: athleteId }), "FC moyenne des efforts de vitesse critique");
  const out: Record<string, number> = {};
  for (const r of rows) if (r.hr_avg != null && r.hr_avg > 0) out[r.result_id] = Number(r.hr_avg);
  return out;
}

/** Le coach adopte la FC max des tests : nouvelle référence « FCmax » (source « Test VC »). */
export async function applyCsHrMax(athleteId: string, bpm: number): Promise<void> {
  if (!Number.isFinite(bpm) || bpm < 100 || bpm > 250) throw new Error("FC max invalide");
  check(await db().rpc("apply_cs_hr_max", { p_athlete: athleteId, p_value: Math.round(bpm) }), "FC max des tests");
}

/** Après un choix : efforts, références, VC retenue, allures. */
export function invalidateCsProfile(qc: QueryClient, athleteId: string): Promise<unknown> {
  return Promise.all([qc.invalidateQueries({ queryKey: ["csProfile", athleteId] }), invalidateTests(qc, athleteId)]);
}

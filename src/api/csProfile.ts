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

/** Après un choix : efforts, références, VC retenue, allures. */
export function invalidateCsProfile(qc: QueryClient, athleteId: string): Promise<unknown> {
  return Promise.all([qc.invalidateQueries({ queryKey: ["csProfile", athleteId] }), invalidateTests(qc, athleteId)]);
}

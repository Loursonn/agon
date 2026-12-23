/**
 * Valeurs issues d'une montre, à ne jamais transmettre à une IA.
 *
 * Les vues `ai_provider_*` protègent les données brutes. Restent les valeurs
 * RECOPIÉES ailleurs, qui n'y passent pas :
 *  - les heures de sommeil du wellness, préremplies par la nuit de la montre ;
 *  - la vitesse critique du profil, quand elle s'appuie sur un effort détecté
 *    dans une sortie de la montre (`src/api/effortDetection.ts`).
 *
 * Règle : dans le doute, la valeur ne sort pas. Un fichier importé à la main
 * n'est pas distingué d'une synchro : il vient le plus souvent d'une montre.
 */
import type { SafeTrendStats } from "./aiGuard.ts";
import { check, type Db, type Row } from "./coachApiDb.ts";
import type { WellnessHistory, WellnessSleep } from "./domain/wellness.ts";

/** Début de la note écrite par `countEffortAsTest` sur le résultat de test. */
export const DETECTED_EFFORT_NOTE = "Effort détecté automatiquement";
/** Note des références écrites par le calcul du profil VC (`cs_profile_write_ref`). */
export const CS_PROFILE_NOTE = "profil VC";

/**
 * L'athlète a-t-il, ou a-t-il eu, une montre reliée ? L'accord de synchro reste
 * au journal après une déconnexion, la connexion non : on regarde les deux.
 */
export async function everHadWatch(db: Db, athleteId: string): Promise<boolean> {
  const [consents, connections] = await Promise.all([
    db.from("user_consents").select("purpose")
      .eq("user_id", athleteId).eq("granted", true).in("purpose", ["garmin_sync", "coros_sync"]).limit(1),
    db.from("provider_connections").select("provider").eq("athlete_id", athleteId).limit(1),
  ]);
  return (check<Row[] | null>(consents, "user_consents") ?? []).length > 0
    || (check<Row[] | null>(connections, "provider_connections") ?? []).length > 0;
}

/**
 * Nuit déclarée par l'athlète ? Origine inconnue (saisies d'avant le
 * 22/12/2026) : seulement s'il n'a jamais relié de montre.
 */
export function sleepIsDeclared(sleep: Pick<WellnessSleep, "source">, hadWatch: boolean): boolean {
  return sleep.source === "manual" || (sleep.source !== "watch" && !hadWatch);
}

/** Même historique, sans les nuits qui ne sont pas déclarées. */
export function withoutWatchSleep(history: WellnessHistory, hadWatch: boolean): WellnessHistory {
  const out: WellnessHistory = {};
  for (const [day, e] of Object.entries(history)) {
    out[day] = sleepIsDeclared(e.sleep, hadWatch)
      ? e
      : { ...e, sleep: { ...e.sleep, bedtime: null, wake: null, hours: null } };
  }
  return out;
}

/**
 * Tendances envoyées à la synthèse IA : le client n'envoie que des moyennes,
 * impossibles à trier nuit par nuit. Avec une montre, le sommeil ne part pas.
 */
export function trendStatsWithoutWatch(stats: SafeTrendStats, hadWatch: boolean): SafeTrendStats {
  return hadWatch ? { ...stats, sommeil: null, sommeil_score_periode_prec: null } : stats;
}

export interface WatchEfforts {
  /** Résultats de test créés depuis un effort détecté. */
  resultIds: ReadonlySet<string>;
  /** L'un d'eux entre-t-il dans la VC actuelle du profil ? */
  usedInProfile: boolean;
}

export async function readWatchEfforts(db: Db, athleteId: string): Promise<WatchEfforts> {
  const [noted, decided] = await Promise.all([
    db.from("athlete_test_results").select("id")
      .eq("athlete_id", athleteId).ilike("notes", `${DETECTED_EFFORT_NOTE}%`).limit(500),
    db.from("cs_effort_decisions").select("result_id")
      .eq("athlete_id", athleteId).eq("decision", "counted").limit(500),
  ]);
  const resultIds = new Set<string>();
  for (const r of check<Row[] | null>(noted, "athlete_test_results") ?? []) resultIds.add(String(r.id));
  for (const r of check<Row[] | null>(decided, "cs_effort_decisions") ?? []) if (r.result_id) resultIds.add(String(r.result_id));
  if (resultIds.size === 0) return { resultIds, usedInProfile: false };
  const efforts = check<Row[] | null>(await db.rpc("_cs_efforts", { p_athlete: athleteId }), "_cs_efforts") ?? [];
  return { resultIds, usedInProfile: efforts.some((e) => e.used === true && resultIds.has(String(e.result_id))) };
}

/** Références du profil sans la VC (ni le seuil 1) calculée avec un effort de montre. */
export function refsWithoutWatch<T extends { notes?: string | null }>(rows: readonly T[], w: WatchEfforts): T[] {
  return w.usedInProfile ? rows.filter((r) => r.notes !== CS_PROFILE_NOTE) : [...rows];
}

/** Analyses de tests qui ne s'appuient sur aucun effort de montre. */
export function analysesWithoutWatch<T extends { source_result_ids?: unknown }>(rows: readonly T[], w: WatchEfforts): T[] {
  return rows.filter((r) => !(Array.isArray(r.source_result_ids) && r.source_result_ids.some((id) => w.resultIds.has(String(id)))));
}

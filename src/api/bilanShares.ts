import type { QueryClient } from "@tanstack/react-query";
import type { IsoDay } from "@shared/domain/dates";
import type { Json } from "@/integrations/supabase/types";
import { snapshotForAthlete, type BilanSnapshot } from "@/lib/bilanShare";
import type { BilanViews } from "./bilan";
import { check, db, unwrapRows } from "./client";

/**
 * Bilans partagés avec l'athlète, chiffres figés (`bilan_shares`, P45 étape 4).
 * Donnée de santé (wellness, douleur).
 *
 * Droits (RLS, migration 20261229111500) : l'athlète lit les siens, le référent
 * et le co-coach lisent, partagent et retirent. Rien pour le staff.
 * Après toute écriture : `invalidateBilanShares`.
 */
export interface BilanShare extends BilanSnapshot {
  id: string;
  from: IsoDay;
  to: IsoDay;
  message: string | null;
  sharedAt: string;
  seenAt: string | null;
}

export const bilanShareKeys = {
  all: (aid: string) => ["bilanShares", aid] as const,
};

export function invalidateBilanShares(qc: QueryClient, athleteId: string) {
  return qc.invalidateQueries({ queryKey: bilanShareKeys.all(athleteId) });
}

/** Les plus récents d'abord. */
export async function listBilanShares(athleteId: string): Promise<BilanShare[]> {
  const rows = unwrapRows(
    await db().from("bilan_shares").select("id, from_day, to_day, payload, message, shared_at, seen_at")
      .eq("athlete_id", athleteId).order("from_day", { ascending: false }),
    "Lecture des bilans partagés impossible",
  );
  return rows.map((r) => ({
    ...(r.payload as unknown as BilanSnapshot),
    id: r.id, from: r.from_day, to: r.to_day, message: r.message, sharedAt: r.shared_at, seenAt: r.seen_at,
  }));
}

/** Partage, ou remplace le bilan déjà partagé pour ces dates (à relire par l'athlète). */
export async function shareBilan(a: { athleteId: string; coachId: string; views: BilanViews; message: string }): Promise<void> {
  const { bilan, declared } = a.views;
  check(
    await db().from("bilan_shares").upsert({
      athlete_id: a.athleteId,
      from_day: bilan.period.from,
      to_day: bilan.period.to,
      payload: snapshotForAthlete(bilan) as unknown as Json,
      payload_declared: declared ? (snapshotForAthlete(declared) as unknown as Json) : null,
      message: a.message.trim() || null,
      shared_by: a.coachId,
      shared_at: new Date().toISOString(),
      seen_at: null,
    }, { onConflict: "athlete_id,from_day,to_day" }),
    "Bilan non partagé",
  );
}

export async function unshareBilan(id: string): Promise<void> {
  check(await db().from("bilan_shares").delete().eq("id", id), "Partage non retiré");
}

export async function markBilanSeen(id: string): Promise<void> {
  check(await db().rpc("mark_bilan_share_seen", { p_share: id }), "Lecture du bilan non enregistrée");
}

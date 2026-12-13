import type { QueryClient } from "@tanstack/react-query";
import type { Json } from "@/integrations/supabase/types";
import {
  parseChainItems,
  type ChainItem,
  type SessionChain,
} from "@shared/domain/sessionChains";
import type { IsoDay } from "@shared/domain/dates";
import { db, unwrap, unwrapRows, check } from "./client";

/**
 * Séances enchaînées (`session_chains`, migration 20261213180000).
 *
 * Lecture : RLS (athlète, référent, co-coach, staff « séances »). Écritures
 * UNIQUEMENT par RPC : création et suppression par le coach, détachement
 * (séance déplacée seule) et déplacement de l'enchaînement entier par le
 * coach ou l'athlète. Règles d'affichage et de comptage :
 * `@shared/domain/sessionChains`.
 *
 * Après toute écriture : `invalidateSessionChains`.
 */

export type { ChainItem, SessionChain };

export const sessionChainsKeys = {
  all: (athleteId: string) => ["sessionChains", athleteId] as const,
  range: (athleteId: string, from: IsoDay, to: IsoDay) => ["sessionChains", athleteId, from, to] as const,
};

export function invalidateSessionChains(qc: QueryClient, athleteId: string): Promise<void> {
  return qc.invalidateQueries({ queryKey: sessionChainsKeys.all(athleteId) });
}

type RawChain = { id: string; athlete_id: string; day: string; items: unknown };

function toChain(r: RawChain): SessionChain {
  return { id: r.id, athleteId: r.athlete_id, day: String(r.day).slice(0, 10), items: parseChainItems(r.items) };
}

/** Enchaînements d'un athlète sur une plage de jours (bornes incluses). */
export async function listSessionChains(athleteId: string, from: IsoDay, to: IsoDay): Promise<SessionChain[]> {
  const rows = unwrapRows<RawChain>(
    (await db().from("session_chains").select("id, athlete_id, day, items")
      .eq("athlete_id", athleteId).gte("day", from).lte("day", to)
      .order("day").order("created_at")) as never,
    "Lecture des séances enchaînées impossible",
  );
  return rows.map(toChain);
}

/** Crée (sans `chainId`) ou remplace un enchaînement de 2 ou 3 séances. Coach seulement. */
export async function setSessionChain(p: {
  athleteId: string;
  day: IsoDay;
  items: ChainItem[];
  chainId?: string | null;
}): Promise<SessionChain> {
  const row = unwrap<RawChain>(
    (await db().rpc("set_session_chain", {
      p_athlete_id: p.athleteId,
      p_day: p.day,
      p_items: p.items as unknown as Json,
      ...(p.chainId ? { p_chain_id: p.chainId } : {}),
    })) as never,
    "Enchaînement non enregistré",
  );
  return toChain(row!);
}

export async function deleteSessionChain(chainId: string): Promise<void> {
  check(await db().rpc("delete_session_chain", { p_chain_id: chainId }), "Suppression de l'enchaînement impossible");
}

/** Sort une séance de son enchaînement (déplacée seule). Coach ou athlète. */
export async function detachFromSessionChain(chainId: string, key: string): Promise<void> {
  check(await db().rpc("detach_from_session_chain", { p_chain_id: chainId, p_key: key }), "Séance non détachée");
}

/**
 * Déplace l'enchaînement entier. Les séances sont déplacées par leurs propres
 * écritures, avant : si l'une échoue, l'enchaînement reste sur l'ancien jour et
 * ne s'affiche plus (jamais de lien faux). Coach ou athlète.
 */
export async function moveSessionChain(chainId: string, day: IsoDay): Promise<void> {
  check(await db().rpc("move_session_chain", { p_chain_id: chainId, p_day: day }), "Enchaînement non déplacé");
}

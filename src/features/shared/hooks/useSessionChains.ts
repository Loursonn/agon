/**
 * Séances enchaînées : adaptateurs React Query de `src/api/sessionChains.ts`.
 *
 * Lecture par fenêtre de jours (planning coach, semaine athlète). Toute
 * écriture invalide les enchaînements de l'athlète ; un déplacement invalide
 * aussi les séances (gérés par les hooks de déplacement existants).
 */
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { STALE_MS } from "@/lib/queryCache";
import {
  deleteSessionChain,
  detachFromSessionChain,
  invalidateSessionChains,
  listSessionChains,
  moveSessionChain,
  sessionChainsKeys,
  setSessionChain,
  type ChainItem,
  type SessionChain,
} from "@/api/sessionChains";
import { activeChainsForDay, type ActiveChain } from "@shared/domain/sessionChains";
import { calEventChainKey, type ChainableEvent } from "@/lib/sessionChainKeys";

export type { ActiveChain, ChainItem, SessionChain };

export function useSessionChainsRange(athleteId: string | undefined, from: string | undefined, to: string | undefined) {
  return useQuery<SessionChain[]>({
    queryKey: sessionChainsKeys.range(athleteId ?? "", from ?? "", to ?? ""),
    queryFn: () => listSessionChains(athleteId!, from!, to!),
    enabled: !!athleteId && !!from && !!to,
    staleTime: STALE_MS,
  });
}

/** Enchaînements actifs par jour, d'après les séances présentes ce jour-là. */
export function useActiveChainsByDay(
  chains: readonly SessionChain[] | undefined,
  eventsByDate: Readonly<Record<string, readonly ChainableEvent[]>>,
): Map<string, ActiveChain[]> {
  return useMemo(() => {
    const out = new Map<string, ActiveChain[]>();
    if (!chains?.length) return out;
    const days = new Set(chains.map((c) => c.day));
    for (const day of days) {
      const keys = new Set<string>();
      for (const ev of eventsByDate[day] ?? []) {
        const k = calEventChainKey(ev);
        if (k) keys.add(k);
      }
      const active = activeChainsForDay(chains, day, keys);
      if (active.length) out.set(day, active);
    }
    return out;
  }, [chains, eventsByDate]);
}

export function useSetSessionChain(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { day: string; items: ChainItem[]; chainId?: string | null }[]) =>
      p.reduce<Promise<unknown>>((prev, one) => prev.then(() => setSessionChain({ athleteId, ...one })), Promise.resolve()),
    onSettled: () => invalidateSessionChains(qc, athleteId),
  });
}

export function useDeleteSessionChain(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (chainId: string) => deleteSessionChain(chainId),
    onSettled: () => invalidateSessionChains(qc, athleteId),
  });
}

/** Après le déplacement des séances : déplace l'enchaînement, ou en sort la séance déplacée seule. */
export function useFollowChainMove(athleteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { chainId: string } & ({ day: string } | { detachKey: string })) =>
      "day" in p ? moveSessionChain(p.chainId, p.day) : detachFromSessionChain(p.chainId, p.detachKey),
    onSettled: () => invalidateSessionChains(qc, athleteId),
  });
}

/**
 * Clé d'enchaînement d'un événement de calendrier (`@shared/domain/sessionChains`) :
 * muscu = séance du programme (`raw.session_id` ou `sessionId`), énergie et
 * HYROX = id de l'assignation. Les autres événements ne s'enchaînent pas.
 */
import { energyKey, workoutKey } from "@shared/domain/sessionChains";

export interface ChainableEvent {
  id: string;
  type: string;
  status?: string;
  sessionId?: string;
  raw?: Record<string, unknown>;
}

export function calEventChainKey(ev: ChainableEvent): string | null {
  if (ev.status === "skipped") return null;
  if (ev.type === "workout") {
    const sid = (ev.raw?.session_id as string | undefined) ?? ev.sessionId;
    return sid ? workoutKey(sid) : null;
  }
  if (ev.type === "energy") return energyKey(ev.id);
  return null;
}

/**
 * Écran séance athlète : la séance est-elle « démarrée » (chrono + saisie) ou
 * seulement consultée (aperçu) ? Ouvrir une séance, même par lien direct, ne
 * la démarre jamais : il faut « Démarrer la séance », ou une séance déjà en
 * cours (séance active du téléphone, statut, séries saisies).
 */

/** État de navigation passé par les boutons « Démarrer » (jamais dans l'URL). */
export interface WorkoutStartState { startNow?: boolean }

export function isWorkoutStarted(p: {
  id: string | undefined;
  /** Arrivée par un bouton « Démarrer la séance ». */
  startNow?: boolean;
  /** `?finish=1` : clôture d'une séance non terminée. */
  finishRequested?: boolean;
  /** Séance active enregistrée sur le téléphone (`activeWorkoutSession`). */
  activeId?: string | null;
  status?: string | null;
  sets?: Record<string, ({ done?: boolean; skipped?: boolean } | null | undefined)[] | undefined>;
}): boolean {
  if (!p.id) return false;
  if (p.startNow || p.finishRequested) return true;
  if (p.activeId === p.id) return true;
  if (p.status === "in_progress") return true;
  return Object.values(p.sets ?? {}).some((rows) => (rows ?? []).some((s) => !!s && (s.done || s.skipped)));
}

/** À passer en `state` de `navigate` depuis un bouton « Démarrer la séance ». */
export const START_NOW: WorkoutStartState = { startNow: true };

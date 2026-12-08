/**
 * Compteur « séances réalisées / prévues » de l'onglet Retours (coach).
 *
 * Une seule règle pour la semaine et le mois :
 *  - séance de muscu : réalisée si elle est validée (`completed`) ou
 *    rattachée à une activité de montre (`watch_run`, lien du planning) ;
 *  - séance énergie / spécifique : réalisée si elle est validée, faite en
 *    partie (un bloc coché), ou rattachée à une sortie de montre
 *    (`watch_run`, posé par `useRunningVolume`) — c'est déjà ce que l'écran
 *    affiche (« réalisée — montre »), le compteur doit dire la même chose ;
 *  - une séance passée (`skipped`) n'est ni prévue ni réalisée.
 */

export interface CompletionWorkout {
  status: string | null;
  watch_run?: unknown | null;
}

export interface CompletionEnergySession {
  status: string | null;
  completed: boolean;
  partial: boolean;
  watch_run?: unknown | null;
}

export interface SessionCompletion {
  done: number;
  total: number;
}

export function sessionCompletion(
  workouts: readonly CompletionWorkout[],
  energySessions: readonly CompletionEnergySession[],
): SessionCompletion {
  const w = workouts.filter((s) => s.status !== "skipped");
  const e = energySessions.filter((s) => s.status !== "skipped");
  const done =
    w.filter((s) => s.status === "completed" || s.watch_run != null).length +
    e.filter((s) => s.completed || s.partial || s.watch_run != null).length;
  return { done, total: w.length + e.length };
}

/**
 * Clic du coach sur une séance prévue liée à une activité de montre — logique
 * pure, testée. Une seule règle pour toutes les vues (planning semaine / mois,
 * téléphone, Retours) :
 *
 * - une séance énergie (énergie, spécifique, HYROX) rattachée à une activité
 *   Garmin / COROS / fichier ouvre directement l'onglet Séance de l'activité,
 *   comme un clic sur l'activité elle-même ;
 * - le rattachement vient du planning (`activity_plan_links`, lien `auto` « à
 *   confirmer » compris) ou, dans les Retours, de la sortie de course
 *   rapprochée par `useRunningVolume` (`watch_run`) ;
 * - pendant la synchro (fichier pas encore arrivé), l'activité n'a pas de
 *   courbes : on garde le comportement d'avant ;
 * - une séance de muscu garde son récapitulatif (séries, charges) : la montre
 *   n'en sait pas plus qu'Agon.
 *
 * Le programme prévu et sa modification restent à un clic : l'écran de
 * l'activité affiche « Voir le prévu » et « Modifier la séance ».
 */
import type { PlanningCardModel } from "@/lib/planningCard";

/** Séance cliquée, telle que la portent les vues (`CalEvent`, `UnifiedCalendarEvent`). */
export interface PlannedRef {
  type: string;
  id: string;
}

export type LinkCard = Pick<PlanningCardModel, "planned" | "activityId" | "state">;

/** Activité à ouvrir au clic sur la séance, sinon `null` (comportement habituel). */
export function linkedActivityId(
  planned: PlannedRef,
  from: { cards?: readonly LinkCard[] | null; watchRun?: { activityId: string } | null },
): string | null {
  if (planned.type !== "energy") return null;
  const card = from.cards?.find((c) => c.planned?.kind === "energy" && c.planned.id === planned.id);
  if (card?.state === "syncing") return null;
  if (card?.activityId) return card.activityId;
  return from.watchRun?.activityId ?? null;
}

/** Onglet Séance d'une activité, côté coach. */
export const coachSeancePath = (athleteId: string, activityId: string) =>
  `/coach/athletes/${athleteId}/seance/${activityId}`;

export interface SeanceNavState {
  back: { to: string; label: string };
  /** Séance énergie prévue d'où vient le clic (`energy_session_assignments.id`). */
  plannedEnergyId: string;
}

export function seanceNavState(back: { to: string; label: string }, plannedEnergyId: string): SeanceNavState {
  return { back, plannedEnergyId };
}

/** Séance énergie prévue passée par la vue d'origine, `null` sinon. */
export function plannedEnergyFromState(state: unknown): string | null {
  const id = (state as { plannedEnergyId?: unknown } | null)?.plannedEnergyId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/**
 * Séance énergie prévue à montrer dans l'écran de l'activité : celle du lien
 * du planning d'abord, sinon celle de la vue d'origine (Retours).
 */
export function plannedEnergyOf(
  link: { plannedKind: string; plannedId: string } | null | undefined,
  state: unknown,
): string | null {
  if (link) return link.plannedKind === "energy" ? link.plannedId : null;
  return plannedEnergyFromState(state);
}

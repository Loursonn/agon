import { ApiError } from "@/api/client";

/**
 * Raison lisible d'un déplacement de séance refusé ou raté.
 *
 * Les écrans affichaient « Erreur lors du déplacement » ou « Déplacement
 * impossible. » quelle que soit la cause : le coach voyait une erreur
 * « inexpliquée » alors que la séance était simplement commencée, notée ou
 * déjà faite. Ici, chaque cause connue a sa phrase.
 */
export function moveErrorMessage(err: unknown, sessionName?: string): string {
  const who = sessionName ? `« ${sessionName} »` : "La séance";
  const msg = err instanceof Error ? err.message : "";

  if (msg === "FORBIDDEN_RANGE") {
    return "Date hors de la plage autorisée : au plus 14 jours après aujourd'hui, et pas plus d'une semaine en arrière.";
  }
  if (err instanceof ApiError) {
    if (err.code === "WORKOUT_DAY_TAKEN" || /déjà prévue ou faite ce jour-là/.test(msg)) {
      return `${who} est déjà prévue ou faite le jour choisi.`;
    }
    if (/déjà réalisée à la nouvelle date/.test(msg)) {
      return `${who} est déjà réalisée le jour choisi.`;
    }
    if (/réalisée, commencée ou notée|a été réalisée/.test(msg)) {
      return `${who} est déjà commencée, notée ou faite : elle ne peut plus être déplacée.`;
    }
    if (err.code === "P0002") {
      return `${who} n'existe plus (supprimée entre-temps). Recharge la page.`;
    }
    if (err.code === "42501") {
      return "Tu n'as pas le droit de déplacer cette séance.";
    }
  }
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) {
    return "Pas de connexion : la séance n'a pas été déplacée. Réessaie.";
  }
  return msg ? `Déplacement impossible (${msg}).` : "Déplacement impossible.";
}

/**
 * Avant de déplacer tout un enchaînement : une séance déjà faite ou commencée
 * serait refusée au milieu du lot, et les autres seraient déjà parties (lot
 * coupé en deux jours). On le dit avant d'écrire quoi que ce soit.
 */
export function chainMoveBlocker(members: { name: string; status?: string | null }[]): string | null {
  const stuck = members.find((m) => m.status && m.status !== "planned" && m.status !== "missed");
  return stuck
    ? `« ${stuck.name} » est déjà commencée ou faite : déplace seulement l'autre séance.`
    : null;
}

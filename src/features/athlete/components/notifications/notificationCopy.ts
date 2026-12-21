import type { NotificationType } from "@/api/notifications";

/** Les six notifications, dans l'ordre de la journée. Textes sans jargon. */
export const NOTIFICATION_TYPES: { type: NotificationType; label: string; when: string }[] = [
  { type: "wellness", label: "Mon état du jour", when: "À 8 h, et à 11 h si toujours pas rempli" },
  { type: "missed_workout", label: "Séance d'hier pas saisie", when: "Avec le message de 8 h" },
  { type: "coach_feedback", label: "Retour de mon coach", when: "Tout de suite, jamais entre 21 h et 7 h" },
  { type: "program", label: "Programme modifié", when: "À 19 h" },
  { type: "upcoming", label: "Test ou compétition demain", when: "À 19 h, la veille" },
  { type: "watch", label: "Montre déconnectée", when: "Une fois, quand il faut la reconnecter" },
];

export const IOS_INSTALL_STEPS = [
  "Ouvre Agon dans Safari.",
  "Touche le bouton Partager (le carré avec une flèche).",
  "Choisis « Sur l'écran d'accueil », puis « Ajouter ».",
  "Ouvre Agon depuis la nouvelle icône et reviens ici.",
];

export function enableErrorMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (m === "denied") return "Notifications refusées. Autorise-les dans les réglages du téléphone, rubrique Notifications.";
  if (m === "dismissed") return "Tu n'as pas encore répondu à la demande d'autorisation.";
  if (m === "unsupported") return "Ce navigateur ne permet pas les notifications.";
  return "Activation impossible, réessaie dans un instant.";
}

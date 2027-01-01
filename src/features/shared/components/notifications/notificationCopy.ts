import type { NotificationType } from "@/api/notifications";
import type { PushPlatform } from "@/lib/push";

export type NotificationAudience = "athlete" | "coach";

export interface NotificationTypeCopy { type: NotificationType; label: string; when: string }

/** Les notifications de l'athlète, dans l'ordre de la journée. Textes sans jargon. */
export const NOTIFICATION_TYPES: NotificationTypeCopy[] = [
  { type: "wellness", label: "Mon état du jour", when: "À 8 h, et à 11 h si toujours pas rempli" },
  { type: "missed_workout", label: "Séance d'hier pas saisie", when: "Avec le message de 8 h" },
  { type: "appointments", label: "Rendez-vous avec mon coach", when: "Proposition, changement, et rappel une heure avant" },
  { type: "coach_feedback", label: "Retour de mon coach", when: "Tout de suite, jamais entre 21 h et 7 h" },
  { type: "program", label: "Programme modifié", when: "À 19 h" },
  { type: "upcoming", label: "Test ou compétition demain", when: "À 19 h, la veille" },
  { type: "watch", label: "Montre déconnectée", when: "Une fois, quand il faut la reconnecter" },
];

/** Celles du coach, de la plus urgente à la moins urgente. */
export const COACH_NOTIFICATION_TYPES: NotificationTypeCopy[] = [
  { type: "athlete_alert", label: "Douleur ou blessure", when: "Dans le quart d'heure. Le détail se lit dans l'app" },
  { type: "appointments", label: "Rendez-vous", when: "Réponse, changement, ou toujours sans réponse 48 h avant" },
  { type: "athlete_comment", label: "Mot laissé sur une séance", when: "Regroupés, un message par heure au plus" },
  { type: "athlete_review", label: "Weekly review envoyée", when: "Regroupées, un message par heure au plus" },
  { type: "athlete_missed", label: "Séances d'hier sans réponse", when: "À 8 h, un seul message pour tous tes athlètes" },
  { type: "athlete_activated", label: "Un athlète a activé ses notifications", when: "Dans le quart d'heure" },
];

export const AUDIENCE: Record<NotificationAudience, { types: NotificationTypeCopy[]; rhythm: string; benefits: string[] }> = {
  athlete: {
    types: NOTIFICATION_TYPES,
    rhythm: "Trois messages par jour au plus, rendez-vous à part. Aucun si tout est à jour.",
    benefits: [
      "Ton coach t'a répondu",
      "Ton programme a changé",
      "Ton état du jour ou ta séance reste à remplir",
      "Test ou compétition demain",
    ],
  },
  coach: {
    types: COACH_NOTIFICATION_TYPES,
    rhythm: "Rien entre 21 h et 7 h.",
    benefits: [
      "Un athlète signale une douleur ou une blessure",
      "Un mot laissé sur une séance, une weekly review envoyée",
      "Le matin : qui n'a pas validé sa séance d'hier",
      "Un athlète vient d'activer ses notifications",
    ],
  },
};

/** « ce téléphone » / « cet ordinateur ». */
export const deviceWord = (platform: PushPlatform): string =>
  platform === "ios" || platform === "android" ? "ce téléphone" : "cet ordinateur";

/** Notifications refusées : où les rouvrir. */
export function deniedSteps(platform: PushPlatform, standalone: boolean): string[] {
  if (platform === "ios") {
    return ["Ouvre l'app Réglages de l'iPhone.", "Touche « Notifications », puis « Agon » dans la liste.", "Active « Autoriser les notifications », puis reviens ici."];
  }
  if (platform === "android") {
    return standalone
      ? ["Appuie longtemps sur l'icône Agon de ton écran d'accueil.", "Touche « Infos sur l'appli » (le i), puis « Notifications ».", "Active-les, puis reviens ici."]
      : ["Touche l'icône à gauche de l'adresse, en haut.", "Ouvre « Autorisations », puis « Notifications ».", "Choisis « Autoriser », puis reviens ici."];
  }
  return ["Clique sur l'icône à gauche de l'adresse, en haut.", "Mets « Notifications » sur « Autoriser ».", "Recharge la page."];
}

export function enableErrorMessage(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (m === "denied") return "Notifications refusées. Autorise-les dans les réglages, rubrique Notifications.";
  if (m === "dismissed") return "Tu n'as pas encore répondu à la demande d'autorisation.";
  if (m === "not-ready") return "Agon finit de s'installer. Réessaie dans une minute.";
  if (m === "needs-update") return "Une nouvelle version d'Agon est nécessaire : mets l'app à jour.";
  if (m === "unsupported") return "Ce navigateur ne permet pas les notifications.";
  return "Activation impossible, réessaie dans un instant.";
}

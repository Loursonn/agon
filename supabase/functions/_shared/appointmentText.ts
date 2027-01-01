/**
 * Texte des notifications de rendez-vous, à partir de
 * `notification_claim_due_appointments`. Pur, testé dans vitest.
 *
 * Le titre et le mot du coach n'y figurent jamais : le message s'affiche sur
 * l'écran verrouillé et transite par Apple ou Google.
 */
import { appointmentHour, appointmentWhen } from "./domain/appointmentTime.ts";
import type { NotificationMessage } from "./notificationText.ts";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export function composeAppointment(parts: Record<string, unknown>): NotificationMessage | null {
  const id = str(parts.appointment);
  const athlete = str(parts.athlete);
  const startsAt = str(parts.starts_at);
  if (!UUID.test(id) || !UUID.test(athlete) || Number.isNaN(Date.parse(startsAt))) return null;

  const tz = str(parts.timezone) || "Europe/Paris";
  const when = appointmentWhen(startsAt, tz);
  const forAthlete = parts.for === "athlete";
  const who = str(parts.name) || (forAthlete ? "Ton coach" : "Un athlète");
  const what = str(parts.what);

  const text = forAthlete ? athleteText(what, who, when, startsAt, tz, parts) : coachText(what, who, when);
  if (!text) return null;
  return {
    ...text,
    url: forAthlete ? `/athlete?rdv=${id}` : `/coach/athletes/${athlete}/planning?rdv=${id}`,
    // Un seul message affiché par rendez-vous : le dernier fait remplace le précédent.
    tag: `agon-rdv-${id.slice(0, 8)}`,
  };
}

function athleteText(what: string, who: string, when: string, startsAt: string, tz: string, parts: Record<string, unknown>) {
  const minutes = typeof parts.minutes === "number" && parts.minutes > 0 ? `, ${parts.minutes} min` : "";
  switch (what) {
    case "propose":
      return { title: `${who} te propose un appel`, body: `${cap(when)}${minutes}. Tu seras là ?` };
    case "deplace":
      return { title: `${who} a déplacé votre appel`, body: `${cap(when)}${minutes}. Tu seras là ?` };
    case "relance":
      return { title: `${who} attend ta réponse`, body: `Appel ${when} : dis-lui si tu seras là.` };
    case "annule":
      return { title: "Appel annulé", body: `L'appel avec ${who}, ${when}, n'a plus lieu.` };
    case "rappel":
      return {
        title: `Appel avec ${who} à ${appointmentHour(startsAt, tz)}`,
        body: parts.phone === true ? "Garde ton téléphone près de toi." : "Le lien de la visio est dans Agon.",
      };
    default:
      return null;
  }
}

function coachText(what: string, who: string, when: string) {
  switch (what) {
    case "accepte":
      return { title: `${who} sera là`, body: `Appel confirmé ${when}.` };
    case "choisit":
      return { title: `${who} a choisi un autre créneau`, body: `Appel confirmé ${when}.` };
    case "reserve":
      return { title: `${who} a réservé un appel`, body: `${cap(when)}.` };
    case "deplace":
      return { title: `${who} a déplacé votre appel`, body: `Nouveau créneau : ${when}.` };
    case "refuse":
      return { title: `Appel à recaler avec ${who}`, body: `Pas disponible ${when}, et aucun autre créneau choisi.` };
    case "annule":
      return { title: `${who} a annulé votre appel`, body: `C'était ${when}.` };
    case "sans_reponse":
      return { title: `${who} n'a pas répondu`, body: `Appel proposé ${when}, toujours en attente.` };
    default:
      return null;
  }
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

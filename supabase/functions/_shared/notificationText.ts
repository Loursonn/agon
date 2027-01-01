/**
 * Texte des notifications (athlètes et coachs), à partir de ce que
 * `notification_claim_due` et `notification_claim_due_team` ont réuni (`parts`). Pur : testé dans vitest, appelé par l'Edge Function
 * `notifications-dispatch`.
 *
 * Règle d'écriture : une phrase courte, tutoiement, ce qu'il y a à faire.
 * Aucune donnée de santé dans le texte (il transite par Apple / Google, et
 * s'affiche sur l'écran verrouillé) : « ton wellness », jamais une valeur. Côté
 * coach, une douleur ou une blessure s'annonce « a signalé quelque chose
 * d'important » : le détail se lit dans l'app.
 */

import { composeAppointment } from "./appointmentText.ts";

export type NotificationKind = "morning" | "wellness2" | "evening" | "coach" | "watch" | "test" | "nudge"
  | "team" | "team_morning" | "rdv";

export interface NotificationMessage {
  title: string;
  body: string;
  /** Page ouverte au clic (chemin de l'app). */
  url: string;
  /** Remplace une notification encore affichée du même tag. */
  tag: string;
}

type Parts = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(str).filter((s) => s.length > 0) : [];

/** « A », « A et B », « A, B et 2 autres ». */
export function listNames(names: string[], max = 2): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0];
  if (names.length <= max) return `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`;
  const rest = names.length - max;
  return `${names.slice(0, max).join(", ")} et ${rest} autre${rest > 1 ? "s" : ""}`;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** L'élément dont parle le message (`_notification_target` en base). */
interface Target { type: string; id: string; day: string }

/** Cible vérifiée : un identifiant ou un jour inattendu est écarté, jamais recopié dans l'adresse. */
function targetOf(v: unknown): Target | null {
  const t = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!t || !str(t.type)) return null;
  return { type: str(t.type), id: UUID.test(str(t.id)) ? str(t.id) : "", day: DAY.test(str(t.day)) ? str(t.day) : "" };
}

/** Un fait d'un athlète, annoncé à son coach. */
interface TeamItem { kind: string; name: string; athlete: string; target: Target | null }

function teamItems(v: unknown): TeamItem[] {
  if (!Array.isArray(v)) return [];
  return (v as Array<Record<string, unknown>>).map((i) => ({
    kind: str(i?.kind),
    name: str(i?.name) || "Un athlète",
    athlete: UUID.test(str(i?.athlete)) ? str(i?.athlete) : "",
    target: targetOf(i?.target),
  }));
}

/** Prénoms distincts par athlète : deux Léa restent deux personnes. */
function athleteNames(items: TeamItem[]): string[] {
  const seen = new Map<string, string>();
  items.forEach((i, n) => seen.set(i.athlete || String(n), i.name));
  return [...seen.values()];
}

/** Du plus urgent au moins urgent : l'ordre des lignes du message. */
const TEAM_KINDS: { kind: string; title: string; line: (who: string, many: boolean) => string; url: (athlete: string, target: Target | null) => string }[] = [
  {
    kind: "athlete_alert",
    title: "À regarder maintenant",
    line: (who, many) => `${who} ${many ? "ont" : "a"} signalé quelque chose d'important.`,
    url: (id, t) => (id ? `/coach/athletes/${id}/suivi?view=sante${t?.type === "injury" && t.id ? `&blessure=${t.id}` : ""}` : "/coach"),
  },
  {
    kind: "athlete_comment",
    title: "Un mot sur une séance",
    line: (who, many) => `${who} ${many ? "ont" : "a"} commenté ${many ? "leur" : "sa"} séance.`,
    url: (id, t) => {
      if (!id) return "/coach";
      const session = (t?.type === "workout" || t?.type === "energy") && t.id ? `mot=${t.type}:${t.id}` : "";
      const query = [t?.day ? `week=${t.day}` : "", session].filter(Boolean).join("&");
      return `/coach/athletes/${id}/planning${query ? `?${query}` : ""}`;
    },
  },
  {
    kind: "athlete_review",
    title: "Weekly review reçue",
    line: (who, many) => `${who} ${many ? "ont" : "a"} envoyé ${many ? "leur" : "sa"} weekly review.`,
    url: (id, t) => (id && t?.type === "review" && t.day ? `/coach/athletes/${id}/suivi?view=bilan&week=${t.day}` : "/coach/reviews"),
  },
  {
    kind: "athlete_activated",
    title: "Notifications activées",
    line: (who, many) => `${who} ${many ? "ont" : "a"} activé ${many ? "leurs" : "ses"} notifications.`,
    url: () => "/coach/athletes",
  },
];

/** Retour du coach : la séance commentée, la fiche commentée, sinon le mot de la semaine (accueil). */
function feedbackUrl(count: number, t: Target | null): string {
  if (count > 1 || !t) return count > 1 ? "/athlete" : "/athlete/review";
  if (t.type === "workout" && t.id) return `/athlete/program/workout/${t.id}`;
  if (t.type === "doc" && t.id) return `/athlete/program?vue=fiches&fiche=${t.id}`;
  return t.type === "retour" ? "/athlete" : "/athlete/review";
}

const PROVIDER_LABEL: Record<string, string> = { coros: "COROS", garmin: "Garmin" };

export function composeNotification(kind: NotificationKind, parts: Parts = {}): NotificationMessage | null {
  switch (kind) {
    case "morning": {
      const wellness = parts.wellness === true;
      const missed = strings(parts.missed);
      const target = targetOf(parts.target);
      if (!wellness && missed.length === 0) return null;
      const lines: string[] = [];
      if (wellness) lines.push("Remplis ton wellness du jour : 30 secondes pour ton coach.");
      if (missed.length === 1) lines.push(`Séance d'hier pas encore saisie : ${missed[0]}.`);
      else if (missed.length > 1) lines.push(`${missed.length} séances d'hier pas encore saisies : ${listNames(missed)}.`);
      return {
        title: wellness ? "Comment tu te sens ce matin ?" : "Ta séance d'hier",
        body: lines.join("\n"),
        url: wellness ? "/athlete" : missed.length === 1 && target?.type === "workout" && target.id
          ? `/athlete/program/workout/${target.id}` : "/athlete/program",
        tag: "agon-morning",
      };
    }
    case "wellness2":
      return {
        title: "Ton wellness du jour",
        body: "Pas encore rempli : ton coach s'en sert pour ajuster ta séance.",
        url: "/athlete",
        tag: "agon-morning",
      };
    case "evening": {
      const program = parts.program === true;
      const tomorrow = Array.isArray(parts.tomorrow)
        ? (parts.tomorrow as Array<Record<string, unknown>>)
            .map((t) => ({ kind: str(t?.kind), name: str(t?.name) }))
            .filter((t) => t.name.length > 0)
        : [];
      if (!program && tomorrow.length === 0) return null;
      const lines: string[] = [];
      const competitions = tomorrow.filter((t) => t.kind === "competition").map((t) => t.name);
      const tests = tomorrow.filter((t) => t.kind !== "competition").map((t) => t.name);
      if (competitions.length > 0) lines.push(`Demain : ${listNames(competitions)}. Bonne compét' !`);
      if (tests.length > 0) lines.push(`Test demain : ${listNames(tests)}.`);
      if (program) lines.push("Ton coach a modifié ton programme.");
      return {
        title: tomorrow.length > 0 ? "C'est demain" : "Programme mis à jour",
        body: lines.join("\n"),
        url: "/athlete/program",
        tag: "agon-evening",
      };
    }
    case "coach": {
      const count = typeof parts.count === "number" && parts.count > 0 ? parts.count : 1;
      const authors = strings(parts.authors);
      const who = authors.length > 0 ? listNames(authors) : "Ton coach";
      return {
        title: count > 1 ? `${count} nouveaux retours` : "Nouveau retour",
        body: `${who} ${authors.length > 1 ? "t'ont" : "t'a"} laissé un message.`,
        url: feedbackUrl(count, targetOf(parts.target)),
        tag: "agon-coach",
      };
    }
    case "watch": {
      const providers = strings(parts.providers).map((p) => PROVIDER_LABEL[p.toLowerCase()] ?? p);
      const name = providers.length > 0 ? listNames(providers) : "Ta montre";
      return {
        title: "Montre déconnectée",
        body: `${name} ne synchronise plus. Reconnecte-la pour que tes séances remontent.`,
        url: "/athlete/montres",
        tag: "agon-watch",
      };
    }
    case "nudge":
      return {
        title: "Ton coach attend ton wellness",
        body: "30 secondes pour lui dire comment tu te sens aujourd'hui.",
        url: "/athlete",
        tag: "agon-morning",
      };
    case "team": {
      const items = teamItems(parts.items);
      const groups = TEAM_KINDS
        .map((k) => ({ ...k, items: items.filter((i) => i.kind === k.kind) }))
        .filter((g) => g.items.length > 0);
      if (groups.length === 0) return null;
      const lines = groups.map((g) => {
        const names = athleteNames(g.items);
        return g.line(listNames(names, 3), names.length > 1);
      });
      const ids = new Set(groups[0].items.map((i) => i.athlete));
      const at = str(parts.at);
      return {
        title: groups.length === 1 ? groups[0].title : "Du nouveau chez tes athlètes",
        body: lines.join("\n"),
        // Plusieurs faits du même athlète : sa page, sur le plus récent.
        url: groups.length === 1 ? groups[0].url(ids.size === 1 ? [...ids][0] : "", groups[0].items[groups[0].items.length - 1].target) : "/coach",
        // Un tag par envoi : un message pas encore lu n'est jamais remplacé par le suivant.
        tag: /^\d{8}$/.test(at) ? `agon-team-${at}` : "agon-team",
      };
    }
    case "team_morning": {
      const items = teamItems(parts.items);
      const names = athleteNames(items);
      if (names.length === 0) return null;
      return {
        title: names.length > 1 ? `${names.length} séances d'hier sans réponse` : "Séance d'hier sans réponse",
        body: `${listNames(names, 4)} ${names.length > 1 ? "n'ont" : "n'a"} pas validé ${names.length > 1 ? "leur" : "sa"} séance d'hier.`,
        url: names.length === 1 && items[0].athlete
          ? `/coach/athletes/${items[0].athlete}/planning${items[0].target?.day ? `?week=${items[0].target.day}` : ""}` : "/coach",
        tag: "agon-team-morning",
      };
    }
    case "rdv":
      return composeAppointment(parts);
    case "test":
      return {
        title: "Notifications activées",
        body: "C'est bon : tu recevras ici les messages d'Agon.",
        url: parts.coach === true ? "/coach" : "/athlete/profil",
        tag: "agon-test",
      };
    default:
      return null;
  }
}

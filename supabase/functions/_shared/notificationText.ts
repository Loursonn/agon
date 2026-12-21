/**
 * Texte des notifications athlète, à partir de ce que `notification_claim_due`
 * a réuni (`parts`). Pur : testé dans vitest, appelé par l'Edge Function
 * `notifications-dispatch`.
 *
 * Règle d'écriture : une phrase courte, tutoiement, ce qu'il y a à faire.
 * Aucune donnée de santé dans le texte (il transite par Apple / Google, et
 * s'affiche sur l'écran verrouillé) : « ton wellness », jamais une valeur.
 */

export type NotificationKind = "morning" | "wellness2" | "evening" | "coach" | "watch" | "test" | "nudge";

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

const PROVIDER_LABEL: Record<string, string> = { coros: "COROS", garmin: "Garmin" };

export function composeNotification(kind: NotificationKind, parts: Parts = {}): NotificationMessage | null {
  switch (kind) {
    case "morning": {
      const wellness = parts.wellness === true;
      const missed = strings(parts.missed);
      if (!wellness && missed.length === 0) return null;
      const lines: string[] = [];
      if (wellness) lines.push("Remplis ton wellness du jour : 30 secondes pour ton coach.");
      if (missed.length === 1) lines.push(`Séance d'hier pas encore saisie : ${missed[0]}.`);
      else if (missed.length > 1) lines.push(`${missed.length} séances d'hier pas encore saisies : ${listNames(missed)}.`);
      return {
        title: wellness ? "Comment tu te sens ce matin ?" : "Ta séance d'hier",
        body: lines.join("\n"),
        url: missed.length > 0 && !wellness ? "/athlete/program" : "/athlete",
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
        url: "/athlete/review",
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
    case "test":
      return {
        title: "Notifications activées",
        body: "C'est bon : tu recevras ici les messages d'Agon.",
        url: "/athlete/profil",
        tag: "agon-test",
      };
    default:
      return null;
  }
}

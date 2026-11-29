/**
 * Vidéos YouTube de démonstration des exercices.
 *
 * La vidéo d'un exercice vit dans la banque (`exercises.youtube_id`). Un coach
 * non certifié ne peut pas modifier la banque (policy
 * `exercises_update_certified`) : il peut poser un lien propre à l'exercice
 * d'une séance (`youtube_id` sur l'exercice du programme), qui passe alors
 * devant celui de la banque.
 */

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * ID YouTube (11 caractères) depuis un ID seul ou une URL : `watch?v=`,
 * `youtu.be/`, `shorts/`, `embed/`, `live/`. `null` si rien de reconnu.
 */
export function parseYoutubeId(input: string): string | null {
  const v = input.trim();
  if (YOUTUBE_ID.test(v)) return v;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : "https://" + v);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (host === "youtu.be") id = parts[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

export type ExerciseVideoSource = "seance" | "banque";

export interface ExerciseVideo {
  youtubeId: string;
  source: ExerciseVideoSource;
}

/**
 * Vidéo à montrer pour un exercice de séance : son lien propre s'il en a un,
 * sinon celle de la banque (`bank` : exercise_id → youtube_id). `null` sans
 * vidéo.
 */
export function resolveExerciseVideo(
  ex: { exercise_id?: string | null; youtube_id?: string | null },
  bank: Readonly<Record<string, string>>,
): ExerciseVideo | null {
  if (ex.youtube_id) return { youtubeId: ex.youtube_id, source: "seance" };
  const fromBank = ex.exercise_id ? bank[ex.exercise_id] : undefined;
  return fromBank ? { youtubeId: fromBank, source: "banque" } : null;
}

/** Lecteur intégré, sans cookies ni vidéos suggérées. */
export function youtubeEmbedUrl(youtubeId: string): string {
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0`;
}

/** Lien à ouvrir sur YouTube (nouvel onglet, champ de modification). */
export function youtubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`;
}

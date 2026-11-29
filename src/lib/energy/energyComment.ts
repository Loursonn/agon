/**
 * Commentaire de l'athlète sur une séance énergie programmée
 * (`energy_session_assignments.notes`). Une seule règle de lecture et
 * d'écriture pour l'athlète (fin de séance, « Modifier mon retour ») et le coach
 * (écran de l'activité, Retours).
 *
 * `notes` porte soit le texte libre de l'athlète, soit — ancien Programme — un
 * journal d'étapes JSON `{"__type":"step_log_v1","steps":…,"session_comment":…}`.
 * Le journal n'est jamais affiché tel quel ni écrasé par un commentaire : on lit
 * et on remplace seulement `session_comment`.
 */

interface StepLog {
  __type: "step_log_v1";
  session_comment?: string | null;
  [k: string]: unknown;
}

function stepLogOf(notes: string | null | undefined): StepLog | null {
  if (!notes || !notes.trimStart().startsWith("{")) return null;
  try {
    const parsed = JSON.parse(notes) as unknown;
    return parsed && typeof parsed === "object" && (parsed as StepLog).__type === "step_log_v1" ? (parsed as StepLog) : null;
  } catch {
    return null;
  }
}

const clean = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Commentaire lisible de l'athlète, `null` s'il n'y en a pas. */
export function energyComment(notes: string | null | undefined): string | null {
  if (notes == null) return null;
  const log = stepLogOf(notes);
  if (log) return clean(log.session_comment);
  // JSON inconnu (ni texte ni journal) : rien à montrer.
  if (notes.trimStart().startsWith("{")) {
    try { JSON.parse(notes); return null; } catch { /* texte qui commence par « { » */ }
  }
  return clean(notes);
}

/** Nouvelle valeur de `notes` avec ce commentaire ; le journal d'étapes est gardé. */
export function withEnergyComment(notes: string | null | undefined, comment: string | null): string | null {
  const text = clean(comment);
  const log = stepLogOf(notes);
  if (log) return JSON.stringify({ ...log, session_comment: text });
  return text;
}

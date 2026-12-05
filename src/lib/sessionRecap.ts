/**
 * Récap coach d'une séance de muscu réalisée + règles de reprogrammation S+1.
 * Fonctions pures (testées dans __tests__/sessionRecap.test.ts).
 */
import type { Bloc, Exercice, ExerciceParams } from "@/features/coach/components/programmation/types";
import type { SessionSetLog } from "@/features/shared/types/athlete";
import { pickWeekValue, resolveExerciceParams } from "@/lib/sessionOccurrence";
import { e1rm } from "@/lib/exercises";

type SetsByExo = Record<string, SessionSetLog[]> | undefined | null;

/**
 * Règle « copier le réalisé » : le prévu de la séance, avec la meilleure charge
 * réellement soulevée (en kg) ; la fourchette de reps prévue est gardée.
 */
export function copyRealiseParams(planned: ExerciceParams, sets: SessionSetLog[] | undefined): ExerciceParams {
  const next = structuredClone(planned);
  const done = (sets ?? []).filter((s) => s.done);
  const kgs = done.filter((s) => s.kg != null).map((s) => s.kg as number);
  if (kgs.length) {
    next.charge_unit = "kg";
    next.charge = { mode: "global", value: Math.max(...kgs) };
  }
  // Pas de reps prévues (vide ou 0) : fourchette réellement faite
  const reps = done.map((s) => s.reps).filter((r): r is number => r != null && r > 0);
  if (reps.length && !hasPlannedReps(planned)) {
    const min = Math.min(...reps), max = Math.max(...reps);
    next.reps = { mode: "global", value: min };
    next.reps_max = { mode: "global", value: max > min ? max : null };
    if (!next.nb_series) next.nb_series = done.length;
  }
  return next;
}

function hasPlannedReps(p: ExerciceParams): boolean {
  if (p.cluster) return true;
  const vals = p.reps?.mode === "par_serie" ? p.reps.values : [p.reps?.value];
  return vals.some((v) => v != null && v > 0);
}

/**
 * Écrit les params d'une seule occurrence : l'occurrence suivante garde ce
 * qu'elle aurait eu avant la modif (épinglée si elle n'a pas ses propres valeurs).
 * `exercice.params` doit être un enregistrement par occurrence (toMultiWeekSession).
 */
export function setOccurrenceOnly(exercice: Exercice, week: number, params: ExerciceParams): Exercice {
  const rec = { ...(exercice.params as Record<string, ExerciceParams>) };
  const after = String(week + 1);
  if (rec[after] === undefined) {
    const old = resolveExerciceParams(exercice.params, week + 1);
    if (old) rec[after] = structuredClone(old);
  }
  rec[String(week)] = params;
  return { ...exercice, params: rec };
}

/**
 * Applique une édition complète d'exercice (pop-up « Modifier ») à une seule
 * occurrence : params et demande de vidéo de l'occurrence suivante épinglés.
 * Le mode, la méthode et la consigne restent propres à l'exercice.
 */
export function applyEditToOccurrenceOnly(original: Exercice, edited: Exercice, week: number): Exercice {
  const params = resolveExerciceParams(edited.params, week);
  let out: Exercice = params ? { ...setOccurrenceOnly(original, week, params), ...withoutParams(edited) } : { ...original, ...withoutParams(edited) };
  if (edited.video_request !== original.video_request && edited.video_request) {
    const rec = { ...edited.video_request };
    const after = String(week + 1);
    if (rec[after] === undefined) {
      const old = original.video_request ? pickWeekValue(original.video_request, week + 1, false) : null;
      rec[after] = old ?? { requested: false };
    }
    out = { ...out, video_request: rec };
  }
  return out;
}

function withoutParams(ex: Exercice): Omit<Exercice, "params"> {
  const { params: _p, ...rest } = ex;
  return rest;
}

export interface RecapStats {
  setsDone: number;
  setsPlanned: number;
  /** Séries prévues non faites (cochées « sautées » ou manquantes). */
  setsSkipped: number;
  /** Σ kg × reps des séries faites. */
  tonnage: number;
  /** Exercices avec au moins une série sautée. */
  skippedExos: { id: string; name: string; count: number }[];
}

/** Séries, tonnage et séries sautées d'une occurrence (blocs = ce que l'athlète avait). */
export function recapStats(blocs: Bloc[], sets: SetsByExo, week: number): RecapStats {
  let setsDone = 0, setsPlanned = 0, tonnage = 0;
  const skippedExos: RecapStats["skippedExos"] = [];
  const hasAny = Object.values(sets ?? {}).some((l) => l.length > 0);
  for (const b of blocs) for (const ex of b.exercices) {
    const p = ex.mode === "libre" ? null : resolveExerciceParams(ex.params, week);
    const logged = sets?.[ex.id] ?? [];
    const done = logged.filter((s) => s.done);
    const planned = p?.nb_series ?? 0;
    setsPlanned += planned;
    setsDone += done.length;
    for (const s of done) if (s.kg != null && s.reps != null) tonnage += s.kg * s.reps;
    const miss = Math.max(0, planned - done.length);
    // Séries manquantes comptées seulement si l'athlète a saisi sa séance
    if (miss > 0 && hasAny) skippedExos.push({ id: ex.id, name: ex.exercise_name, count: miss });
  }
  return { setsDone, setsPlanned, setsSkipped: skippedExos.reduce((s, e) => s + e.count, 0), tonnage: Math.round(tonnage), skippedExos };
}

export interface BestSet { kg: number | null; reps: number }

/** Meilleure série faite : e1RM le plus haut si chargée, sinon le plus de reps. */
export function bestSet(sets: SessionSetLog[] | undefined): BestSet | null {
  let best: BestSet | null = null;
  let bestScore = -Infinity;
  for (const s of sets ?? []) {
    if (!s.done || s.reps == null || s.reps <= 0) continue;
    const score = s.kg != null && s.kg > 0 ? e1rm(s.kg, s.reps) : s.reps / 1000;
    if (score > bestScore) { bestScore = score; best = { kg: s.kg ?? null, reps: s.reps }; }
  }
  return best;
}

export interface ExoProgress {
  id: string;
  name: string;
  best: BestSet;
  /** « +2,5 kg » ou « +1 rep » */
  label: string;
}

/** Exercices en progrès face à l'occurrence précédente (même charge : plus de reps ; sinon plus de kg). */
export function progressVsPrevious(blocs: Bloc[], current: SetsByExo, previous: SetsByExo): ExoProgress[] {
  const out: ExoProgress[] = [];
  for (const b of blocs) for (const ex of b.exercices) {
    const now = bestSet(current?.[ex.id]);
    const before = bestSet(previous?.[ex.id]);
    if (!now || !before) continue;
    const kgNow = now.kg ?? 0, kgBefore = before.kg ?? 0;
    if (kgNow > kgBefore) out.push({ id: ex.id, name: ex.exercise_name, best: now, label: `+${fmtNum(kgNow - kgBefore)} kg` });
    else if (kgNow === kgBefore && now.reps > before.reps) {
      const d = now.reps - before.reps;
      out.push({ id: ex.id, name: ex.exercise_name, best: now, label: `+${d} rep${d > 1 ? "s" : ""}` });
    }
  }
  return out;
}

export function fmtNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace(".", ",");
}

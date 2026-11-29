/**
 * Relecture d'une séance muscu faite : bilan (durée, tonnage, séries) et une
 * ligne de texte par exercice (« 80 kg × 8 · 85 kg × 6 »). Pur, testé.
 */

export interface ReviewSet { kg?: string; reps?: string; done?: boolean; skipped?: boolean }
export interface ReviewExerciseIn {
  id: string;
  exercise_name: string;
  mode?: string;
  params?: { charge_unit?: string; reps_mode?: unknown } | null;
}
export interface ReviewBlocIn { exercices: ReviewExerciseIn[] }

export interface ReviewExercise {
  id: string;
  name: string;
  /** Séries faites, en texte (« 80 kg × 8 », « 30 s », « 8 reps »). */
  sets: string[];
  skipped: number;
  /** Au moins une série faite (ou exercice libre coché). */
  done: boolean;
}
export interface WorkoutReview {
  blocs: { letter: string; exercises: ReviewExercise[] }[];
  setsDone: number;
  /** Somme charge × reps des séries faites en kg ; null si aucune. */
  tonnageKg: number | null;
}

const num = (s: string | undefined): number | null => {
  if (s == null || s === "") return null;
  const v = parseFloat(String(s).replace(",", "."));
  return Number.isFinite(v) ? v : null;
};
const fr = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

function setText(s: ReviewSet, unit: string | undefined, iso: boolean): string {
  const kg = num(s.kg);
  const reps = (s.reps ?? "").trim();
  const r = reps ? (iso ? `${reps} s` : reps) : "";
  const load = kg != null && kg > 0 ? (unit === "%RM" ? `${fr(kg)} %` : `${fr(kg)} kg`) : "";
  if (load && r) return `${load} × ${r}`;
  if (load) return load;
  if (r) return iso ? r : `${r} reps`;
  return "Faite";
}

export function buildWorkoutReview(
  blocs: ReviewBlocIn[],
  sets: Record<string, ReviewSet[] | undefined>,
  isIsoAt: (params: ReviewExerciseIn["params"], i: number) => boolean,
): WorkoutReview {
  let setsDone = 0;
  let tonnage = 0;
  let hasTonnage = false;
  const out = blocs.map((b, bi) => ({
    letter: String.fromCharCode(65 + bi),
    exercises: b.exercices.map((ex): ReviewExercise => {
      const rows = sets[ex.id] ?? [];
      if (ex.mode === "libre") {
        const done = !!rows[0]?.done;
        if (done) setsDone++;
        return { id: ex.id, name: ex.exercise_name, sets: [], skipped: 0, done };
      }
      const unit = ex.params?.charge_unit;
      const lines: string[] = [];
      let skipped = 0;
      rows.forEach((s, i) => {
        if (!s) return;
        if (s.skipped) { skipped++; return; }
        if (!s.done) return;
        setsDone++;
        const iso = isIsoAt(ex.params, i);
        lines.push(setText(s, unit, iso));
        const kg = num(s.kg);
        const reps = num(s.reps);
        if (!iso && unit !== "%RM" && kg != null && kg > 0 && reps != null && reps > 0) {
          tonnage += kg * reps;
          hasTonnage = true;
        }
      });
      return { id: ex.id, name: ex.exercise_name, sets: lines, skipped, done: lines.length > 0 };
    }),
  }));
  return { blocs: out, setsDone, tonnageKg: hasTonnage ? Math.round(tonnage) : null };
}

/** Durée réelle : `duration_s`, sinon écart début → fin ; null si inconnue. */
export function workoutDurationSec(log: { duration_s?: number | null; started_at?: string | null; completed_at?: string | null }): number | null {
  if (log.duration_s != null && log.duration_s > 0) return log.duration_s;
  if (!log.started_at || !log.completed_at) return null;
  const d = (Date.parse(log.completed_at) - Date.parse(log.started_at)) / 1000;
  return Number.isFinite(d) && d > 0 && d < 6 * 3600 ? Math.round(d) : null;
}

/** « 1 h 05 », « 48 min ». */
export function formatDuration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/** « 4 250 kg ». */
export function formatTonnage(kg: number): string {
  return `${String(Math.round(kg)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} kg`;
}

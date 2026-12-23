/**
 * Le prescrit d'une séance de musculation, série par série : ce que le coach
 * avait prévu en face de ce que l'athlète a fait. Une seule lecture pour l'app
 * (`src/lib/prescribed.ts`), le bilan (`bilan.ts`) et l'API coach.
 *
 * Pur, sans dépendance : front (`@shared/domain/workoutPlan`) et Edge Functions.
 */
import type { IsoDay } from "./dates.ts";
import { loadFromPctRm } from "./performance.ts";
import { resolveWeekParams } from "./programParams.ts";
import { type CriterionField, readsFrozen, workoutCriterion } from "./sessionEntry.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

// ── Quelle version du programme ? ────────────────────────────────────────────

interface PlanLog {
  status: string | null | undefined;
  scheduled_date: string;
  prescribed?: { blocs?: unknown; occurrence?: number | null; rank?: number | null; success_criterion?: CriterionField } | null;
  athlete_modifications?: unknown;
}

interface PlanSession {
  blocs?: unknown;
  success_criterion?: CriterionField;
}

export interface PlanBlocs {
  blocs: unknown[];
  /** Occurrence à lire dans `blocs`. */
  occurrence: number;
}

export interface WorkoutPlan extends PlanBlocs {
  /** Prévu figé au moment de la séance. */
  frozen: boolean;
  /** Le programme d'aujourd'hui (ou l'adaptation du jour), pour comparer. */
  live: PlanBlocs;
  /** « Séance validée si… » ce jour-là. */
  criterion: string | null;
}

/**
 * Séance faite ou passée : son prévu figé. Sinon, ou sans prévu figé (séances
 * d'avant le 23/12/2026) : l'adaptation du jour, sinon le programme actuel.
 */
export function workoutPlanOf(log: PlanLog, session: PlanSession | null | undefined, occurrence: number, today: IsoDay): WorkoutPlan {
  const mods = isObj(log.athlete_modifications) ? log.athlete_modifications : {};
  const day = isObj(mods.coachOverride) ? mods.coachOverride : {};
  const override = Array.isArray(day.blocs) && day.blocs.length > 0 ? (day.blocs as unknown[]) : null;
  const field = (override ? (day.success_criterion as CriterionField) : null) ?? session?.success_criterion;
  // L'adaptation du jour est enregistrée « à plat » : occurrence 1.
  const live: PlanBlocs = override
    ? { blocs: override, occurrence: 1 }
    : { blocs: Array.isArray(session?.blocs) ? (session!.blocs as unknown[]) : [], occurrence };
  const p = log.prescribed;
  if (!p || !Array.isArray(p.blocs) || !readsFrozen(log.status, log.scheduled_date, today)) {
    return { ...live, live, frozen: false, criterion: workoutCriterion({ success_criterion: field, blocs: live.blocs }, occurrence) };
  }
  const occ = p.occurrence ?? occurrence;
  return {
    blocs: p.blocs,
    occurrence: occ,
    live,
    frozen: true,
    criterion: workoutCriterion({ success_criterion: p.success_criterion, blocs: p.blocs }, p.rank ?? occ),
  };
}

// ── Séries prescrites ────────────────────────────────────────────────────────

export interface PlanSet {
  reps: number | null;
  repsMax: number | null;
  /** Charge telle qu'écrite par le coach, dans `chargeUnit`. */
  charge: number | null;
  /** Charge en kg ; `null` au poids du corps, ou en % sans 1RM connu. */
  kg: number | null;
  rir: number | null;
}

export interface PlanExercise {
  id: string;
  name: string;
  mode: string;
  /** `reps` est un temps de maintien en secondes. */
  iso: boolean;
  chargeUnit: "kg" | "%RM" | "PDC";
  /** Vide pour une note libre : elle n'a pas de série. */
  sets: PlanSet[];
}

/** `{ mode: "global", value }`, `{ mode: "par_serie", values }`, ou valeur directe. */
function paramAt(v: unknown, i: number): unknown {
  if (Array.isArray(v)) return v[i];
  if (!isObj(v)) return v;
  return v.mode === "par_serie" ? (Array.isArray(v.values) ? v.values[i] : null) : v.value;
}

/**
 * Exercices prescrits et leurs séries. Une série cluster compte une ligne par
 * mini-série, comme dans la saisie de l'athlète. `oneRm` : 1RM connu ce jour-là
 * (record), sinon le 1RM fictif du coach.
 */
export function planExercises(
  plan: PlanBlocs,
  oneRm: (ex: { exercise_name: string; exercise_id: string | null; rm_ref: string | null }) => number | null = () => null,
): PlanExercise[] {
  const out: PlanExercise[] = [];
  for (const b of plan.blocs) {
    for (const e of isObj(b) && Array.isArray(b.exercices) ? b.exercices : []) {
      if (!isObj(e) || typeof e.id !== "string") continue;
      const name = typeof e.exercise_name === "string" ? e.exercise_name.trim() : "";
      const mode = typeof e.mode === "string" ? e.mode : "classique";
      const p = mode === "libre" ? null : (resolveWeekParams(e.params as Obj, plan.occurrence) as Obj | null);
      const unit = p?.charge_unit === "%RM" || p?.charge_unit === "PDC" ? p.charge_unit : "kg";
      const cluster = p && isObj(p.cluster) ? p.cluster : null;
      const clusters = cluster ? Math.max(1, num(cluster.nb_clusters) ?? 1) : 1;
      const count = Math.min(100, Math.max(0, Math.round(num(p?.nb_series) ?? 0)) * clusters);
      const rm = unit === "%RM"
        ? oneRm({
          exercise_name: name,
          exercise_id: typeof e.exercise_id === "string" ? e.exercise_id : null,
          rm_ref: typeof e.rm_ref === "string" ? e.rm_ref : null,
        }) ?? num(p?.manual_rm)
        : null;
      out.push({
        id: e.id,
        name,
        mode,
        iso: paramAt(p?.reps_mode, 0) === "iso",
        chargeUnit: unit,
        sets: Array.from({ length: count }, (_, i) => {
          // 0 kg ou 0 répétition = « pas renseigné », comme à l'écran de séance.
          const charge = num(paramAt(p?.charge, cluster ? Math.floor(i / clusters) : i)) || null;
          return {
            reps: num(cluster && Array.isArray(cluster.reps) ? cluster.reps[i % clusters] : paramAt(p?.reps, i)) || null,
            repsMax: cluster ? null : num(paramAt(p?.reps_max, i)) || null,
            charge,
            kg: unit === "kg" ? charge : unit === "%RM" ? loadFromPctRm(rm, charge) : null,
            rir: num(paramAt(p?.rir, cluster ? Math.floor(i / clusters) : i)),
          };
        }),
      });
    }
  }
  return out;
}

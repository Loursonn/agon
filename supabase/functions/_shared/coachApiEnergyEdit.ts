/**
 * Modifier une séance énergétique déjà posée (`update_energy_session`), dans
 * une planification (`kind: "plan"`).
 *
 * Seulement une séance propre à l'athlète (copie créée par l'assistant ou
 * par l'éditeur pour lui). Une séance de la bibliothèque est partagée : la
 * changer toucherait tous les athlètes qui l'ont. Et jamais une séance déjà
 * réalisée, commencée ou notée (même règle que le Planning, `energyTouched`
 * de `src/api/energy.ts`) : son prévu reste celui que l'athlète a fait.
 *
 * Annulation : les champs reviennent comme avant, sauf si la séance a changé
 * depuis (modifiée dans l'app) ou a été faite, commencée ou notée entre-temps.
 */
import { ApplyConflict, check, type Db, hashJson, type Row, type UndoStep } from "./coachApiDb.ts";
import { id as idOf, type Obj, onlyKeys } from "./coachApiCheck.ts";
import { fail } from "./coachApiCheck.ts";
import { energyTotals, type EnergyPatchShape, parseEnergyPatch } from "./coachApiEnergy.ts";

/** Séance énergétique citée par un `update_energy_session`, lue en base. */
export interface EnergyEditTarget {
  name: string;
  /** Athlète propriétaire de la copie ; `null` = bibliothèque partagée. */
  athlete_id: string | null;
  session_kind: string | null;
  /** Programmée chez un autre athlète. */
  shared: boolean;
  /** Une de ses séances programmées est réalisée, commencée ou notée. */
  touched: boolean;
}

export type EnergyEditOp = { op: "update_energy_session"; energy_session_id: string; name: string; patch: EnergyPatchShape };

export interface EnergyEditCtx {
  athleteId: string;
  newId: () => string;
  targets: Map<string, EnergyEditTarget>;
  seen: Set<string>;
}

/** Séance réalisée, commencée (un bloc fait) ou notée. */
export function assignmentTouched(a: Row): boolean {
  const logs = a.block_logs as Record<string, { done?: boolean }> | null | undefined;
  const started = !!logs && typeof logs === "object" && Object.values(logs).some((b) => b?.done);
  return a.status === "completed" || a.status === "in_progress" || started || a.rpe_score != null;
}

export function parseEnergyEdit(raw: Obj, path: string, ctx: EnergyEditCtx): EnergyEditOp {
  onlyKeys(raw, ["op", "energy_session_id", "name", "notes", "session_kind", "modality", "structure_type", "intervals"], path);
  const id = idOf(raw.energy_session_id, `${path}.energy_session_id`);
  const t = ctx.targets.get(id);
  if (!t) fail(`${path}.energy_session_id`, "séance énergétique introuvable (voir GET /seances-energie ou summary)");
  if (t.athlete_id !== ctx.athleteId || t.shared) {
    fail(`${path}.energy_session_id`, `« ${t.name} » est une séance de la bibliothèque, partagée : crée une séance pour l'athlète (create_energy_session), retire l'ancienne du jour (remove_energy_placement) et place la nouvelle`);
  }
  if (t.touched) {
    fail(`${path}.energy_session_id`, `« ${t.name} » a déjà été réalisée, commencée ou notée : elle ne change plus. Crée une nouvelle séance pour les prochaines dates`);
  }
  if (ctx.seen.has(id)) fail(path, "séance déjà modifiée plus haut dans cette proposition : regroupe les changements");
  ctx.seen.add(id);
  const patch = parseEnergyPatch(raw, path, ctx.newId);
  if (patch.intervals && t.session_kind === "specifique") {
    fail(`${path}.intervals`, "séance spécifique (HYROX) : ses étapes se modifient dans l'éditeur d'Agon");
  }
  return { op: "update_energy_session", energy_session_id: id, name: t.name, patch };
}

// ─────────────────────────────── Application ────────────────────────────────

/** Colonnes remises par l'annulation. */
const EDIT_COLUMNS = [
  "name", "notes", "session_kind", "modality", "structure_type", "format", "intervals", "total_duration_s", "total_distance_m",
] as const;
const SELECT = `id, athlete_id, ${EDIT_COLUMNS.join(", ")}`;

function fields(r: Row): Row {
  const out: Row = {};
  for (const c of EDIT_COLUMNS) out[c] = r[c] ?? null;
  return out;
}

async function touchedOrShared(db: Db, athleteId: string, id: string): Promise<{ touched: boolean; shared: boolean }> {
  const rows = check<Row[]>(
    await db.from("energy_session_assignments").select("athlete_id, status, block_logs, rpe_score").eq("energy_session_id", id),
    "energy_session_assignments",
  );
  return { touched: rows.some(assignmentTouched), shared: rows.some((r) => r.athlete_id !== athleteId) };
}

export async function applyEnergyEdit(db: Db, athleteId: string, op: EnergyEditOp, journal: UndoStep[]): Promise<void> {
  const cur = check<Row | null>(
    await db.from("energy_sessions").select(SELECT).eq("id", op.energy_session_id).eq("athlete_id", athleteId).maybeSingle(),
    "energy_sessions",
  );
  if (!cur) throw new ApplyConflict(`la séance énergétique « ${op.name} » n'existe plus`);
  const st = await touchedOrShared(db, athleteId, op.energy_session_id);
  if (st.touched) throw new ApplyConflict(`« ${op.name} » a été réalisée, commencée ou notée depuis : elle ne change plus`);
  if (st.shared) throw new ApplyConflict(`« ${op.name} » est programmée chez un autre athlète : elle ne change pas`);

  const p = op.patch;
  const patch: Row = {};
  if (p.name !== undefined) patch.name = p.name;
  if (p.notes !== undefined) patch.notes = p.notes;
  if (p.session_kind !== undefined) patch.session_kind = p.session_kind;
  if (p.modality !== undefined) patch.modality = p.modality;
  if (p.structure_type !== undefined) patch.structure_type = p.structure_type;
  if (p.intervals !== undefined) {
    const t = energyTotals(p.intervals);
    patch.intervals = p.intervals;
    // Les étapes remplacent un éventuel format classique (blocs).
    patch.format = "wod";
    patch.total_duration_s = t.durationS;
    patch.total_distance_m = t.distanceM;
  }
  const row = check<Row>(
    await db.from("energy_sessions").update({ ...patch, updated_at: new Date().toISOString() })
      .eq("id", op.energy_session_id).eq("athlete_id", athleteId).select(SELECT).single(),
    "energy_sessions",
  );
  journal.push({ t: "energy_session_fields", id: op.energy_session_id, before: fields(cur), after_hash: await hashJson(fields(row)) });
}

// ─────────────────────────────── Annulation ─────────────────────────────────

export function parseEnergyFieldsStep(o: Row): Extract<UndoStep, { t: "energy_session_fields" }> | null {
  if (typeof o.id !== "string" || typeof o.after_hash !== "string" || !o.before || typeof o.before !== "object") return null;
  return { t: "energy_session_fields", id: o.id, before: fields(o.before as Row), after_hash: o.after_hash };
}

/** Remet la séance ; renvoie 1 si elle reste telle quelle (changée ou faite depuis). */
export async function undoEnergyEdit(db: Db, athleteId: string, s: Extract<UndoStep, { t: "energy_session_fields" }>): Promise<number> {
  const cur = check<Row | null>(
    await db.from("energy_sessions").select(SELECT).eq("id", s.id).eq("athlete_id", athleteId).maybeSingle(),
    "energy_sessions",
  );
  if (!cur) return 0;
  if ((await hashJson(fields(cur))) !== s.after_hash) return 1;
  if ((await touchedOrShared(db, athleteId, s.id)).touched) return 1;
  check(
    await db.from("energy_sessions").update({ ...fields(s.before), updated_at: new Date().toISOString() })
      .eq("id", s.id).eq("athlete_id", athleteId),
    "energy_sessions",
  );
  return 0;
}

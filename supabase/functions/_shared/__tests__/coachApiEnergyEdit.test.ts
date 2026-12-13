/**
 * Séances énergétiques par l'assistant IA : sport déduit de l'équipement,
 * alias « autre_cardio », et modification d'une séance posée
 * (`update_energy_session`, dans un plan).
 *
 * Ce qui est vérifié :
 *  - une séance home trainer (étapes vélo) part en vélo sur la montre ;
 *  - on ne modifie qu'une séance propre à l'athlète, jamais une séance de la
 *    bibliothèque ni une séance réalisée, commencée ou notée ;
 *  - appliquer puis annuler remet la séance exactement comme avant ;
 *  - l'annulation ne défait pas une séance changée ou faite depuis.
 */
import { describe, expect, it } from "vitest";
import { applyDraft, parseUndo, undoSteps } from "../coachApiApply";
import { type DraftOp, type EnergyEditTarget, validateDraft } from "../coachApiOps";
import { emptyPlanState } from "../coachApiPlan";
import { energySport } from "../garminTraining/translate";
import { fakeDb, type Row } from "./fakeDb";

const A = "athlete-1";
const COACH = "coach-1";
const TODAY = "2026-12-13";

const work = (equipment?: string) => ({
  type: "interval", role: "work", duration: { kind: "time", value: 600 }, ...(equipment ? { equipment } : {}),
});

function createOne(extra: Record<string, unknown>, intervals: unknown[]) {
  let k = 0;
  const r = validateDraft({
    kind: "semaine", title: "HT", ops: [{ op: "create_energy_session", ref: "v", name: "Home trainer", session_kind: "seuil", ...extra, intervals }],
  }, { prog: [], newId: () => `c${++k}`, today: TODAY, energy: new Map() });
  if (!r.ok) throw new Error(r.error);
  const op = r.value.ops[0];
  if (op.op !== "create_energy_session") throw new Error("op");
  return op.energy;
}

describe("create_energy_session — sport", () => {
  it("étapes toutes en vélo (ou BikeErg) : vélo, et la montre part en cyclisme", () => {
    const e = createOne({}, [work("velo"), { type: "group", repeat: 3, children: [work("bikeerg"), work()] }]);
    expect(e.modality).toBe("velo");
    expect(energySport({ session_kind: e.session_kind, modality: e.modality })).toBe("CYCLING");
  });

  it("étapes rameur : rameur", () => {
    expect(createOne({}, [work("rameur")]).modality).toBe("rameur");
  });

  it("équipements mêlés ou aucun : pas de sport (course), comme avant", () => {
    expect(createOne({}, [work("velo"), work("course")]).modality).toBeNull();
    expect(createOne({}, [work()]).modality).toBeNull();
  });

  it("le sport donné l'emporte sur l'équipement ; « autre_cardio » = autre", () => {
    expect(createOne({ modality: "course" }, [work("velo")]).modality).toBe("course");
    expect(createOne({ modality: "autre_cardio" }, [work()]).modality).toBe("autre");
  });
});

// ── update_energy_session ───────────────────────────────────────────────────

const E1 = "11111111-1111-4111-8111-111111111111";

function session(over: Row = {}): Row {
  return {
    id: E1, athlete_id: A, created_by: COACH, name: "Footing", session_kind: "footing", modality: null,
    structure_type: "continu", format: "wod", notes: null,
    intervals: [{ type: "interval", id: "i1", role: "work", duration: { kind: "time", value: 2400 }, target: { kind: "none" } }],
    total_duration_s: 2400, total_distance_m: 0, ...over,
  };
}

function world(over: Row = {}, assignments: Row[] = []): Record<string, Row[]> {
  return {
    energy_sessions: [session(over)],
    energy_session_assignments: [
      { id: "a1", athlete_id: A, coach_id: COACH, energy_session_id: E1, scheduled_date: "2026-12-16", status: "planned", block_logs: null, rpe_score: null },
      ...assignments,
    ],
  };
}

function target(over: Partial<EnergyEditTarget> = {}): Map<string, EnergyEditTarget> {
  return new Map([[E1, { name: "Footing", athlete_id: A, session_kind: "footing", shared: false, touched: false, ...over }]]);
}

function validate(ops: unknown[], targets = target()) {
  let n = 0;
  return validateDraft({ kind: "plan", title: "Modif", ops }, {
    prog: [], newId: () => `u${++n}`, today: TODAY, energy: new Map(), library: new Map(), plan: emptyPlanState(),
    athleteId: A, energyEdit: targets,
  });
}

function ok(ops: unknown[], targets?: Map<string, EnergyEditTarget>): DraftOp[] {
  const r = validate(ops, targets);
  if (!r.ok) throw new Error(r.error);
  return r.value.ops;
}

function err(ops: unknown[], targets?: Map<string, EnergyEditTarget>): string {
  const r = validate(ops, targets);
  if (r.ok) throw new Error("devait être refusé");
  return r.error;
}

const bikeIntervals = [
  { type: "interval", role: "warmup", duration: { kind: "time", value: 600 }, equipment: "velo" },
  { type: "group", repeat: 3, children: [{ type: "interval", role: "work", duration: { kind: "time", value: 600 }, equipment: "velo", target: { kind: "power_test_pct", test_metric: "FTP", min: 88, max: 93 } }],
    rest_between: { type: "interval", role: "recovery", duration: { kind: "time", value: 300 }, equipment: "velo" } },
];

describe("update_energy_session — validation", () => {
  it("nouvelles étapes vélo : sport vélo et structure fractionnée déduits", () => {
    const [op] = ok([{ op: "update_energy_session", energy_session_id: E1, name: "Sweet spot HT", intervals: bikeIntervals }]);
    if (op.op !== "update_energy_session") throw new Error("op");
    expect(op.patch).toMatchObject({ name: "Sweet spot HT", modality: "velo", structure_type: "fractionne" });
  });

  it("refuse une séance de la bibliothèque, ou programmée chez un autre athlète", () => {
    const op = { op: "update_energy_session", energy_session_id: E1, name: "X" };
    expect(err([op], target({ athlete_id: null }))).toMatch(/bibliothèque.*create_energy_session/);
    expect(err([op], target({ shared: true }))).toMatch(/bibliothèque/);
  });

  it("refuse une séance réalisée, commencée ou notée", () => {
    expect(err([{ op: "update_energy_session", energy_session_id: E1, notes: "x" }], target({ touched: true }))).toMatch(/réalisée, commencée ou notée/);
  });

  it("refuse une séance inconnue, un changement vide, un champ inconnu, une séance spécifique", () => {
    expect(err([{ op: "update_energy_session", energy_session_id: "zzz", name: "X" }])).toMatch(/introuvable/);
    expect(err([{ op: "update_energy_session", energy_session_id: E1 }])).toMatch(/au moins un champ/);
    expect(err([{ op: "update_energy_session", energy_session_id: E1, date: "2026-12-16" }])).toMatch(/date.*champ inconnu/);
    expect(err([{ op: "update_energy_session", energy_session_id: E1, intervals: bikeIntervals }], target({ session_kind: "specifique" })))
      .toMatch(/spécifique/);
  });
});

describe("update_energy_session — appliquer puis annuler", () => {
  it("modifie la séance (totaux recalculés, montre en vélo), puis annuler remet tout", async () => {
    const { db, tables } = fakeDb(world());
    const before = structuredClone(tables.energy_sessions);
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([{ op: "update_energy_session", energy_session_id: E1, name: "Sweet spot HT", notes: "Cadence 90", intervals: bikeIntervals }]),
    });
    const row = tables.energy_sessions[0];
    expect(row).toMatchObject({ name: "Sweet spot HT", notes: "Cadence 90", modality: "velo", structure_type: "fractionne", format: "wod" });
    expect(row.total_duration_s).toBe(600 + 3 * 600 + 2 * 300);
    expect(energySport(row as { session_kind: string; modality: string | null })).toBe("CYCLING");
    // La séance programmée ne bouge pas.
    expect(tables.energy_session_assignments).toHaveLength(1);

    await undoSteps(db, A, COACH, parseUndo(JSON.parse(JSON.stringify(res.undo))));
    const strip = (rows: Row[]) => rows.map(({ updated_at: _u, ...r }) => r);
    expect(strip(tables.energy_sessions)).toEqual(strip(before));
  });

  it("à l'application, une séance faite entre-temps n'est pas modifiée", async () => {
    const ops = ok([{ op: "update_energy_session", energy_session_id: E1, name: "Nouveau nom" }]);
    const { db, tables } = fakeDb(world());
    tables.energy_session_assignments[0].rpe_score = 6;
    await expect(applyDraft({ db, athleteId: A, coachId: COACH, kind: "plan", ops })).rejects.toThrow(/réalisée, commencée ou notée/);
    expect(tables.energy_sessions[0].name).toBe("Footing");
  });

  it("l'annulation laisse une séance commencée depuis, ou modifiée dans l'app", async () => {
    for (const change of [
      (t: Record<string, Row[]>) => { t.energy_session_assignments[0].block_logs = { b1: { done: true } }; },
      (t: Record<string, Row[]>) => { t.energy_sessions[0].name = "Renommée par le coach"; },
    ]) {
      const { db, tables } = fakeDb(world());
      const res = await applyDraft({
        db, athleteId: A, coachId: COACH, kind: "plan",
        ops: ok([{ op: "update_energy_session", energy_session_id: E1, modality: "velo" }]),
      });
      change(tables);
      const report = await undoSteps(db, A, COACH, parseUndo(res.undo));
      expect(report.kept).toBe(1);
      expect(tables.energy_sessions[0].modality).toBe("velo");
    }
  });

  it("un journal trafiqué ne touche pas la séance d'un autre athlète", async () => {
    const { db, tables } = fakeDb({ energy_sessions: [session({ athlete_id: "athlete-2" })], energy_session_assignments: [] });
    const steps = parseUndo([{ t: "energy_session_fields", id: E1, before: { name: "Piraté" }, after_hash: "x" }]);
    await undoSteps(db, A, COACH, steps, true);
    expect(tables.energy_sessions[0].name).toBe("Footing");
  });
});

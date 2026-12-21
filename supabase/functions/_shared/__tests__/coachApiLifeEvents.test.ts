/**
 * Événements de vie de l'athlète (`athlete_life_events`) posés par l'API
 * coach : rdv kiné, indispo, voyage…
 *
 * Ce qui est vérifié :
 *  - titre vide, dates invalides ou à l'envers, id inconnu : refusés ;
 *  - date de fin = date de début par défaut, « indisponible » comme dans l'app ;
 *  - une planification et une semaine les posent ;
 *  - annuler retire ce qui a été créé et remet ce qui a été modifié ou supprimé ;
 *  - un autre athlète n'est jamais touché.
 */
import { describe, expect, it } from "vitest";
import { applyDraft, parseUndo, undoSteps } from "../coachApiApply";
import { type DraftKind, type DraftOp, type ProgSessionShape, validateDraft } from "../coachApiOps";
import { emptyPlanState, type PlanState } from "../coachApiPlan";
import { fakeDb, type Row } from "./fakeDb";

const A = "athlete-1";
const B = "athlete-2";
const COACH = "coach-1";
const TODAY = "2026-12-21"; // un lundi

function world(): Record<string, Row[]> {
  return {
    app_data: [{ athlete_id: A, key: "asp:prog", value: [] }],
    workout_logs: [],
    energy_session_assignments: [],
    athlete_life_events: [
      { id: "V1", athlete_id: A, title: "Kiné", date_start: "2026-12-23", date_end: "2026-12-23", kind: "soin", location: null, unavailable: false, created_at: "t" },
      { id: "V2", athlete_id: A, title: "Ski", date_start: "2027-01-02", date_end: "2027-01-06", kind: "voyage", location: "Alpes", unavailable: true, created_at: "t" },
      { id: "VB", athlete_id: B, title: "Autre athlète", date_start: "2026-12-24", date_end: "2026-12-24", kind: "autre", location: null, unavailable: true, created_at: "t" },
    ],
  };
}

function stateOf(t: Record<string, Row[]>): PlanState {
  return {
    ...emptyPlanState(),
    lifeEvents: (t.athlete_life_events ?? []).filter((e) => e.athlete_id === A)
      .map((e) => ({ id: e.id, title: e.title, date_start: e.date_start, date_end: e.date_end })),
  } as unknown as PlanState;
}

let n = 0;
function validate(ops: unknown[], kind: DraftKind = "plan", t = world()) {
  return validateDraft({ kind, title: "Dispos", ops }, {
    prog: [] as ProgSessionShape[],
    newId: () => `n${++n}`,
    today: TODAY,
    energy: new Map(),
    library: new Map(),
    plan: stateOf(t),
  });
}

function ok(ops: unknown[], kind: DraftKind = "plan"): DraftOp[] {
  const r = validate(ops, kind);
  if (!r.ok) throw new Error(r.error);
  return r.value.ops;
}

function err(ops: unknown[], kind: DraftKind = "plan"): string {
  const r = validate(ops, kind);
  if (r.ok) throw new Error("accepté à tort");
  return r.error;
}

function snap(t: Record<string, Row[]>) {
  const out: Record<string, Row[]> = {};
  for (const [k, rows] of Object.entries(t)) {
    out[k] = [...rows].map(({ updated_at: _u, ...r }) => r)
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return out;
}

async function roundTrip(ops: DraftOp[], kind: DraftKind = "plan") {
  const { db, tables } = fakeDb(world());
  const before = snap(structuredClone(tables));
  const res = await applyDraft({ db, athleteId: A, coachId: COACH, kind, ops, today: TODAY });
  const after = structuredClone(tables);
  await undoSteps(db, A, COACH, parseUndo(JSON.parse(JSON.stringify(res.undo))));
  return { tables, before, after };
}

describe("événements de vie — validation", () => {
  it("date de fin = date de début par défaut ; indisponible selon le type", () => {
    const [op] = ok([{ op: "create_life_event", title: "Rdv kiné", date_start: "2026-12-29", kind: "soin" }]);
    expect(op).toMatchObject({
      op: "create_life_event",
      row: { title: "Rdv kiné", date_start: "2026-12-29", date_end: "2026-12-29", kind: "soin", unavailable: false, location: null },
    });
    const [indispo] = ok([{ op: "create_life_event", title: "Indispo", date_start: "2026-12-24", date_end: "2026-12-26" }]);
    expect(indispo).toMatchObject({ row: { kind: "autre", unavailable: true, date_end: "2026-12-26" } });
  });

  it("refusé : titre vide, date invalide, fin avant début, champ inconnu, type inconnu", () => {
    expect(err([{ op: "create_life_event", title: "  ", date_start: "2026-12-29" }])).toMatch(/title/);
    expect(err([{ op: "create_life_event", title: "X", date_start: "29/12/2026" }])).toMatch(/date_start/);
    expect(err([{ op: "create_life_event", title: "X", date_start: "2026-12-29", date_end: "2026-12-28" }])).toMatch(/fin avant/);
    expect(err([{ op: "create_life_event", title: "X", date_start: "2026-12-29", couleur: "red" }])).toMatch(/couleur/);
    expect(err([{ op: "create_life_event", title: "X", date_start: "2026-12-29", kind: "match" }])).toMatch(/kind/);
    expect(err([{ op: "create_life_event", title: "X", date_start: "2026-12-29", unavailable: "oui" }])).toMatch(/unavailable/);
  });

  it("modifier / supprimer : id de l'athlète seulement", () => {
    expect(err([{ op: "update_life_event", id: "VB", title: "piraté" }])).toMatch(/introuvable|événement/);
    expect(err([{ op: "delete_life_event", id: "VB" }])).toMatch(/introuvable|événement/);
    expect(err([{ op: "update_life_event", id: "V1" }])).toMatch(/rien à modifier/);
    expect(err([{ op: "update_life_event", id: "V2", date_end: "2027-01-01" }])).toMatch(/fin avant/);
    expect(err([{ op: "delete_life_event", id: "V1" }, { op: "update_life_event", id: "V1", title: "Y" }])).toMatch(/introuvable|événement/);
  });

  it("un événement d'un jour déplacé reste d'un jour", () => {
    const [op] = ok([{ op: "update_life_event", id: "V1", date_start: "2026-12-30" }]);
    expect(op).toMatchObject({ patch: { date_start: "2026-12-30", date_end: "2026-12-30" } });
  });

  it("une semaine accepte aussi les événements de vie", () => {
    const ops = ok([{ op: "create_life_event", title: "Rdv kiné", date_start: "2026-12-29" }, { op: "delete_life_event", id: "V2" }], "semaine");
    expect(ops.map((o) => o.op)).toEqual(["create_life_event", "delete_life_event"]);
  });
});

describe("événements de vie — appliquer puis annuler", () => {
  it("créé : apparaît chez l'athlète, l'annulation le retire", async () => {
    const { after, before, tables } = await roundTrip(ok([
      { op: "create_life_event", title: "Indispo", date_start: "2026-12-24", date_end: "2026-12-26" },
    ]));
    const created = after.athlete_life_events.find((e) => e.title === "Indispo");
    expect(created).toMatchObject({ athlete_id: A, date_start: "2026-12-24", date_end: "2026-12-26", kind: "autre", unavailable: true });
    expect(created).not.toHaveProperty("coach_id");
    expect(snap(tables)).toEqual(before);
  });

  it("modifié puis supprimé : l'annulation remet tout", async () => {
    const { after, before, tables } = await roundTrip(ok([
      { op: "update_life_event", id: "V1", title: "Ostéo", date_start: "2026-12-28" },
      { op: "delete_life_event", id: "V2" },
    ]));
    expect(after.athlete_life_events.find((e) => e.id === "V1")).toMatchObject({ title: "Ostéo", date_start: "2026-12-28", date_end: "2026-12-28" });
    expect(after.athlete_life_events.find((e) => e.id === "V2")).toBeUndefined();
    expect(snap(tables)).toEqual(before);
  });

  it("dans une semaine aussi", async () => {
    const { after, before, tables } = await roundTrip(ok([
      { op: "create_life_event", title: "Rdv kiné", date_start: "2026-12-29", kind: "soin" },
      { op: "delete_life_event", id: "V1" },
    ], "semaine"), "semaine");
    expect(after.athlete_life_events.map((e) => e.title).sort()).toEqual(["Autre athlète", "Rdv kiné", "Ski"]);
    expect(snap(tables)).toEqual(before);
  });

  it("supprimé entre-temps : l'application est refusée", async () => {
    const ops = ok([{ op: "update_life_event", id: "V1", title: "Ostéo" }]);
    const { db, tables } = fakeDb(world());
    tables.athlete_life_events = tables.athlete_life_events.filter((e) => e.id !== "V1");
    await expect(applyDraft({ db, athleteId: A, coachId: COACH, kind: "plan", ops, today: TODAY })).rejects.toThrow(/n'existe plus/);
  });

  it("un journal trafiqué ne touche pas un autre athlète", async () => {
    const { db, tables } = fakeDb(world());
    await undoSteps(db, A, COACH, parseUndo([
      { t: "inserted", table: "athlete_life_events", ids: ["VB"] },
      { t: "updated", table: "athlete_life_events", rows: [{ id: "VB", title: "piraté" }] },
    ]));
    expect(tables.athlete_life_events.find((e) => e.id === "VB")).toMatchObject({ athlete_id: B, title: "Autre athlète" });
  });
});

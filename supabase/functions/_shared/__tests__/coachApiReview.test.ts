/**
 * Bilan de la semaine par l'assistant IA d'un coach (`set_week_review`,
 * `validate_week_review`, dans un plan).
 *
 * Ce qui est vérifié :
 *  - mêmes effets que l'app : le retour remet à zéro la réaction de
 *    l'athlète, valider ne touche que la validation (et crée la ligne vide) ;
 *  - semaine = un lundi, en cours ou passée ;
 *  - annuler remet exactement l'état d'avant (ligne créée → supprimée) ;
 *  - un changement fait depuis dans l'app n'est pas écrasé par l'annulation.
 */
import { describe, expect, it } from "vitest";
import { applyDraft, parseUndo, undoSteps } from "../coachApiApply";
import { type DraftOp, validateDraft } from "../coachApiOps";
import { emptyPlanState } from "../coachApiPlan";
import { fakeDb, type Row } from "./fakeDb";

const A = "athlete-1";
const COACH = "coach-1";
const TODAY = "2026-12-13"; // un dimanche : semaine en cours = lundi 7

function validate(ops: unknown[]) {
  let n = 0;
  return validateDraft({ kind: "plan", title: "Bilan", ops }, {
    prog: [], newId: () => `n${++n}`, today: TODAY, energy: new Map(), library: new Map(), plan: emptyPlanState(), athleteId: A,
  });
}

function ok(ops: unknown[]): DraftOp[] {
  const r = validate(ops);
  if (!r.ok) throw new Error(r.error);
  return r.value.ops;
}

function err(ops: unknown[]): string {
  const r = validate(ops);
  if (r.ok) throw new Error("devait être refusé");
  return r.error;
}

const existing = (): Row => ({
  id: "R1", athlete_id: A, coach_id: COACH, week_start: "2026-11-30", comment: "Bonne semaine",
  athlete_reaction: "fire", reacted_at: "2026-12-01T08:00:00Z", validated_at: null, validated_by: null,
});

describe("bilan de la semaine — validation", () => {
  it("accepte la semaine en cours et une semaine passée", () => {
    const ops = ok([
      { op: "set_week_review", semaine_du: "2026-12-07", texte: "  Belle régularité  " },
      { op: "validate_week_review", semaine_du: "2026-11-30" },
    ]);
    expect(ops).toEqual([
      { op: "set_week_review", week_start: "2026-12-07", texte: "Belle régularité" },
      { op: "validate_week_review", week_start: "2026-11-30", validated: true },
    ]);
  });

  it("refuse un jour qui n'est pas un lundi, en donnant le bon lundi", () => {
    expect(err([{ op: "validate_week_review", semaine_du: "2026-12-09" }])).toMatch(/semaine_du.*lundi.*2026-12-07/);
  });

  it("refuse une semaine pas commencée", () => {
    expect(err([{ op: "set_week_review", semaine_du: "2026-12-14", texte: "x" }])).toMatch(/pas encore commencée/);
  });

  it("refuse un retour vide, un champ inconnu, deux retours pour la même semaine", () => {
    expect(err([{ op: "set_week_review", semaine_du: "2026-12-07", texte: "  " }])).toMatch(/texte.*vide/);
    expect(err([{ op: "set_week_review", semaine_du: "2026-12-07", texte: "x", note: "y" }])).toMatch(/note.*champ inconnu/);
    expect(err([
      { op: "set_week_review", semaine_du: "2026-12-07", texte: "a" },
      { op: "set_week_review", semaine_du: "2026-12-07", texte: "b" },
    ])).toMatch(/un seul retour/);
  });

  it("n'existe que dans un plan", () => {
    const r = validateDraft({ kind: "semaine", title: "S", ops: [{ op: "set_week_review", semaine_du: "2026-12-07", texte: "x" }] }, {
      prog: [], newId: () => "x", today: TODAY, energy: new Map(),
    });
    expect(r.ok).toBe(false);
  });
});

describe("bilan de la semaine — appliquer puis annuler", () => {
  it("retour sur une semaine qui en avait un : réaction remise à zéro, puis tout revient", async () => {
    const { db, tables } = fakeDb({ weekly_retours: [existing()] });
    const before = structuredClone(tables.weekly_retours);
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([{ op: "set_week_review", semaine_du: "2026-11-30", texte: "Charge bien tenue, on monte" }]),
    });
    expect(tables.weekly_retours).toHaveLength(1);
    expect(tables.weekly_retours[0]).toMatchObject({ comment: "Charge bien tenue, on monte", athlete_reaction: null, reacted_at: null });

    await undoSteps(db, A, COACH, parseUndo(JSON.parse(JSON.stringify(res.undo))));
    const strip = (rows: Row[]) => rows.map(({ updated_at: _u, ...r }) => r);
    expect(strip(tables.weekly_retours)).toEqual(strip(before));
  });

  it("valider sans retour crée la ligne au commentaire vide ; annuler la supprime", async () => {
    const { db, tables } = fakeDb({ weekly_retours: [] });
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([{ op: "validate_week_review", semaine_du: "2026-12-07" }]),
    });
    expect(tables.weekly_retours).toHaveLength(1);
    expect(tables.weekly_retours[0]).toMatchObject({ athlete_id: A, coach_id: COACH, week_start: "2026-12-07", validated_by: COACH });
    expect(typeof tables.weekly_retours[0].validated_at).toBe("string");
    expect(tables.weekly_retours[0].comment ?? "").toBe("");

    await undoSteps(db, A, COACH, parseUndo(res.undo));
    expect(tables.weekly_retours).toEqual([]);
  });

  it("retour + validation d'une semaine sans ligne : une seule ligne, et annuler ne laisse rien", async () => {
    const { db, tables } = fakeDb({ weekly_retours: [] });
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([
        { op: "set_week_review", semaine_du: "2026-12-07", texte: "RAS" },
        { op: "validate_week_review", semaine_du: "2026-12-07" },
      ]),
    });
    expect(tables.weekly_retours).toHaveLength(1);
    expect(tables.weekly_retours[0]).toMatchObject({ comment: "RAS", validated_by: COACH });
    await undoSteps(db, A, COACH, parseUndo(res.undo));
    expect(tables.weekly_retours).toEqual([]);
  });

  it("dé-valider une semaine validée, puis annuler : elle redevient validée", async () => {
    const row = { ...existing(), validated_at: "2026-12-07T09:00:00Z", validated_by: COACH };
    const { db, tables } = fakeDb({ weekly_retours: [row] });
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([{ op: "validate_week_review", semaine_du: "2026-11-30", valide: false }]),
    });
    expect(tables.weekly_retours[0]).toMatchObject({ validated_at: null, validated_by: null, comment: "Bonne semaine" });
    await undoSteps(db, A, COACH, parseUndo(res.undo));
    expect(tables.weekly_retours[0]).toMatchObject({ validated_at: "2026-12-07T09:00:00Z", validated_by: COACH });
  });

  it("un retour réécrit depuis dans l'app reste ; la validation, elle, revient", async () => {
    const { db, tables } = fakeDb({ weekly_retours: [existing()] });
    const res = await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([
        { op: "set_week_review", semaine_du: "2026-11-30", texte: "Version assistant" },
        { op: "validate_week_review", semaine_du: "2026-11-30" },
      ]),
    });
    tables.weekly_retours[0].comment = "Version du coach";
    const report = await undoSteps(db, A, COACH, parseUndo(res.undo));
    expect(report.kept).toBe(1);
    expect(tables.weekly_retours[0]).toMatchObject({ comment: "Version du coach", validated_at: null, validated_by: null });
  });

  it("n'écrit que chez l'athlète de la proposition", async () => {
    const other = { ...existing(), id: "R2", athlete_id: "athlete-2", week_start: "2026-12-07" };
    const { db, tables } = fakeDb({ weekly_retours: [other] });
    await applyDraft({
      db, athleteId: A, coachId: COACH, kind: "plan",
      ops: ok([{ op: "set_week_review", semaine_du: "2026-12-07", texte: "Pour A" }]),
    });
    expect(tables.weekly_retours.find((r) => r.id === "R2")).toEqual(other);
    expect(tables.weekly_retours.filter((r) => r.athlete_id === A)).toHaveLength(1);
  });
});

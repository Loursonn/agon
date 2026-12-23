import { describe, expect, it } from "vitest";
import {
  criterionField, criterionFromText, energyCriterion, isUnconfirmed, parsePlannedFields, parsePrescribedWorkout,
  readsFrozen, sameContent, withCriterionField, workoutCriterion,
} from "../sessionEntry";
import { CANCEL_REASON_LABEL, CANCEL_REASONS, EXCUSING_REASONS, sessionVerdict, workoutFacts } from "../sessionState";

describe("critère « Séance validée si »", () => {
  it("lit la phrase dans la consigne, jusqu'à la fin de la ligne", () => {
    expect(criterionFromText("Échauffement\n✅ Séance validée si : 100 kg × 5 propres\nRetour au calme")).toBe("100 kg × 5 propres");
    expect(criterionFromText("<p>Séance validee si 4:10 tenu</p><p>suite</p>")).toBe("4:10 tenu");
    expect(criterionFromText("Séance validée")).toBeNull();
    expect(criterionFromText("Séance validée si :   ")).toBeNull();
    expect(criterionFromText(null)).toBeNull();
  });
  it("le champ passe devant la consigne, par occurrence jusqu'à la suivante", () => {
    const blocs = [{ instructions: "Séance validée si : consigne" }];
    expect(workoutCriterion({ success_criterion: { "2": "110 kg" }, blocs }, 1)).toBe("consigne");
    expect(workoutCriterion({ success_criterion: { "2": "110 kg" }, blocs }, 4)).toBe("110 kg");
    expect(workoutCriterion({ success_criterion: "  ", blocs }, 1)).toBe("consigne");
    expect(criterionField({ "1": "a", "3": "" }, 3)).toBeNull();
    expect(workoutCriterion(null, 1)).toBeNull();
  });
  it("cherche dans les blocs d'une séance d'endurance et spécifique", () => {
    expect(energyCriterion({ notes: "", intervals: [{ type: "group", children: [{ notes: "Séance validée si : allure tenue" }] }] })).toBe("allure tenue");
    expect(energyCriterion({ success_criterion: "tout fait", notes: "Séance validée si : non" })).toBe("tout fait");
  });
});

describe("valeurs prévues et prévu figé", () => {
  it("null = on ne sait pas, [] = tout est confirmé", () => {
    expect(parsePlannedFields(null)).toBeNull();
    expect(parsePlannedFields(["sport", "autre", "duree"])).toEqual(["duree", "sport"]);
    expect(isUnconfirmed(null, "duree")).toBe(false);
    expect(isUnconfirmed(["duree"], "duree")).toBe(true);
  });
  it("prévu figé lu pour une séance faite ou passée seulement", () => {
    expect(readsFrozen("completed", "2026-12-23", "2026-12-23")).toBe(true);
    expect(readsFrozen("planned", "2026-12-23", "2026-12-23")).toBe(false);
    expect(readsFrozen("missed", "2026-12-22", "2026-12-23")).toBe(true);
    expect(parsePrescribedWorkout({ v: 1, blocs: null })?.blocs).toBeNull();
    expect(parsePrescribedWorkout("x")).toBeNull();
  });
  it("compare sans tenir compte de l'ordre des clés ni des vides", () => {
    expect(sameContent({ a: 1, b: null }, { a: "1" })).toBe(true);
    expect(sameContent([{ a: 1 }], [{ a: 2 }])).toBe(false);
    expect(sameContent([1], [1, 2])).toBe(false);
  });
});

describe("raisons et réponse du bilan : la règle d'état ne change pas", () => {
  const row = (o: object) => workoutFacts({ scheduled_date: "2026-12-18", status: "planned", sets_total: 0, sets_done: 0, has_entries: false, ...o });
  const ctx = { today: "2026-12-23" };
  it("neuf raisons, trois excusent", () => {
    expect(CANCEL_REASONS.map((r) => CANCEL_REASON_LABEL[r])).toEqual(
      ["Temps", "Fatigue", "Douleur", "Blessure", "Maladie", "Matériel", "Motivation", "Imprévu", "Autre"]);
    expect([...EXCUSING_REASONS].sort()).toEqual(["blessure", "douleur", "maladie"]);
    const v = sessionVerdict(row({ status: "skipped", cancel_kind: "athlete", cancel_reason: "fatigue" }), ctx);
    expect([v.state, v.due, v.done]).toEqual(["cancelled", true, false]);
    expect(sessionVerdict(row({ status: "skipped", cancel_kind: "athlete", cancel_reason: "maladie" }), ctx).due).toBe(false);
  });
  it("« Faite » dans le bilan compte comme faite", () => {
    const f = row({ status: "completed", validation_source: "review" });
    expect(f.validation).toBe("review");
    expect(sessionVerdict(f, ctx)).toMatchObject({ state: "done", due: true, done: true });
  });
});

describe("écrire le critère d'une occurrence", () => {
  it("vaut jusqu'à la suivante, sans toucher aux précédentes", () => {
    const f = withCriterionField("100 kg", 3, " 105 kg ");
    expect(f).toEqual({ "1": "100 kg", "3": "105 kg" });
    expect([1, 2, 3, 4].map((n) => criterionField(f, n))).toEqual(["100 kg", "100 kg", "105 kg", "105 kg"]);
  });
  it("effacer : plus de critère à partir de là ; tout vide = pas de champ", () => {
    expect(criterionField(withCriterionField({ "1": "100 kg" }, 2, ""), 2)).toBeNull();
    expect(withCriterionField(undefined, 2, " ")).toBeUndefined();
    expect(withCriterionField({ "1": "100 kg" }, null, "110 kg")).toBe("110 kg");
  });
});

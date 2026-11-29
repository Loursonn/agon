import { describe, expect, it } from "vitest";
import { energyComment, withEnergyComment } from "../energyComment";

const log = (comment: string | null) =>
  JSON.stringify({ __type: "step_log_v1", steps: { a: { done: true } }, session_comment: comment });

describe("energyComment", () => {
  it("lit le texte libre", () => {
    expect(energyComment("  Jambes lourdes  ")).toBe("Jambes lourdes");
  });
  it("vide ou absent → null", () => {
    expect(energyComment(null)).toBeNull();
    expect(energyComment("   ")).toBeNull();
  });
  it("journal d'étapes : seulement son commentaire", () => {
    expect(energyComment(log("Bien passé"))).toBe("Bien passé");
    expect(energyComment(log(null))).toBeNull();
  });
  it("JSON inconnu : rien à montrer", () => {
    expect(energyComment('{"x":1}')).toBeNull();
  });
  it("texte qui commence par une accolade mais n'est pas du JSON", () => {
    expect(energyComment("{ressenti} top")).toBe("{ressenti} top");
  });
});

describe("withEnergyComment", () => {
  it("texte libre remplacé", () => {
    expect(withEnergyComment("ancien", " nouveau ")).toBe("nouveau");
    expect(withEnergyComment("ancien", "  ")).toBeNull();
    expect(withEnergyComment(null, "premier")).toBe("premier");
  });
  it("journal gardé, commentaire remplacé", () => {
    const out = withEnergyComment(log("avant"), "après");
    const parsed = JSON.parse(out!);
    expect(parsed.steps).toEqual({ a: { done: true } });
    expect(parsed.session_comment).toBe("après");
    expect(JSON.parse(withEnergyComment(log("avant"), null)!).session_comment).toBeNull();
  });
});

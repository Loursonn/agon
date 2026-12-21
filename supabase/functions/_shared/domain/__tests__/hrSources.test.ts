import { describe, expect, it } from "vitest";
import { referenceOrigin, resolveHrValue, type HrCandidate } from "../hrSources";

const ref = (value: number, origin: HrCandidate["origin"] = "coach"): HrCandidate => ({ store: "reference", origin, value });
const watch = (value: number): HrCandidate => ({ store: "watch", origin: "watch", value });
const vc = (value: number): HrCandidate => ({ store: "test_vc_proposal", origin: "test_vc", value });
const model = (value: number): HrCandidate => ({ store: "zone_model", origin: "coach", value });

describe("resolveHrValue", () => {
  it("FC max : la référence l'emporte, le test VC n'est qu'une proposition", () => {
    const r = resolveHrValue("fcmax", [vc(192), ref(188)]);
    expect(r.used).toMatchObject({ value: 188, origin: "coach", status: "used" });
    expect(r.others).toEqual([expect.objectContaining({ value: 192, status: "proposal" })]);
  });
  it("FC max sans référence : rien n'est utilisé, le test VC est proposé", () => {
    const r = resolveHrValue("fcmax", [vc(192)]);
    expect(r.used).toBeNull();
    expect(r.others[0]).toMatchObject({ value: 192, status: "proposal" });
  });
  it("FC repos : la montre passe avant la saisie", () => {
    const r = resolveHrValue("fcrep", [ref(50), watch(46)]);
    expect(r.used).toMatchObject({ value: 46, origin: "watch" });
    expect(r.others[0]).toMatchObject({ value: 50, status: "overridden" });
  });
  it("FC repos sans montre : la saisie", () => {
    expect(resolveHrValue("fcrep", [ref(50), null]).used?.value).toBe(50);
  });
  it("SV1 : le modèle 3 zones avant la référence", () => {
    const r = resolveHrValue("sv1", [ref(150), model(152)]);
    expect(r.used).toMatchObject({ value: 152, store: "zone_model" });
    expect(r.others[0].status).toBe("overridden");
  });
  it("valeurs absentes ou nulles ignorées", () => {
    expect(resolveHrValue("sv2", [null, undefined, ref(0)])).toEqual({ used: null, others: [] });
  });
});

describe("referenceOrigin", () => {
  it("profil VC, test, athlète, coach", () => {
    expect(referenceOrigin({ notes: "profil VC", createdBy: "c" }, "a")).toBe("test_vc");
    expect(referenceOrigin({ testSessionId: "t" }, "a")).toBe("test");
    expect(referenceOrigin({ createdBy: "a" }, "a")).toBe("athlete");
    expect(referenceOrigin({ createdBy: "c" }, "a")).toBe("coach");
    expect(referenceOrigin({}, "a")).toBe("reference");
  });
});

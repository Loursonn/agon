import type { SessionBlock } from "@/types/specific";
import { describe, expect, it } from "vitest";
import { blocksToSend, classiqueBlockLogs, confirmAll, declaredPayload, plannedValues, stepKm, visibleUnconfirmed, withDuration, withKm, withSport } from "../declaredValues";

const run = { total_duration_s: 3600, total_distance_m: 12000, modality: "course", session_kind: "seuil" };

describe("valeurs déclarées d'une séance d'endurance", () => {
  it("préremplies avec le prévu, toutes non confirmées, et la marque part à l'envoi", () => {
    const v = plannedValues(run);
    expect(v).toEqual({ duration: "60", runDist: { activity: "course", km: "12" }, unconfirmed: ["duree", "distance", "sport"] });
    expect(declaredPayload(v)).toEqual({ actual_duration_min: 60, activity_type: "course", distance_km: 12, planned_fields: ["duree", "distance", "sport"] });
  });
  it("changer une valeur la confirme, « C'est bien ça » confirme tout", () => {
    let v = withDuration(plannedValues(run), "64");
    expect(v.unconfirmed).toEqual(["distance", "sport"]);
    v = withKm(v, "12,4");
    expect(declaredPayload(v)).toMatchObject({ distance_km: 12.4, planned_fields: ["sport"] });
    expect(declaredPayload(confirmAll(v)).planned_fields).toEqual([]);
  });
  it("autre sport que la course : pas de distance, donc pas de marque de distance", () => {
    expect(plannedValues({ ...run, modality: "velo" })).toMatchObject({ runDist: { activity: "velo", km: "" }, unconfirmed: ["duree", "sport"] });
    const v = withSport(plannedValues(run), "velo");
    expect(visibleUnconfirmed(v)).toEqual(["duree"]);
    expect(declaredPayload(v)).toMatchObject({ distance_km: null, planned_fields: ["duree"] });
  });
  it("sans prévu : vide, jamais 0 ; spécifique : pas de kilomètres inventés", () => {
    const v = plannedValues({});
    expect(v.duration).toBe("");
    expect(declaredPayload(v)).toMatchObject({ actual_duration_min: undefined, distance_km: null, planned_fields: ["sport"] });
    expect(plannedValues({ ...run, session_kind: "specifique" }).runDist.km).toBe("");
  });
  it("pas de la distance et blocs envoyés", () => {
    expect([stepKm("12", 0.5), stepKm("0,3", -0.5), stepKm("", 0.5)]).toEqual(["12,5", "", "0,5"]);
    expect(blocksToSend({ a: { done: false, note: "" }, b: { done: false, note: "mollet" } })).toEqual({ b: { done: false, note: "mollet" } });
    const some = { a: { done: true }, b: { done: false } };
    expect(blocksToSend(some)).toBe(some);
  });
  it("format classique : un bloc sans élément n'est jamais « fait » d'office", () => {
    const blocks = [
      { id: "a", title: "Sled", items: [{ id: "a1" }, { id: "a2" }] },
      { id: "b", title: "Consigne", items: [] },
      { id: "w", kind: "wod", steps: [] },
    ] as unknown as SessionBlock[];
    expect(classiqueBlockLogs(blocks, {}, new Set())).toEqual({});
    expect(classiqueBlockLogs(blocks, { a1: true }, new Set(["w"]))).toEqual({ a: { done: false }, w: { done: true } });
    expect(classiqueBlockLogs(blocks, { a1: true, a2: true }, new Set())).toEqual({ a: { done: true }, w: { done: false } });
  });
});

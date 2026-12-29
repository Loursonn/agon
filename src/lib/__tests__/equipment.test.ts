import { expect, it } from "vitest";
import { EQUIPMENT, equipmentSummary, OTHER_EQUIPMENT } from "../equipment";

it("sépare ce qui manque, ce qu'il a et ce qui n'est pas renseigné", () => {
  const s = equipmentSummary([
    { athlete_id: "a", item: "skierg", has_access: false, note: null },
    { athlete_id: "a", item: "rameur", has_access: true, note: null },
    { athlete_id: "a", item: OTHER_EQUIPMENT, has_access: true, note: "gilet lesté" },
  ]);
  expect(s.missing).toEqual(["SkiErg"]);
  expect(s.has).toEqual(["Rameur"]);
  expect(s.unknown).toHaveLength(EQUIPMENT.length - 2);
  expect(s.other).toBe("gilet lesté");
});

it("clés uniques et acceptées par la base", () => {
  const keys = [...EQUIPMENT.map((e) => e.key), OTHER_EQUIPMENT];
  expect(new Set(keys).size).toBe(keys.length);
  for (const k of keys) expect(k).toMatch(/^[a-z][a-z0-9_]{1,39}$/);
});

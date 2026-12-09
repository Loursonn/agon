import { describe, expect, it } from "vitest";
import type { EnergySessionRow } from "@/types/energy";
import type { SessionBlock } from "@/types/specific";
import { duplicateItem, moveItem, patchItem, payloadFromSession, quickEditMode, removeItem, setWodSteps } from "../quickEdit";

const blocks: SessionBlock[] = [
  { id: "b1", title: "Stations", items: [{ id: "a", name: "Sled push", prescription: "4 x 25 m" }, { id: "c", name: "Wall balls", prescription: "100" }] },
  { id: "w", title: "Finisher", kind: "wod", steps: [] },
];
const session = {
  id: "s", name: "HYROX", session_kind: "specifique", format: "classique", structure_type: "simple",
  intervals: [], classique_structure: { blocks }, notes: "garder", fiches: [{ id: "f" }], is_public: false, is_verified: false,
  created_at: "", updated_at: "", created_by: "coach",
} as unknown as EnergySessionRow;

describe("quickEdit", () => {
  it("détecte une séance HYROX en blocs", () => {
    expect(quickEditMode(session)).toBe("classique");
    expect(quickEditMode({ ...session, format: "wod" })).toBe("wod");
    expect(quickEditMode({ ...session, classique_structure: { blocks: [] } })).toBe("wod");
  });

  it("garde tout le reste de la séance", () => {
    const next = patchItem(blocks, "b1", "a", { prescription: "4 x 50 m" });
    const p = payloadFromSession(session, { blocks: next });
    expect(p).toMatchObject({ name: "HYROX", notes: "garder", fiches: [{ id: "f" }], created_by: "coach", format: "classique" });
    expect(p.classique_structure?.blocks[0]).toMatchObject({ items: [{ prescription: "4 x 50 m" }, { prescription: "100" }] });
    expect(blocks[0]).toMatchObject({ items: [{ prescription: "4 x 25 m" }, { prescription: "100" }] });
  });

  it("duplique, déplace, supprime une station", () => {
    const d = duplicateItem(blocks, "b1", "a", "a2");
    expect((d[0] as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(["a", "a2", "c"]);
    const m = moveItem(d, "b1", "c", -1);
    expect((m[0] as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(["a", "c", "a2"]);
    expect(moveItem(m, "b1", "a", -1)).toEqual(m);
    const r = removeItem(m, "b1", "a2");
    expect((r[0] as { items: { id: string }[] }).items.map((i) => i.id)).toEqual(["a", "c"]);
  });

  it("remplace les étapes d'un bloc WOD seulement", () => {
    const steps = [{ type: "interval", id: "x", role: "work", duration: { kind: "time", value: 60 } }] as never;
    const n = setWodSteps(blocks, "w", steps);
    expect(n[1]).toMatchObject({ steps });
    expect(n[0]).toBe(blocks[0]);
  });
});

import { describe, expect, it } from "vitest";
import { namesInTitle, splitExisting } from "@/lib/calendar";

const A = [{ id: "1", firstName: "Léa" }, { id: "2", firstName: "Lea" }, { id: "3", firstName: "Tom" }, { id: "4", firstName: "" }];

describe("événements existants", () => {
  it("prénom entier, sans accent ni casse ; deux Léa = deux pistes", () => {
    expect(namesInTitle("LEA : PH (ATTENTE)", A).map((a) => a.id)).toEqual(["1", "2"]);
    expect(namesInTitle("Tomate : marché", A)).toEqual([]);
  });
  it("les rendez-vous probables d'abord, rien de perdu", () => {
    const ev = (event_id: string, title: string) => ({ event_id, title, master_id: null, from: "", to: "", count: 1 });
    const r = splitExisting([ev("a", "Dentiste"), ev("b", "Tom : PH (ATTENTE)")], A);
    expect(r.likely.map((e) => e.event_id)).toEqual(["b"]);
    expect(r.others.map((e) => e.event_id)).toEqual(["a"]);
  });
});

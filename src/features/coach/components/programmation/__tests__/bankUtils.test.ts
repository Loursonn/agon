import { describe, it, expect } from "vitest";
import {
  activeProgSessions, isBankSessionHidden, isProgSessionArchived, prepareSession,
  setBankSessionHidden, setProgSessionArchived,
} from "../bankUtils";
import { cloneProgSession } from "@/api/program";
import type { ProgSession } from "../types";

const session = (id: string, o: Partial<ProgSession> = {}): ProgSession => ({
  id, name: `Séance ${id}`, short: id, recurrence: "weekly", multi_semaine: false, blocs: [], ...o,
});

describe("masquer une séance de la banque", () => {
  it("masque seulement la séance visée, puis la réaffiche", () => {
    const bank = [session("a"), session("b")];
    const now = new Date("2026-11-28T10:00:00Z");
    const hidden = setBankSessionHidden(bank, "a", true, now);
    expect(hidden[0].hidden_at).toBe("2026-11-28T10:00:00.000Z");
    expect(isBankSessionHidden(hidden[0])).toBe(true);
    expect(hidden[1]).toBe(bank[1]);
    const shown = setBankSessionHidden(hidden, "a", false);
    expect("hidden_at" in shown[0]).toBe(false);
    expect(isBankSessionHidden(shown[0])).toBe(false);
  });

  it("une copie insérée depuis la banque n'est jamais masquée", () => {
    const copy = prepareSession(session("a", { hidden_at: "2026-11-28T10:00:00.000Z" }));
    expect(copy.id).not.toBe("a");
    expect("hidden_at" in copy).toBe(false);
    expect(prepareSession(session("b", { hidden_at: "x" }), 1).hidden_at).toBeUndefined();
  });
});

describe("archiver une séance du programme", () => {
  it("archive seulement la séance visée, l'exclut des actives, puis la désarchive", () => {
    const prog = [session("a"), session("b")];
    const archived = setProgSessionArchived(prog, "a", true, new Date("2026-11-29T10:00:00Z"));
    expect(archived[0].archived_at).toBe("2026-11-29T10:00:00.000Z");
    expect(isProgSessionArchived(archived[0])).toBe(true);
    expect(archived[1]).toBe(prog[1]);
    expect(activeProgSessions(archived).map((s) => s.id)).toEqual(["b"]);
    const back = setProgSessionArchived(archived, "a", false);
    expect("archived_at" in back[0]).toBe(false);
    expect(activeProgSessions(back).map((s) => s.id)).toEqual(["a", "b"]);
  });

  it("une copie n'est jamais archivée", () => {
    expect("archived_at" in prepareSession(session("a", { archived_at: "x" }))).toBe(false);
    expect("archived_at" in cloneProgSession(session("a", { archived_at: "x" }))).toBe(false);
  });
});

import { describe, it, expect } from "vitest";
import { isBankSessionHidden, prepareSession, setBankSessionHidden } from "../bankUtils";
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

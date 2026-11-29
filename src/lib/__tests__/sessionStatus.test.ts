import { describe, expect, it } from "vitest";
import { sessionDisplayStatus as st, SESSION_STATUS_LABEL, isWatchLinkedState } from "../sessionStatus";

const T = "2026-11-29";

describe("sessionDisplayStatus", () => {
  it("faite : validée, partielle ou montre", () => {
    expect(st({ status: "completed", date: "2026-11-20" }, T)).toBe("done");
    expect(st({ status: "planned", partial: true, date: "2026-11-20" }, T)).toBe("done");
    expect(st({ status: "planned", watch_run: { id: 1 }, date: "2026-11-20" }, T)).toBe("done");
    expect(st({ status: "planned", completed: true, date: "2026-12-01" }, T)).toBe("done");
  });
  it("manquée : date passée non faite, ou missed en base", () => {
    expect(st({ status: "planned", date: "2026-11-28" }, T)).toBe("missed");
    expect(st({ status: "planned", date: "20261128" }, T)).toBe("missed");
    expect(st({ status: "in_progress", date: "2026-11-28" }, T)).toBe("missed");
    expect(st({ status: "missed", date: "2026-12-01" }, T)).toBe("missed");
  });
  it("à faire : aujourd'hui ou à venir", () => {
    expect(st({ status: "planned", date: T }, T)).toBe("todo");
    expect(st({ status: "in_progress", date: T }, T)).toBe("todo");
    expect(st({ status: null, date: "2026-12-03" }, T)).toBe("todo");
    expect(st({ status: "planned" }, T)).toBe("todo");
  });
  it("annulée : skipped / cancelled, même passée", () => {
    expect(st({ status: "skipped", date: "2026-11-01" }, T)).toBe("cancelled");
    expect(st({ status: "cancelled", date: "2026-12-01" }, T)).toBe("cancelled");
  });
  it("passée (neutre) : lecteur qui ne voit pas la montre, jamais « Manquée »", () => {
    expect(st({ status: "planned", date: "2026-11-28", watchHidden: true }, T)).toBe("unknown");
    expect(st({ status: "missed", date: "2026-11-28", watchHidden: true }, T)).toBe("unknown");
    expect(st({ status: "completed", date: "2026-11-28", watchHidden: true }, T)).toBe("done");
    expect(st({ status: "planned", date: T, watchHidden: true }, T)).toBe("todo");
  });
  it("carte planning rattachée à la montre (faite ou à confirmer) = faite", () => {
    expect(isWatchLinkedState("done")).toBe(true);
    expect(isWatchLinkedState("toConfirm")).toBe(true);
    expect(isWatchLinkedState("planned")).toBe(false);
    expect(isWatchLinkedState(undefined)).toBe(false);
  });
  it("libellés", () => {
    expect(Object.values(SESSION_STATUS_LABEL)).toEqual(["À faire", "Faite", "Manquée", "Annulée", "Passée"]);
  });
});

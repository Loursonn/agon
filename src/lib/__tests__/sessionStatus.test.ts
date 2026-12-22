import { describe, expect, it } from "vitest";
import { sessionDisplayStatus as st, sessionStatusText, SESSION_STATUS_LABEL, isWatchLinkedState } from "../sessionStatus";

const T = "2026-11-29";

describe("sessionDisplayStatus", () => {
  it("faite : validée ; en partie sous 80 % des séries prévues", () => {
    expect(st({ status: "completed", date: "2026-11-20" }, T)).toBe("done");
    expect(st({ status: "planned", completed: true, date: "2026-12-01" }, T)).toBe("done");
    expect(st({ status: "completed", date: "2026-11-20", sets_total: 10, sets_done: 5, has_entries: true }, T)).toBe("partial");
    expect(st({ status: "completed", date: "2026-11-20", sets_total: 10, sets_done: 8, has_entries: true }, T)).toBe("done");
  });
  it("à confirmer : commencée jamais validée, ou endurance vue par la montre seule", () => {
    expect(st({ status: "planned", partial: true, date: "2026-11-20" }, T)).toBe("to_confirm");
    expect(st({ kind: "energy", status: "planned", watch_run: { id: 1 }, date: "2026-11-20" }, T)).toBe("to_confirm");
  });
  it("la montre ne change rien en musculation", () => {
    expect(st({ kind: "workout", status: "planned", watch_run: { id: 1 }, date: "2026-11-20" }, T)).toBe("missed");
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
  it("annulée par l'athlète, retirée par le coach, ou déplacée", () => {
    expect(st({ status: "skipped", date: "2026-11-01" }, T)).toBe("cancelled");
    expect(st({ status: "cancelled", date: "2026-12-01" }, T)).toBe("cancelled");
    expect(st({ status: "skipped", date: "2026-11-01", cancel_kind: "coach" }, T)).toBe("removed");
    expect(st({ status: "skipped", date: "2026-11-01", cancel_kind: null }, T)).toBe("removed");
    expect(st({ status: "skipped", date: "2026-11-01", cancel_kind: null, moved_to: "2026-11-03" }, T)).toBe("moved");
  });
  it("passée (neutre) : endurance vue par un lecteur sans la montre", () => {
    expect(st({ kind: "energy", status: "planned", date: "2026-11-28", watchHidden: true }, T)).toBe("unknown");
    expect(st({ kind: "energy", status: "completed", date: "2026-11-28", watchHidden: true }, T)).toBe("done");
    expect(st({ kind: "workout", status: "planned", date: "2026-11-28", watchHidden: true }, T)).toBe("missed");
    expect(st({ kind: "energy", status: "planned", date: T, watchHidden: true }, T)).toBe("todo");
  });
  it("carte planning rattachée à la montre (faite ou à confirmer) = faite", () => {
    expect(isWatchLinkedState("done")).toBe(true);
    expect(isWatchLinkedState("toConfirm")).toBe(true);
    expect(isWatchLinkedState("planned")).toBe(false);
    expect(isWatchLinkedState(undefined)).toBe(false);
  });
  it("annulation avec sa raison", () => {
    expect(sessionStatusText("cancelled", "maladie")).toBe("Annulée · Maladie");
    expect(sessionStatusText("removed", "maladie")).toBe("Retirée");
  });
  it("libellés", () => {
    expect(Object.values(SESSION_STATUS_LABEL)).toEqual(["À faire", "Faite", "Faite en partie", "À confirmer", "Manquée", "Annulée", "Retirée", "Déplacée", "Passée"]);
  });
});

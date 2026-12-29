import { describe, expect, it } from "vitest";
import type { WeekSession } from "@/features/shared/hooks/useActivePlan";
import { isMissedWeekSession, weekSessionStatus } from "../programUtils";

/** Séance telle que gardée hors ligne par une version d'avant le 22/12 : pas de `state`. */
const cached = (status: string, scheduledDate: string, kind: "workout" | "energy" = "workout") =>
  ({ id: "s", sessionName: "Bas", scheduledDate, status, kind }) as unknown as WeekSession;

describe("weekSessionStatus", () => {
  it("sans `state` : statut lu sur la séance, jamais une erreur", () => {
    expect(weekSessionStatus(cached("completed", "2026-12-21"), "2026-12-24")).toBe("done");
    expect(weekSessionStatus(cached("planned", "2026-12-24", "energy"), "2026-12-24")).toBe("todo");
    expect(isMissedWeekSession(cached("planned", "2026-12-21"), "2026-12-24")).toBe(true);
  });
  it("avec `state` : c'est lui qui compte", () => {
    const s = { ...cached("planned", "2026-12-24"), state: { kind: "workout", status: "completed", date: "2026-12-24" } } as WeekSession;
    expect(weekSessionStatus(s, "2026-12-24")).toBe("done");
  });
});

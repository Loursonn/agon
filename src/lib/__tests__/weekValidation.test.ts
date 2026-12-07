import { describe, it, expect } from "vitest";
import { reviewedWeek, weekValidationRows } from "@/lib/weekValidation";

describe("weekValidation", () => {
  it("semaine écoulée = lundi précédent, quel que soit le jour", () => {
    expect(reviewedWeek("2026-12-07")).toBe("2026-11-30"); // lundi
    expect(reviewedWeek("2026-12-13")).toBe("2026-11-30"); // dimanche
    expect(reviewedWeek("2026-12-14")).toBe("2026-12-07");
  });

  it("à valider d'abord, puis par nom ; athlète sans ligne = à valider", () => {
    const rows = weekValidationRows(
      [{ id: "a", name: "Zoé" }, { id: "b", name: "Léa" }, { id: "c", name: "Ali" }],
      [{ athlete_id: "c", validated_at: "2026-12-07T08:00:00Z" }, { athlete_id: "b", validated_at: null }, { athlete_id: "x", validated_at: "t" }],
    );
    expect(rows.map((r) => [r.athleteId, r.validatedAt != null])).toEqual([["b", false], ["a", false], ["c", true]]);
  });
});

import { describe, it, expect } from "vitest";
import { isWeekReviewable, weekOffsetFromToday, latestReviewableWeek, reviewedWeek, stepReviewedWeek, weekRangeLabel, weekValidationRows } from "@/lib/weekValidation";

describe("weekValidation", () => {
  it("bilan possible dès le dimanche de la semaine, jamais avant", () => {
    expect(isWeekReviewable("2026-12-14", "2026-12-14")).toBe(false); // lundi, semaine en cours
    expect(isWeekReviewable("2026-12-14", "2026-12-19")).toBe(false); // samedi
    expect(isWeekReviewable("2026-12-14", "2026-12-20")).toBe(true); // dimanche
    expect(isWeekReviewable("2026-12-09", "2026-12-14")).toBe(true); // lundi, semaine passée (n'importe quel jour de la semaine)
    expect(isWeekReviewable("2026-12-21", "2026-12-14")).toBe(false); // semaine future
    expect(isWeekReviewable("2026-12-30", "2026-12-14")).toBe(false); // semaine future, un mercredi : lundi 28
  });

  it("écart en semaines", () => {
    expect(weekOffsetFromToday("2026-12-07", "2026-12-14")).toBe(-1);
    expect(weekOffsetFromToday("2026-12-13", "2026-12-14")).toBe(-1); // dimanche = semaine du 7
    expect(weekOffsetFromToday("2026-12-14", "2026-12-20")).toBe(0);
    expect(weekOffsetFromToday("2027-01-04", "2026-12-28")).toBe(1); // passage d'année
  });

  it("semaine écoulée : la précédente du lundi au samedi, celle qui se termine le dimanche", () => {
    expect(reviewedWeek("2026-12-07")).toBe("2026-11-30"); // lundi
    expect(reviewedWeek("2026-12-12")).toBe("2026-11-30"); // samedi
    expect(reviewedWeek("2026-12-13")).toBe("2026-12-07"); // dimanche : veille de la semaine suivante
    expect(reviewedWeek("2026-12-14")).toBe("2026-12-07");
  });

  it("changer de semaine : en arrière librement, en avant jusqu'à la semaine en cours", () => {
    const today = "2026-12-10"; // jeudi
    expect(latestReviewableWeek(today)).toBe("2026-12-07");
    expect(stepReviewedWeek("2026-11-30", -1, today)).toBe("2026-11-23");
    expect(stepReviewedWeek("2026-11-30", 1, today)).toBe("2026-12-07");
    expect(stepReviewedWeek("2026-12-07", 1, today)).toBe("2026-12-07");
    expect(weekRangeLabel("2026-12-07")).toBe("7 → 13 déc.");
    expect(weekRangeLabel("2026-11-30")).toBe("30 nov. → 6 déc.");
  });

  it("à valider d'abord, puis par nom ; athlète sans ligne = à valider", () => {
    const rows = weekValidationRows(
      [{ id: "a", name: "Zoé" }, { id: "b", name: "Léa" }, { id: "c", name: "Ali" }],
      [{ athlete_id: "c", validated_at: "2026-12-07T08:00:00Z" }, { athlete_id: "b", validated_at: null }, { athlete_id: "x", validated_at: "t" }],
    );
    expect(rows.map((r) => [r.athleteId, r.validatedAt != null])).toEqual([["b", false], ["a", false], ["c", true]]);
  });
});

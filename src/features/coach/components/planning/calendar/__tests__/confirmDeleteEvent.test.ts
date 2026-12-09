import { describe, expect, it } from "vitest";
import { eventHasAthleteData } from "../calendarUtils";

describe("eventHasAthleteData (confirmation avant suppression au Planning)", () => {
  it("séance faite, commencée, notée ou test rempli : à confirmer", () => {
    expect(eventHasAthleteData({ status: "completed", raw: {} })).toBe(true);
    expect(eventHasAthleteData({ status: "planned", partial: true, raw: {} })).toBe(true);
    expect(eventHasAthleteData({ status: "planned", rpe: 6, raw: {} })).toBe(true);
    expect(eventHasAthleteData({ status: "planned", raw: { completed: true } })).toBe(true);
  });
  it("séance seulement prévue : suppression directe", () => {
    expect(eventHasAthleteData({ status: "planned", rpe: null, raw: {} })).toBe(false);
  });
});

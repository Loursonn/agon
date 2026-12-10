import { describe, expect, it } from "vitest";
import { mondayOfDay } from "../programUtils";

describe("mondayOfDay (Déplacer depuis la semaine affichée)", () => {
  it("séance de la semaine prochaine → lundi de cette semaine-là", () => {
    expect(mondayOfDay("2026-12-16", "2026-12-07")).toBe("2026-12-14");
    expect(mondayOfDay("2026-12-20", "2026-12-07")).toBe("2026-12-14");
  });
  it("séance passée → semaine en cours", () => {
    expect(mondayOfDay("2026-11-25", "2026-12-07")).toBe("2026-12-07");
  });
});

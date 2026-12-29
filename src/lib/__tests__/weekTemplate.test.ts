import { describe, expect, it } from "vitest";
import { dowOf, durationLabel, patchWeekDay, templateDayOn, unavailableNotice, weekDaySummary, type WeekTemplateDay } from "../weekTemplate";

const base = { athlete_id: "a", dow: 6 };
const off: WeekTemplateDay = { ...base, available: false, moment: null, max_minutes: null, note: null };

describe("semaine type", () => {
  it("résume un jour", () => {
    expect(weekDaySummary(off)).toBe("Indispo chaque semaine");
    expect(weekDaySummary({ available: true, moment: "matin", max_minutes: 90 })).toBe("Dispo 1 h 30 · matin");
    expect(weekDaySummary({ available: true, moment: null, max_minutes: 60 })).toBe("Dispo 1 h");
    expect(weekDaySummary({ available: true, moment: null, max_minutes: null })).toBe("Dispo");
    expect([30, 75, 120].map(durationLabel)).toEqual(["30 min", "1 h 15", "2 h et +"]);
  });

  it("s'applique chaque semaine à partir de la semaine en cours, jamais aux semaines passées", () => {
    expect(dowOf("2026-12-28")).toBe(0);
    expect(dowOf("2027-01-03")).toBe(6);
    const today = "2026-12-30";
    expect(templateDayOn([off], "2027-01-03", today)).toBe(off);
    expect(templateDayOn([off], "2027-03-14", today)).toBe(off);
    expect(templateDayOn([off], "2026-12-27", today)).toBeNull();
    expect(templateDayOn([off], "2027-01-02", today)).toBeNull();
    expect(templateDayOn(undefined, "2027-01-03", today)).toBeNull();
    // Lundi de la semaine en cours, déjà passé : encore affiché.
    const monday = { ...off, dow: 0 };
    expect(templateDayOn([monday], "2026-12-28", today)).toBe(monday);
    // Un dimanche, la semaine en cours a commencé six jours plus tôt.
    expect(templateDayOn([monday], "2026-12-28", "2027-01-03")).toBe(monday);
  });

  it("prévient seulement un jour indisponible", () => {
    expect(unavailableNotice(off)).toBe("L'athlète est indisponible chaque dimanche.");
    expect(unavailableNotice({ ...off, note: "famille" })).toBe("L'athlète est indisponible chaque dimanche (famille).");
    expect(unavailableNotice({ ...off, available: true })).toBeNull();
    expect(unavailableNotice(null)).toBeNull();
  });

  it("passer en indisponible retire moment et durée, garde la note", () => {
    const day = patchWeekDay(undefined, base, { moment: "soir", max_minutes: 45, note: "  après 18 h " });
    expect(day).toEqual({ ...base, available: true, moment: "soir", max_minutes: 45, note: "après 18 h" });
    expect(patchWeekDay(day, base, { available: false })).toEqual({ ...off, note: "après 18 h" });
    expect(patchWeekDay(day, base, { note: " " }).note).toBeNull();
  });
});

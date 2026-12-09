import { describe, it, expect } from "vitest";
import { collectRecordSets, newRecordsMessage, recordDayFor } from "../sessionRecords";

describe("collectRecordSets", () => {
  it("séries faites des exercices rattachés à un record seulement", () => {
    const sets = collectRecordSets(
      {
        squat: [{ done: true, kg: 100, reps: 5 }, { done: false, kg: 110, reps: 3 }, { done: true, skipped: true, kg: 120, reps: 1 }],
        gainage: [{ done: true, kg: null, reps: 1 }],
        dc: [null, { done: true, kg: 80, reps: 8 }],
      },
      { squat: "Squat", gainage: null, dc: "Développé couché" },
    );
    expect(sets).toEqual([
      { ref: "Squat", kg: 100, reps: 5 },
      { ref: "Développé couché", kg: 80, reps: 8 },
    ]);
  });
});

describe("newRecordsMessage", () => {
  it("virgule décimale, liste", () => {
    expect(newRecordsMessage([{ ref: "Squat", kg: 120.5 }, { ref: "DC", kg: 90 }])).toBe("Nouveau record : Squat 120,5 kg, DC 90 kg");
  });
});

describe("recordDayFor", () => {
  it("séance du 01/12 validée le 02/12 : records datés du 01/12", () => {
    expect(recordDayFor("2026-12-01", "2026-12-02")).toBe("2026-12-01");
  });
  it("ancien format compact accepté", () => {
    expect(recordDayFor("20261201", "2026-12-02")).toBe("2026-12-01");
  });
  it("séance faite en avance ou sans date : aujourd'hui", () => {
    expect(recordDayFor("2026-12-05", "2026-12-02")).toBe("2026-12-02");
    expect(recordDayFor(null, "2026-12-02")).toBe("2026-12-02");
    expect(recordDayFor("n'importe quoi", "2026-12-02")).toBe("2026-12-02");
  });
});

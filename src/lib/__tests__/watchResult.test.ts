import { describe, expect, it } from "vitest";
import { linkedWatchActivity, watchResultOf } from "../watchResult";
import type { DoneActivity } from "../plannedVsDone";

const act = (o: Partial<DoneActivity> = {}): DoneActivity => ({
  id: "a1", date: "2026-12-10", startedAt: "2026-12-10T17:00:00Z", source: "garmin", sport: "strength_training",
  distanceM: null, durationS: 3600, deviceName: "Forerunner 265", avgHr: 132, avgPaceSPerKm: null, hasStream: true, zoneShares: null, ...o,
});

describe("watchResultOf", () => {
  it("muscu : durée et FC, sans distance ni allure", () => {
    const r = watchResultOf(act());
    expect(r.figures.map((f) => f.label)).toEqual(["Durée", "FC moy."]);
    expect(r.figures[0].value).toBe("1:00:00");
    expect(r.figures[1]).toMatchObject({ value: "132", unit: "bpm" });
  });
  it("attribution Garmin + appareil", () => {
    expect(watchResultOf(act()).attribution).toBe("Garmin Forerunner 265");
  });
  it("mesure absente = tiret", () => {
    const r = watchResultOf(act({ avgHr: null, durationS: null }));
    expect(r.figures.map((f) => f.value)).toEqual(["—", "—"]);
  });
  it("course : distance et allure", () => {
    const r = watchResultOf(act({ sport: "running", distanceM: 7400, avgPaceSPerKm: 390 }));
    expect(r.figures.find((f) => f.label === "Distance")?.value).toBe("7,4");
    expect(r.figures.find((f) => f.label === "Allure moy.")?.unit).toBe("/km");
  });
  it("fichier pas arrivé = synchro en cours", () => {
    expect(watchResultOf(act({ hasStream: false })).syncing).toBe(true);
  });
});

describe("linkedWatchActivity", () => {
  const day = { planned: [{ kind: "workout", id: "w1", activity: act() }, { kind: "energy", id: "e1", activity: null }] } as never;
  it("trouve l'activité de la séance", () => expect(linkedWatchActivity(day, "workout", "w1")?.id).toBe("a1"));
  it("null sans lien", () => expect(linkedWatchActivity(day, "energy", "e1")).toBeNull());
  it("null sans jour", () => expect(linkedWatchActivity(undefined, "workout", "w1")).toBeNull());
});

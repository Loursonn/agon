import { describe, expect, it } from "vitest";
import { firstOpenSlot, nextSeriesDay, pauseState, rhythmText } from "@/lib/weeklySeries";

const plain = (s: string) => s.replace(/\u00a0/g, " ");

describe("point hebdo", () => {
  it("prochaine date : le départ, puis le pas, changement d'heure compris", () => {
    const s = { first_day: "2027-03-20", interval_weeks: 2 };
    expect(nextSeriesDay(s, "2027-03-01")).toBe("2027-03-20");
    expect(nextSeriesDay(s, "2027-03-20")).toBe("2027-04-03");
    expect(nextSeriesDay(s, "2027-04-02")).toBe("2027-04-03");
    expect(nextSeriesDay(s, "2027-04-03")).toBe("2027-04-17");
  });
  it("rythme en toutes lettres", () => {
    expect(plain(rhythmText({ first_day: "2027-01-09", interval_weeks: 1, local_time: "10:00" }))).toBe("Chaque samedi, 10 h");
    expect(plain(rhythmText({ first_day: "2027-01-08", interval_weeks: 2, local_time: "16:30" }))).toBe("Un vendredi sur 2, 16 h 30");
  });
  it("pause : sans date, datée, ou finie", () => {
    expect(pauseState({ paused_until: "infinity" }, "2027-01-05")).toEqual({ until: null });
    expect(pauseState({ paused_until: "2027-01-20" }, "2027-01-05")).toEqual({ until: "2027-01-20" });
    expect(pauseState({ paused_until: "2027-01-05" }, "2027-01-05")).toBeNull();
    expect(pauseState({ paused_until: null }, "2027-01-05")).toBeNull();
  });
  it("départ proposé : premier jour ouvert, à son heure", () => {
    const hours = [{ dow: 5, start: "09:00", end: "19:00" }, { dow: 4, start: "16:00", end: "20:00" }];
    expect(firstOpenSlot(hours, "2027-01-05")).toEqual({ day: "2027-01-08", time: "16:00" });
    expect(firstOpenSlot([], "2027-01-05")).toEqual({ day: "2027-01-06", time: "18:00" });
  });
});

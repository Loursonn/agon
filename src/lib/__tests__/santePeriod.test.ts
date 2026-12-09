import { describe, expect, it } from "vitest";
import { clockToNight, declaredNights, lastDays, nightStats, nightToClock } from "@/lib/santePeriod";
import type { WellnessHistory } from "@shared/domain/wellness";

const entry = (bed: [number, number] | null, wake: [number, number] | null, hours: number | null, q: number | null) => ({
  items: { fatigue: 3, sommeil: q, stress: 3, energie: 3, doms: 3 },
  sleep: { bedtime: bed && { h: bed[0], m: bed[1] }, wake: wake && { h: wake[0], m: wake[1] }, hours, interrupted: null, interruptNote: null },
});

describe("santePeriod", () => {
  it("place le coucher et le lever sur une même nuit", () => {
    expect(clockToNight(23, 30)).toBe(330);
    expect(clockToNight(0, 15)).toBe(375);
    expect(clockToNight(7, 0)).toBe(780);
    expect(nightToClock(330)).toBe("23:30");
    expect(nightToClock(780)).toBe("07:00");
  });

  it("donne les n jours jusqu'au jour compris", () => {
    expect(lastDays("2026-12-09", 3)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
  });

  it("calcule la durée déclarée sans montre et les moyennes", () => {
    const wh = {
      "2026-12-08": entry([23, 0], [7, 0], null, 4),
      "2026-12-09": entry([0, 0], [7, 30], 7, 2),
    } as unknown as WellnessHistory;
    const nights = declaredNights(wh, lastDays("2026-12-09", 3));
    expect(nights[0].durMin).toBeNull();
    expect(nights[1].durMin).toBe(480);
    expect(nights[2].durMin).toBe(420);
    const s = nightStats(nights);
    expect(s.count).toBe(2);
    expect(s.durMin).toBe(450);
    expect(s.quality).toBe(3);
    expect(nightToClock(s.bed!)).toBe("23:30");
    expect(s.bedSpread).toBe(30);
  });
});

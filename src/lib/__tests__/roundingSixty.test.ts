import { describe, expect, it } from "vitest";
import { formatS, formatSLong, formatTarget } from "@/lib/energy/formatTarget";
import { formatDuration as blockDuration } from "@/lib/energy/blockCards";
import { formatDuration } from "@/lib/activityDisplay";

// Jamais « 60 » dans la case des secondes ou des minutes.
describe("arrondi des durées et allures", () => {
  it("secondes : 59,6 s → 1:00, 3599,7 s → 1:00:00", () => {
    expect(formatS(59.6)).toBe("1:00");
    expect(formatS(3599.7)).toBe("1:00:00");
    expect(formatSLong(119.5)).toBe("00:02:00");
  });
  it("allure : 239,6 s/km → 4'00", () => {
    const t = formatTarget({ kind: "pace", unit: "min_per_km", min: 239.6, max: 299.7 } as never);
    expect(t).toContain("4'00");
    expect(t).not.toContain("'60");
  });
  it("bloc en temps : 119,7 s → 2 min", () => {
    expect(blockDuration({ kind: "time", value: 119.7 } as never)).toBe("2 min");
  });
  it("activité : 7170 s → 2 h 00, 3590 s → 1 h 00", () => {
    expect(formatDuration(7170)).toBe("2 h 00");
    expect(formatDuration(3590)).toBe("1 h 00");
    expect(formatDuration(3900)).toBe("1 h 05");
  });
});

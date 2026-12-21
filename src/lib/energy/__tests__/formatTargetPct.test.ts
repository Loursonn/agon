import { describe, expect, it } from "vitest";
import { formatTarget } from "../formatTarget";

describe("formatTarget — % d'une vitesse de référence", () => {
  it("une seule valeur quand la fourchette est réduite à un point", () => {
    expect(formatTarget({ kind: "pace_test_pct", test_metric: "VC", min: 90, max: 90 })).toBe("90 % VC");
  });
  it("fourchette dans l'ordre, virgule décimale, espace avant %", () => {
    expect(formatTarget({ kind: "pace_test_pct", test_metric: "VMA", min: 100, max: 95 })).toBe("95–100 % VMA");
    expect(formatTarget({ kind: "pace_test_pct", test_metric: "VC", min: 92.5, max: 97.5 })).toBe("92,5–97,5 % VC");
    expect(formatTarget({ kind: "power_test_pct", test_metric: "FTP", min: 90, max: 90 })).toBe("90 % FTP");
  });
});

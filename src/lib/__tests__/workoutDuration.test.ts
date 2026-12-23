import { describe, expect, it } from "vitest";
import { durationHint, durationSeconds, proposeDuration, stepDuration, touchActive } from "../workoutDuration";

const at = (h: number, m: number, day = 22) => new Date(2026, 11, day, h, m).getTime();
const act = (o = {}) => ({ id: "w", startedAt: at(18, 4), lastActivityAt: at(19, 0), ...o });

describe("durée de muscu proposée", () => {
  it("du départ à la fin", () => {
    const p = proposeDuration(act(), at(19, 6));
    expect(p).toMatchObject({ minutes: 62, reason: "ok" });
    expect(durationHint(p)).toBe("De 18 h 04 à 19 h 06. Corrige si besoin.");
  });
  it("reprise plus tard : on demande", () => {
    const again = touchActive(act(), at(9, 0, 23));
    const p = proposeDuration(again, at(9, 20, 23));
    expect(p).toMatchObject({ minutes: null, reason: "resumed" });
    expect(durationHint(p)).toContain("commencée hier à 18 h 04 et reprise");
    // La marque reste, même si la suite est continue.
    expect(touchActive(again, at(9, 5, 23)).resumed).toBe(true);
  });
  it("laissée ouverte, trop longue, trop courte, départ inconnu : rien n'est proposé", () => {
    expect(proposeDuration(act(), at(21, 0)).reason).toBe("open");
    expect(proposeDuration(act({ lastActivityAt: at(21, 20) }), at(21, 30)).reason).toBe("long");
    expect(proposeDuration(act({ lastActivityAt: undefined }), at(18, 6)).reason).toBe("short");
    expect(proposeDuration(null, at(18, 6)).reason).toBe("unknown");
    expect(proposeDuration(act({ unsureStart: true }), at(19, 6)).minutes).toBeNull();
    expect(durationHint(proposeDuration(act(), at(21, 0)))).toContain("ouverte depuis 18 h 04");
  });
  it("pause courte : la séance reste continue", () => {
    expect(touchActive(act(), at(19, 30)).resumed).toBeUndefined();
  });
  it("saisie : vide ou hors bornes = pas de durée, jamais 0", () => {
    expect(durationSeconds("62")).toBe(3720);
    for (const v of ["", " ", "0", "721", "abc"]) expect(durationSeconds(v)).toBeNull();
    expect(stepDuration("", 5)).toBe("5");
    expect(stepDuration("3", -5)).toBe("1");
    expect(stepDuration("718", 5)).toBe("720");
  });
});

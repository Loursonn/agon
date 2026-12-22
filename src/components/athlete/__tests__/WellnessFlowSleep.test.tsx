// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

let sleep: unknown = null;
window.scrollTo = () => {};
vi.mock("@/features/athlete/hooks/useWatchSleep", () => ({ useWatchSleep: () => ({ data: sleep }) }));
vi.mock("@/features/athlete/hooks/useYesterdayWorkout", () => ({ useYesterdayWorkout: () => ({ data: null }) }));
vi.mock("@/features/athlete/components/wellness/WellnessTrendCard", () => ({ WellnessTrendCard: () => null }));
vi.mock("@/features/shared/hooks/useFemaleHealth", () => ({ useFemaleTracking: () => ({ data: false }), useCycleDays: () => ({ data: [] }) }));
vi.mock("@/features/shared/context/AthleteContext", () => ({ useOptionalAthleteContext: () => ({ athleteId: "lea" }) }));

const { WellnessFlow } = await import("../WellnessFlow");

describe("Wellness · nuit", () => {
  it("sans montre : saisie coucher / réveil", () => {
    sleep = null;
    const { unmount } = render(<WellnessFlow existing={null} onSave={() => {}} sleepTarget={8} weightLog={null} onClose={() => {}} />);
    expect(screen.getByText("Coucher")).toBeTruthy();
    expect(screen.queryByText("Corriger")).toBeNull();
    unmount();
  });

  it("montre reliée : nuit mesurée, attribution, « Corriger » rend la saisie", () => {
    sleep = { hours: 7.5, start: { h: 23, m: 10 }, end: { h: 6, m: 50 }, attribution: "Garmin Forerunner 265" };
    render(<WellnessFlow existing={null} onSave={() => {}} sleepTarget={8} weightLog={null} onClose={() => {}} />);
    expect(screen.queryByText("Coucher")).toBeNull();
    expect(screen.getByText(/23:10 → 06:50 · Garmin Forerunner 265/)).toBeTruthy();
    expect(screen.getByText("7 h 30")).toBeTruthy();
    fireEvent.click(screen.getByText("Corriger"));
    expect(screen.getByText("Coucher")).toBeTruthy();
  });

  const nightSaved = (existing: unknown, correct: boolean) => {
    const onSave = vi.fn();
    const full = { fatigue: 3, sommeil: 3, stress: 3, energie: 3, doms: 3, envie: 3, pain: 0, sick: false, ...(existing as object) };
    const { unmount } = render(<WellnessFlow existing={full} onSave={onSave} sleepTarget={8} weightLog={null} onClose={() => {}} wide />);
    if (correct) fireEvent.click(screen.getByText("Corriger"));
    fireEvent.click(screen.getByText(/Enregistrer|Valider|Terminer/));
    unmount();
    return onSave.mock.calls[0][0].sleepSource;
  };
  const watch = { hours: 7.5, start: { h: 23, m: 0 }, end: { h: 6, m: 30 }, attribution: "Garmin" };

  it("origine de la nuit enregistrée", () => {
    sleep = null;
    expect(nightSaved({}, false)).toBe("manual");
    sleep = watch;
    expect(nightSaved({}, false)).toBe("watch");
    // « Corriger » avec d'autres heures : déclarée.
    expect(nightSaved({ coucher: { h: 22, m: 0 }, reveil: { h: 7, m: 0 } }, true)).toBe("manual");
    // « Corriger » sans rien changer : toujours la montre.
    expect(nightSaved({ coucher: { h: 23, m: 0 }, reveil: { h: 6, m: 30 } }, true)).toBe("watch");
  });

  it("nuit de montre déjà enregistrée, montre illisible aujourd'hui : reste « montre »", () => {
    sleep = null;
    expect(nightSaved({ sleepSource: "watch", coucher: { h: 23, m: 0 }, reveil: { h: 6, m: 30 } }, false)).toBe("watch");
  });
});

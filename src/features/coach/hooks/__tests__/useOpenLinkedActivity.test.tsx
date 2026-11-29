import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useOpenLinkedActivity } from "@/features/coach/hooks/useOpenLinkedActivity";

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={["/coach/athletes/ath-1/planning?vue=mois"]}>{children}</MemoryRouter>
);

function useBoth(athleteId: string | undefined) {
  const open = useOpenLinkedActivity(athleteId, "Planning");
  const location = useLocation();
  return { open, location };
}

describe("useOpenLinkedActivity", () => {
  it("séance liée : ouvre l'activité, retour vers la page d'origine", () => {
    const { result } = renderHook(() => useBoth("ath-1"), { wrapper });
    let opened = false;
    act(() => {
      opened = result.current.open({ type: "energy", id: "as-1" }, { cards: [{ planned: { kind: "energy", id: "as-1" }, activityId: "act-1", state: "done" }] });
    });
    expect(opened).toBe(true);
    expect(result.current.location.pathname).toBe("/coach/athletes/ath-1/seance/act-1");
    expect(result.current.location.state).toEqual({
      back: { to: "/coach/athletes/ath-1/planning?vue=mois", label: "Planning" },
      plannedEnergyId: "as-1",
    });
  });

  it("séance non liée : ne navigue pas, la vue garde son comportement", () => {
    const { result } = renderHook(() => useBoth("ath-1"), { wrapper });
    let opened = true;
    act(() => { opened = result.current.open({ type: "energy", id: "as-1" }, { cards: [] }); });
    expect(opened).toBe(false);
    expect(result.current.location.pathname).toBe("/coach/athletes/ath-1/planning");
  });

  it("sans athlète : ne fait rien", () => {
    const { result } = renderHook(() => useBoth(undefined), { wrapper });
    let opened = true;
    act(() => { opened = result.current.open({ type: "energy", id: "as-1" }, { watchRun: { activityId: "act-1" } }); });
    expect(opened).toBe(false);
  });
});

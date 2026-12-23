// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SessionEntryFacts } from "../SessionEntryFacts";
import { CriterionInput } from "@/features/coach/components/programmation/CriterionInput";

describe("saisies de fin de séance, côté coach", () => {
  it("valeur restée au prévu : marquée ; valeur absente : « — », sans marque", () => {
    const { unmount } = render(<SessionEntryFacts facts={{ durationMin: 45, distanceKm: 8.25, plannedFields: ["duree"] }} />);
    expect(screen.getAllByText("prévu, non confirmé")).toHaveLength(1);
    expect(screen.getByText("8,25 km")).toBeTruthy();
    unmount();
    render(<SessionEntryFacts facts={{ durationMin: null, plannedFields: ["duree"] }} />);
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.queryByText("prévu, non confirmé")).toBeNull();
    expect(screen.queryByText("Distance")).toBeNull();
  });
  it("critère : oui, non, ou pas de réponse", () => {
    const { rerender } = render(<SessionEntryFacts facts={{ durationMin: 45, criterion: "100 kg", criterionMet: true }} />);
    expect(screen.getByText("Oui")).toBeTruthy();
    rerender(<SessionEntryFacts facts={{ durationMin: 45, criterion: "100 kg", criterionMet: null }} />);
    expect(screen.queryByText("Oui")).toBeNull();
    expect(screen.getByText(/pas de réponse/)).toBeTruthy();
  });
  it("programme modifié depuis : signalé", () => {
    render(<SessionEntryFacts facts={{ durationMin: 45, planChanged: true }} />);
    expect(screen.getByText("programme modifié depuis")).toBeTruthy();
  });
});

describe("CriterionInput", () => {
  it("enregistre en sortant du champ, et rien si rien n'a changé", () => {
    const onCommit = vi.fn();
    render(<CriterionInput value="100 kg" onCommit={onCommit} />);
    const input = screen.getByRole("textbox");
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: " 105 kg " } });
    expect(onCommit).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("105 kg");
  });
});

// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ProgramSessionCard } from "../ProgramSessionCard";

const base = { color: "#FFC933", typeLabel: "Musculation", title: "Haut du corps · Hypertrophie" };

describe("ProgramSessionCard", () => {
  it("colonne étroite : le nom n'est jamais coupé et les actions restent là", () => {
    const onPress = vi.fn(); const onStart = vi.fn(); const onMenu = vi.fn();
    render(<ProgramSessionCard {...base} stacked onPress={onPress} onStart={onStart} onMenu={onMenu} share={<button type="button">Partager</button>} />);
    const title = screen.getByText(base.title);
    expect(title.className).not.toContain("whitespace-nowrap");
    expect(title.className).not.toContain("text-ellipsis");
    fireEvent.click(title);
    fireEvent.click(screen.getByText("Démarrer"));
    fireEvent.click(screen.getByRole("button", { name: "Options de la séance" }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onMenu).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Partager")).toBeTruthy();
  });

  it("téléphone : nom sur une ligne, comme avant", () => {
    render(<ProgramSessionCard {...base} onPress={vi.fn()} />);
    expect(screen.getByText(base.title).className).toContain("whitespace-nowrap");
  });
});

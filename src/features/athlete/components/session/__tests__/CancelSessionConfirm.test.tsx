// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CancelSessionConfirm } from "../CancelSessionConfirm";

describe("CancelSessionConfirm", () => {
  it("n'annule qu'après confirmation ; « Garder la séance » ne touche à rien", () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<CancelSessionConfirm name="Haut du corps" detail="Les séries saisies sont effacées." onConfirm={onConfirm} onClose={onClose} />);
    expect(screen.getByText(/La séance reste dans ton programme, à faire/)).toBeTruthy();
    fireEvent.click(screen.getByText("Garder la séance"));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Annuler la séance" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("pendant l'envoi : bouton bloqué", () => {
    const onConfirm = vi.fn();
    render(<CancelSessionConfirm detail="x" pending onConfirm={onConfirm} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Annulation…" }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

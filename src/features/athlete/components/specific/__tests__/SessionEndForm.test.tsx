// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import SessionEndForm from "../SessionEndForm";

// Audit ERGON A9 : le sélecteur commun ne change pas la valeur enregistrée.
describe("SessionEndForm (HYROX) avec le sélecteur de RPE commun", () => {
  it("envoie la note choisie, telle quelle", () => {
    const onSubmit = vi.fn();
    render(<SessionEndForm onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("radio", { name: /^7 — / }));
    expect(screen.getByText("7/10 — Difficile++")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Terminer la séance" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ rpe: 7, respected: null, comment: "" }));
  });

  it("sans note ni réponse, n'invente rien : RPE et « respectée » restent vides", () => {
    const onSubmit = vi.fn();
    render(<SessionEndForm onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Terminer la séance" }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ rpe: null, respected: null }));
  });

  it("affiche les 10 notes", () => {
    render(<SessionEndForm onSubmit={() => {}} />);
    expect(screen.getAllByRole("radio")).toHaveLength(10);
  });
});

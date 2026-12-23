import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { LocomotorBlock } from "../LocomotorBlock";

const show = (vmaxKmh: number | null) =>
  render(<LocomotorBlock athleteId="a" csKmh={14.2} e={0.9} vmaxKmh={vmaxKmh} sprint={null} saving={false} onSaveVmax={vi.fn()} />);

describe("LocomotorBlock", () => {
  it("sans Vmax : dit qu'elle manque", () => {
    show(null);
    expect(screen.getByText(/Il manque la vitesse maximale/)).toBeTruthy();
  });

  it("Vmax sous la VC : dit qu'elle est trop basse, pas qu'elle manque, et ne donne pas de profil", () => {
    show(12);
    expect(screen.getByText(/La Vmax enregistrée \(12,0 km\/h\) n'est pas plus haute que la VC \(14,2 km\/h\)/)).toBeTruthy();
    expect(screen.queryByText(/Il manque/)).toBeNull();
    expect(screen.queryByText(/Profil/)).toBeNull();
  });

  it("Vmax au-dessus de la VC : donne le profil", () => {
    show(29);
    expect(screen.getByText(/Profil complet/)).toBeTruthy();
  });
});

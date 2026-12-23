import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RetoursWeekFocus } from "../RetoursWeekFocus";

const volume = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("@/features/coach/components/programmation/hooks/useMuscleVolume", () => ({
  useMuscleVolume: () => volume.current,
}));

afterEach(cleanup);

describe("RetoursWeekFocus", () => {
  const byWeek = { "2026-12-21": { Quads: { planned: 4, done: 1 } } };

  it("affiche les séries faites et prévues", () => {
    volume.current = { byWeek, isLoading: false, isError: false };
    render(<RetoursWeekFocus athleteId="a" monday="2026-12-21" />);
    expect(screen.getByText("1 / 4")).toBeTruthy();
  });

  it("séries faites illisibles : un message, jamais 0", () => {
    volume.current = { byWeek: { "2026-12-21": { Quads: { planned: 4, done: 0 } } }, isLoading: false, isError: true };
    render(<RetoursWeekFocus athleteId="a" monday="2026-12-21" />);
    expect(screen.getByText(/indisponibles/)).toBeTruthy();
    expect(screen.queryByText("0 / 4")).toBeNull();
  });
});

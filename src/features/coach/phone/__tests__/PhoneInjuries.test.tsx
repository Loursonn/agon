/** La notification « quelque chose d'important » ouvre Santé : la blessure et le mot de l'athlète doivent s'y lire. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PhoneSanteInjuries } from "../PhoneInjuries";

const state = vi.hoisted(() => ({ entries: {} as Record<string, unknown>, followups: {} as Record<string, unknown> }));
vi.mock("@/features/shared/hooks/useMedicalEntries", () => ({
  useMedicalEntries: () => state.entries,
  useInjuryFollowups: () => state.followups,
}));
vi.mock("@/features/shared/components/medical/InjuryStageTrack", () => ({ InjuryStageTrack: () => <div>frise</div> }));

const injury = (over = {}) => ({
  id: "i1", kind: "blessure", status: "en_cours", title: "Douleur en séance", zone: "Genou", pain_level: 6,
  date: "2026-12-29", declared_by: "athlete", recovery_stage: "blesse", ...over,
});
const followup = (id: string, day: string, over = {}) => ({ id, entry_id: "i1", day, pain_level: 6, note: null, session_name: "Force bas", ...over });

const show = (search = "") => render(
  <MemoryRouter initialEntries={["/" + search]}>
    <PhoneSanteInjuries athleteId="a" slot="top" /><p>wellness</p><PhoneSanteInjuries athleteId="a" slot="bottom" />
  </MemoryRouter>,
);
const before = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  state.entries = { data: [injury()], isLoading: false, isError: false };
  state.followups = { data: [], isError: false };
});

describe("Blessures dans Santé (téléphone coach)", () => {
  it("blessure en cours : avant le wellness, avec le mot de l'athlète", () => {
    state.followups = { data: [followup("f1", "2026-12-29", { note: "Ça tire en bas du squat" })], isError: false };
    show();
    expect(before(screen.getByText("Douleur en séance"), screen.getByText("wellness"))).toBe(true);
    expect(screen.getByText("« Ça tire en bas du squat »")).toBeTruthy();
    expect(screen.getByText(/Douleur 6\/10 · Force bas/)).toBeTruthy();
  });

  it("garde les 3 derniers suivis, le plus récent d'abord", () => {
    state.followups = { data: [1, 2, 3, 4].map((d) => followup(`f${d}`, `2026-12-0${d}`, { session_name: `Séance ${d}` })), isError: false };
    show();
    expect(screen.queryByText(/Séance 1/)).toBeNull();
    expect(before(screen.getByText(/Séance 4/), screen.getByText(/Séance 2/))).toBe(true);
  });

  it("clic sur la notification : la blessure visée est mise en évidence", () => {
    state.entries = { data: [injury(), injury({ id: "i2", title: "Cheville" })], isLoading: false, isError: false };
    show("?view=sante&blessure=i2");
    expect(screen.getByText("Cheville").closest("[aria-current]")).toBeTruthy();
    expect(screen.getByText("Douleur en séance").closest("[aria-current]")).toBeNull();
  });

  it("aucune blessure en cours : une seule fois, après le reste", () => {
    state.entries = { data: [], isLoading: false, isError: false };
    show();
    expect(before(screen.getByText("wellness"), screen.getByText("Aucune blessure"))).toBe(true);
  });

  it("lecture en échec : le dit, jamais « Aucune blessure »", () => {
    state.entries = { data: undefined, isLoading: false, isError: true };
    show();
    expect(screen.getByText("Blessures : lecture impossible.")).toBeTruthy();
    expect(screen.queryByText("Aucune blessure")).toBeNull();
  });
});

/**
 * « Modifier la séance » depuis le Planning (énergie) : le sport choisi
 * (`modality`) est écrit, et la séance relue ensuite (éditeur, aperçu) est
 * la nouvelle, pas l'ancienne restée en cache. Sinon l'éditeur rouvert
 * affiche « Course » et le prochain enregistrement réécrit la course.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";

const api = vi.hoisted(() => ({
  listSessionAssignments: vi.fn(),
  updateEnergySession: vi.fn(),
  createEnergySession: vi.fn(),
  updateEnergyAssignment: vi.fn(),
}));
vi.mock("@/api/energy", async (orig) => ({ ...(await orig<typeof import("@/api/energy")>()), ...api }));
vi.mock("@/features/shared/hooks/fiches/syncDocAssignments", () => ({
  syncEnergySessionAthletes: vi.fn(), syncDocAssignmentsFromProg: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { energyKeys } from "@/api/energy";
import type { EnergySessionRow } from "@/types/energy";
import { useApplyEnergyEdit, type EnergySessionPayload } from "../useApplySessionEdit";

const AID = "ath-1";
const COACH = "coach-1";

const session = (over: Partial<EnergySessionRow> = {}): EnergySessionRow => ({
  id: "s1", name: "10 × 400 m", session_kind: "vo2", modality: "course", structure_type: "fractionne",
  intervals: [], athlete_id: AID, is_public: false, is_verified: false, created_at: "", updated_at: "", ...over,
});

const payload = (modality: string): EnergySessionPayload => ({
  name: "10 × 400 m", session_kind: "vo2", custom_kind: null, modality, notes: null, structure_type: "fractionne",
  intervals: [], schema: null, images: null, fiches: null, sport_id: null, quality_id: null, format: "wod",
  classique_structure: null, created_by: COACH,
});

const assignment = (id: string, date: string, athlete_id = AID) => ({
  id, athlete_id, scheduled_date: date, status: "planned", block_logs: null, rpe_score: null,
});

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;

beforeEach(() => {
  vi.clearAllMocks();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.updateEnergySession.mockImplementation(async (id: string, patch: object) => ({ ...session(), ...patch, id }));
  api.createEnergySession.mockImplementation(async (input: object) => ({ ...session(), ...input, id: "copy-1" }));
  api.updateEnergyAssignment.mockResolvedValue({});
});

async function run(scope: "one" | "following", s: EnergySessionRow) {
  const { result } = renderHook(() => useApplyEnergyEdit(AID), { wrapper });
  await act(() => result.current.mutateAsync({ scope, date: "2026-12-18", assignmentId: "a1", session: s, payload: payload("velo") }));
}

describe("Planning — modifier une séance d'énergie : le sport", () => {
  it("séance propre à l'athlète, cette séance uniquement : vélo écrit, cache de la séance rafraîchi", async () => {
    api.listSessionAssignments.mockResolvedValue([assignment("a1", "2026-12-18")]);
    const key = energyKeys.session(COACH, "s1");
    qc.setQueryData(key, session());

    await run("one", session());

    expect(api.updateEnergySession).toHaveBeenCalledWith("s1", expect.objectContaining({ modality: "velo" }));
    expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
  });

  it("séance de la banque, cette séance uniquement : la copie du jour garde le vélo", async () => {
    const bank = session({ athlete_id: null });
    api.listSessionAssignments.mockResolvedValue([assignment("a1", "2026-12-18"), assignment("a2", "2026-12-25")]);
    const key = energyKeys.session(COACH, "s1");
    qc.setQueryData(key, bank);

    await run("one", bank);

    expect(api.createEnergySession).toHaveBeenCalledWith(expect.objectContaining({ modality: "velo", athlete_id: AID, parent_session_id: "s1" }));
    expect(api.updateEnergyAssignment).toHaveBeenCalledTimes(1);
    expect(api.updateEnergyAssignment).toHaveBeenCalledWith("a1", { energy_session_id: "copy-1" });
    expect(qc.getQueryState(key)?.isInvalidated).toBe(true);
  });
});

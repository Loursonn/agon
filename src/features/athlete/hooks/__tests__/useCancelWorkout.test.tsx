// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { fakeDb, type Row } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { loadDraft, saveDraft, workoutDraftKey } from "@/lib/localDraft";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const pending = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock("@/lib/offline/writes", () => ({ hasPendingWrite: (id: string) => pending.ids.has(id) }));

import { ACTIVE_WORKOUT_KEY, CANCEL_PENDING_MESSAGE, forgetLocalWorkout, useCancelWorkout } from "../useCancelWorkout";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { mutations: { networkMode: "always", retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

function setup(rows: Row[]) {
  const calls: string[] = [];
  const fake = fakeDb({ workout_logs: rows }, undefined, {
    cancel_workout_entries: (a, t) => {
      calls.push(String(a.p_log));
      const r = t.workout_logs.find((x) => x.id === a.p_log)!;
      if (r.status === "completed") throw new Error("Séance déjà réalisée");
      return Object.assign(r, { athlete_modifications: null, status: "planned" });
    },
  });
  setDbForTests(fake.db);
  return { ...fake, calls };
}

const row = (id: string, o: Partial<Row> = {}): Row => ({
  id, athlete_id: "a", session_id: "s", session_name: "Haut du corps", scheduled_date: "2026-11-29", status: "planned",
  athlete_modifications: { sessionSets: { e: [{ kg: 60 }] } }, ...o,
});

beforeEach(() => { localStorage.clear(); pending.ids.clear(); });
afterEach(() => { setDbForTests(null); toast.success.mockReset(); toast.error.mockReset(); });

describe("forgetLocalWorkout", () => {
  it("efface le brouillon et la séance active de CETTE séance seulement", () => {
    saveDraft(workoutDraftKey("a", "w1"), { sets: 1 });
    localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify({ id: "w1", name: "x", startedAt: 1 }));
    forgetLocalWorkout("a", "w1");
    expect(loadDraft(workoutDraftKey("a", "w1"))).toBeNull();
    expect(localStorage.getItem(ACTIVE_WORKOUT_KEY)).toBeNull();

    localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify({ id: "autre", name: "x", startedAt: 1 }));
    forgetLocalWorkout("a", "w1");
    expect(localStorage.getItem(ACTIVE_WORKOUT_KEY)).not.toBeNull();
  });
});

describe("useCancelWorkout", () => {
  it("annule : saisie effacée en base, brouillon et séance active oubliés", async () => {
    const { tables } = setup([row("w1")]);
    saveDraft(workoutDraftKey("a", "w1"), { sets: 1 });
    localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify({ id: "w1", name: "x", startedAt: 1 }));
    const { result } = renderHook(() => useCancelWorkout("a"), { wrapper });
    act(() => result.current.mutate("w1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(tables.workout_logs[0]).toMatchObject({ status: "planned", athlete_modifications: null });
    expect(loadDraft(workoutDraftKey("a", "w1"))).toBeNull();
    expect(localStorage.getItem(ACTIVE_WORKOUT_KEY)).toBeNull();
    expect(toast.success).toHaveBeenCalled();
  });

  it("saisie hors ligne pas encore envoyée : refusé sans appel au serveur", async () => {
    const { calls } = setup([row("w1")]);
    pending.ids.add("w1");
    const { result } = renderHook(() => useCancelWorkout("a"), { wrapper });
    act(() => result.current.mutate("w1"));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(calls).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith(CANCEL_PENDING_MESSAGE);
  });

  it("séance réalisée refusée : le brouillon reste", async () => {
    const { tables } = setup([row("w1", { status: "completed" })]);
    saveDraft(workoutDraftKey("a", "w1"), { sets: 1 });
    const { result } = renderHook(() => useCancelWorkout("a"), { wrapper });
    act(() => result.current.mutate("w1"));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(tables.workout_logs[0].status).toBe("completed");
    expect(loadDraft(workoutDraftKey("a", "w1"))).not.toBeNull();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import { START_NOW } from "@/lib/workoutStart";

vi.mock("@/features/shared/context/AthleteContext", () => ({ useAthleteContext: () => ({ athleteId: "a" }) }));
// Envoi vers la montre : demande la session de connexion, sans rapport ici.
vi.mock("@/features/athlete/components/today/WatchPushButton", () => ({ WatchPushButton: () => null }));

import WorkoutDetailPage from "../WorkoutDetailPage";

const YT = "sessVideo01";
const LOG = { id: "w1", athlete_id: "a", session_id: "s1", session_name: "Bas du corps", scheduled_date: "2026-12-22", status: "planned", athlete_modifications: null, week_number: 1, microcycle_id: null };
const PROG = [{
  id: "s1", name: "Bas du corps", short: "BAS",
  blocs: [{
    id: "b1", name: "Force", series_mode: "libre", timing_mode: "libre",
    exercices: [{ id: "e1", exercise_name: "Back squat", mode: "classique", params: defaultExerciceParams(3), youtube_id: YT }],
  }],
}];

let db: ReturnType<typeof fakeDb>;
const open = (state?: unknown) => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[{ pathname: "/athlete/program/workout/w1", state }]}>
        <Routes><Route path="/athlete/program/workout/:id" element={<WorkoutDetailPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  localStorage.clear();
  db = fakeDb({ workout_logs: [LOG], app_data: [{ athlete_id: "a", key: "asp:prog", value: PROG }] });
  const auth = { onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }) };
  setDbForTests(Object.assign(db.db, { auth }) as typeof db.db);
});
afterEach(async () => {
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  setDbForTests(null);
});

describe("écran séance", () => {
  it("prévisualiser un exercice ne démarre pas la séance et n'écrit rien", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: /Back squat/ }));
    expect(document.querySelector("iframe")?.src).toContain(YT);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("button", { name: /Démarrer la séance/ })).toBeInTheDocument();
    expect(screen.getByTestId("workout-preview")).toBeInTheDocument();
    expect(localStorage.getItem("activeWorkoutSession")).toBeNull();
    expect(db.tables.workout_logs).toEqual([LOG]);
  });

  it("séance démarrée : le bouton vidéo ouvre toujours la vidéo seule", async () => {
    open(START_NOW);
    fireEvent.click(await screen.findByRole("button", { name: "Voir la vidéo de l'exercice" }));
    expect(screen.getByRole("dialog", { name: "Back squat" })).toBeInTheDocument();
    expect(document.querySelector("iframe")?.src).toBe(`https://www.youtube-nocookie.com/embed/${YT}?rel=0`);
    expect(screen.queryByRole("button", { name: "Suivant" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(document.querySelector("iframe")).toBeNull();
  });
});

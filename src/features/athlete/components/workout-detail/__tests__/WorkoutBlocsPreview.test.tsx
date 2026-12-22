import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import type { WorkoutBlocData, WorkoutExerciceData } from "@/features/shared/hooks/useWorkoutSession";
import { ExerciseVideoModal } from "../ExerciseVideoModal";
import { WorkoutBlocsPreview } from "../WorkoutBlocsPreview";

const BANK = "bankVideo01";
const SESSION = "sessVideo01";

const ex = (id: string, name: string, extra: Partial<WorkoutExerciceData> = {}): WorkoutExerciceData => ({
  id, exercise_name: name, params: { ...defaultExerciceParams(4), charge: { mode: "global", value: 80 }, tempo: { mode: "global", value: "3010" } }, mode: "classique", ...extra,
});

const BLOCS: WorkoutBlocData[] = [
  {
    id: "b1", name: "Force", series_mode: "libre", timing_mode: "libre", instructions: "Échauffe-toi.\nMonte progressivement.",
    exercices: [
      ex("e1", "Back squat", { exercise_id: "x1", comment: "Descends lentement.\nTalons au sol." }),
      ex("e2", "Développé couché", { exercise_id: "x1", youtube_id: SESSION }),
    ],
  },
  {
    id: "b2", name: "Fin", series_mode: "libre", timing_mode: "libre",
    exercices: [
      ex("e3", "Gainage maison"),
      ex("e4", "", { mode: "libre", libre_text: "10 min de mobilité" }),
    ],
  },
];

let db: ReturnType<typeof fakeDb>;
const wrap = (ui: React.ReactNode) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
};
const row = (name: RegExp) => screen.getByRole("button", { name });
const player = () => document.querySelector("iframe");

beforeEach(() => {
  db = fakeDb({ exercises: [{ id: "x1", youtube_id: BANK }] });
  setDbForTests(db.db);
});
afterEach(async () => {
  act(() => onlineManager.setOnline(true));
  setDbForTests(null);
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
});

describe("aperçu d'une séance : liste", () => {
  it("affiche la consigne du bloc et ▶ sur les seuls exercices avec vidéo, sans lecteur", async () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    const consigne = screen.getByText(/Échauffe-toi/);
    expect(consigne.textContent).toBe("Échauffe-toi.\nMonte progressivement.");
    expect(consigne).toHaveClass("whitespace-pre-wrap", "line-clamp-3");
    await waitFor(() => expect(screen.getAllByText("Vidéo disponible")).toHaveLength(2));
    expect(within(row(/Gainage maison/)).queryByText("Vidéo disponible")).toBeNull();
    expect(row(/Note libre/)).toHaveTextContent("10 min de mobilité");
    expect(row(/Note libre/)).not.toHaveTextContent("séries");
    expect(player()).toBeNull();
  });

  it("consigne longue : « Voir plus » la déplie", () => {
    const h = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(120);
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    fireEvent.click(screen.getByRole("button", { name: "Voir plus" }));
    expect(screen.getByText(/Échauffe-toi/)).not.toHaveClass("line-clamp-3");
    expect(screen.getByRole("button", { name: "Voir moins" })).toHaveAttribute("aria-expanded", "true");
    h.mockRestore();
  });
});

describe("aperçu d'un exercice", () => {
  it("avec vidéo : lecteur, prescription et commentaire entier", async () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    await screen.findAllByText("Vidéo disponible");
    fireEvent.click(row(/Back squat/));
    const dialog = screen.getByRole("dialog", { name: "Back squat" });
    expect(player()?.src).toBe(`https://www.youtube-nocookie.com/embed/${BANK}?rel=0`);
    for (const t of ["4 séries × 8 reps", "80 kg", "2", "3010"]) expect(within(dialog).getByText(t)).toBeInTheDocument();
    expect(within(dialog).getByText(/Descends lentement/).textContent).toBe("Descends lentement.\nTalons au sol.");
  });

  it("la vidéo de la séance passe devant celle de la banque", async () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    await screen.findAllByText("Vidéo disponible");
    fireEvent.click(row(/Développé couché/));
    expect(player()?.src).toContain(SESSION);
  });

  it("sans vidéo : prescription seule, ni cadre ni message", () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    fireEvent.click(row(/Gainage maison/));
    expect(screen.getByText("80 kg")).toBeInTheDocument();
    expect(player()).toBeNull();
    expect(screen.queryByText(/indisponible/)).toBeNull();
  });

  it("mode libre : le texte du coach à la place des séries", () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    fireEvent.click(row(/Note libre/));
    const dialog = screen.getByRole("dialog", { name: "Note libre" });
    expect(within(dialog).getByText("10 min de mobilité")).toBeInTheDocument();
    expect(within(dialog).queryByText("Séries")).toBeNull();
  });

  it("Précédent / Suivant parcourent toute la séance, un seul lecteur à la fois", async () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    await screen.findAllByText("Vidéo disponible");
    fireEvent.click(row(/Back squat/));
    const first = player();
    expect(screen.getByRole("button", { name: "Précédent" })).toBeDisabled();
    const next = screen.getByRole("button", { name: "Suivant" });
    fireEvent.click(next);
    expect(screen.getByRole("dialog", { name: "Développé couché" })).toBeInTheDocument();
    expect(first?.isConnected).toBe(false);
    expect(document.querySelectorAll("iframe")).toHaveLength(1);
    fireEvent.click(next);
    expect(screen.getByRole("dialog", { name: "Gainage maison" })).toBeInTheDocument();
    fireEvent.click(next);
    expect(next).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Précédent" }));
    expect(screen.getByRole("dialog", { name: "Gainage maison" })).toBeInTheDocument();
  });

  it("hors ligne : court message à la place de la vidéo, consigne lisible", async () => {
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    await screen.findAllByText("Vidéo disponible");
    act(() => onlineManager.setOnline(false));
    fireEvent.click(row(/Back squat/));
    expect(player()).toBeNull();
    expect(screen.getByText("Vidéo indisponible hors ligne.")).toBeInTheDocument();
    expect(screen.getByText(/Descends lentement/)).toBeInTheDocument();
  });

  it("Échap puis le retour ferment l'exercice, pas le tiroir", async () => {
    const closeDrawer = vi.fn();
    wrap(
      <Drawer open onOpenChange={(o) => !o && closeDrawer()}>
        <DrawerContent aria-describedby={undefined}>
          <DrawerTitle>Séance</DrawerTitle>
          <WorkoutBlocsPreview blocs={BLOCS} />
        </DrawerContent>
      </Drawer>,
    );
    fireEvent.click(row(/Gainage maison/));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Gainage maison" })).toBeNull());
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });

    fireEvent.click(row(/Gainage maison/));
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Gainage maison" })).toBeNull());
    expect(closeDrawer).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Séance" })).toBeInTheDocument();
  });

  it("n'écrit rien et ne démarre rien", async () => {
    const before = JSON.stringify(db.tables);
    wrap(<WorkoutBlocsPreview blocs={BLOCS} />);
    fireEvent.click(row(/Back squat/));
    fireEvent.click(screen.getByRole("button", { name: "Suivant" }));
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(JSON.stringify(db.tables)).toBe(before);
    expect(localStorage.getItem("activeWorkoutSession")).toBeNull();
  });
});

describe("ExerciseVideoModal pendant la séance", () => {
  it("nom, vidéo, et fermeture par × ou par le fond", () => {
    const onClose = vi.fn();
    render(<ExerciseVideoModal name="Back squat" youtubeId={BANK} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Back squat" });
    expect(player()?.src).toContain(BANK);
    expect(screen.queryByRole("button", { name: "Suivant" })).toBeNull();
    const backdrop = dialog.parentElement!;
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    // Glissement commencé dans la fiche, relâché sur le fond.
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.pointerDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

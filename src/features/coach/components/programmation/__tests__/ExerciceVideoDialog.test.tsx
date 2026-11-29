import { describe, it, expect, vi, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { ExerciceVideoDialog } from "../ExerciceVideoDialog";
import { defaultExerciceParams, type Exercice } from "../types";

afterEach(() => setDbForTests(null));

const exo = (o: Partial<Exercice> = {}): Exercice => ({
  id: "row1", exercise_id: "ex1", exercise_name: "Back squat", mode: "classique", sort_order: 0,
  params: defaultExerciceParams(), ...o,
});

function setup(props: Partial<React.ComponentProps<typeof ExerciceVideoDialog>> = {}) {
  const db = fakeDb({ exercises: [{ id: "ex1", name: "Back squat", youtube_id: "banqueAAAAA" }] } as never);
  setDbForTests(db.db);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { networkMode: "always" } } });
  const onChange = vi.fn();
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <ExerciceVideoDialog
        exercice={exo()}
        video={{ youtubeId: "banqueAAAAA", source: "banque" }}
        canEditBank
        onChange={onChange}
        onClose={onClose}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { db, onChange, onClose };
}

function typeLink(value: string) {
  fireEvent.click(screen.getByText("Modifier la vidéo"));
  fireEvent.change(screen.getByLabelText(/Lien YouTube/), { target: { value } });
}

describe("ExerciceVideoDialog", () => {
  it("montre la vidéo de la banque dans le lecteur", () => {
    setup();
    expect(screen.getByTitle(/Vidéo de démonstration/).getAttribute("src")).toContain("/embed/banqueAAAAA");
    expect(screen.getByText("Vidéo de la banque d'exercices")).toBeTruthy();
  });

  it("coach certifié : le nouveau lien part dans la banque", async () => {
    const { db, onChange, onClose } = setup();
    typeLink("https://youtu.be/dQw4w9WgXcQ");
    expect(screen.getByText(/toutes les séances/)).toBeTruthy();
    fireEvent.click(screen.getByText("Enregistrer"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(db.tables.exercises[0].youtube_id).toBe("dQw4w9WgXcQ");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("coach certifié : un lien propre à la séance est retiré pour laisser voir la banque", async () => {
    const { onChange, onClose } = setup({
      exercice: exo({ youtube_id: "seanceBBBBB" }),
      video: { youtubeId: "seanceBBBBB", source: "seance" },
    });
    typeLink("dQw4w9WgXcQ");
    fireEvent.click(screen.getByText("Enregistrer"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onChange.mock.calls[0][0].youtube_id).toBeUndefined();
  });

  it("coach non certifié : lien propre à la séance, banque intacte", () => {
    const { db, onChange } = setup({ canEditBank: false });
    typeLink("https://www.youtube.com/shorts/dQw4w9WgXcQ");
    expect(screen.getByText(/cette séance seulement/)).toBeTruthy();
    fireEvent.click(screen.getByText("Enregistrer"));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ youtube_id: "dQw4w9WgXcQ" }));
    expect(db.tables.exercises[0].youtube_id).toBe("banqueAAAAA");
  });

  it("lien non reconnu : message et enregistrement impossible", () => {
    setup();
    typeLink("https://vimeo.com/123");
    expect(screen.getByText("Lien YouTube non reconnu.")).toBeTruthy();
    expect((screen.getByText("Enregistrer").closest("button") as HTMLButtonElement).disabled).toBe(true);
  });

  it("sans vidéo : le champ s'ouvre directement", () => {
    setup({ video: null });
    expect(screen.getByText("Pas encore de vidéo pour cet exercice.")).toBeTruthy();
    expect(screen.getByLabelText(/Lien YouTube/)).toBeTruthy();
  });

  it("lien de séance : retour à la vidéo de la banque", () => {
    const { onChange } = setup({
      exercice: exo({ youtube_id: "seanceBBBBB" }),
      video: { youtubeId: "seanceBBBBB", source: "seance" },
      canEditBank: false,
    });
    fireEvent.click(screen.getByText(/reprendre la vidéo de la banque/));
    expect(onChange.mock.calls[0][0].youtube_id).toBeUndefined();
  });
});

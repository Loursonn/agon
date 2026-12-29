import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fakeDb, type Row } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { AvailabilityButton } from "../AvailabilityButton";
import { EquipmentPanel } from "../EquipmentPanel";
import { WeekDayBadge } from "../WeekDayBadge";
import { WeekTemplatePanel } from "../WeekTemplatePanel";

function show(node: React.ReactNode, seed: Record<string, Row[]> = {}, failOn?: { table: string; op: "upsert" }) {
  const db = fakeDb({ athlete_week_days: [], athlete_equipment: [], ...seed }, failOn);
  setDbForTests(db.db);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { networkMode: "always" } } });
  render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
  return db.tables;
}
afterEach(() => { setDbForTests(null); toast.error.mockReset(); });

describe("Ma semaine type", () => {
  it("pose une indisponibilité tous les dimanches", async () => {
    const tables = show(<WeekTemplatePanel athleteId="a" />);
    fireEvent.click(await screen.findByRole("button", { name: /Dimanche/ }));
    fireEvent.click(screen.getByRole("button", { name: "Indisponible chaque semaine" }));
    await waitFor(() => expect(tables.athlete_week_days).toHaveLength(1));
    expect(tables.athlete_week_days[0]).toMatchObject({ athlete_id: "a", dow: 6, available: false, moment: null, max_minutes: null });
    expect(await screen.findByText("Indispo chaque semaine")).toBeInTheDocument();
  });

  it("créneau et durée d'un jour, puis effacer", async () => {
    const tables = show(<WeekTemplatePanel athleteId="a" />);
    fireEvent.click(await screen.findByRole("button", { name: /Mardi/ }));
    fireEvent.click(screen.getByRole("button", { name: "Dispo" }));
    fireEvent.click(await screen.findByRole("button", { name: "Matin" }));
    fireEvent.click(screen.getByRole("button", { name: "1 h 30" }));
    await waitFor(() => expect(tables.athlete_week_days[0]).toMatchObject({ dow: 1, available: true, moment: "matin", max_minutes: 90 }));
    expect(tables.athlete_week_days).toHaveLength(1);
    expect(screen.getByText("Dispo 1 h 30 · matin")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Effacer ce jour" }));
    await waitFor(() => expect(tables.athlete_week_days).toHaveLength(0));
  });

  it("écriture refusée : prévient et revient à la base", async () => {
    show(<WeekTemplatePanel athleteId="a" />, {}, { table: "athlete_week_days", op: "upsert" });
    fireEvent.click(await screen.findByRole("button", { name: /Lundi/ }));
    fireEvent.click(screen.getByRole("button", { name: "Dispo" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByText("Non renseigné")).toHaveLength(7));
  });
});

describe("Mon matériel", () => {
  it("oui, non, puis non renseigné au second appui", async () => {
    const tables = show(<EquipmentPanel athleteId="a" />);
    fireEvent.click(await screen.findByRole("button", { name: "SkiErg : non" }));
    await waitFor(() => expect(tables.athlete_equipment[0]).toMatchObject({ item: "skierg", has_access: false }));
    fireEvent.click(screen.getByRole("button", { name: "SkiErg : oui" }));
    await waitFor(() => expect(tables.athlete_equipment[0]).toMatchObject({ item: "skierg", has_access: true }));
    fireEvent.click(screen.getByRole("button", { name: "SkiErg : oui" }));
    await waitFor(() => expect(tables.athlete_equipment).toHaveLength(0));
  });

  it("champ libre enregistré à la sortie du champ", async () => {
    const tables = show(<EquipmentPanel athleteId="a" />);
    const input = await screen.findByLabelText("Autre matériel, ou une précision");
    fireEvent.change(input, { target: { value: " gilet lesté " } });
    fireEvent.blur(input);
    await waitFor(() => expect(tables.athlete_equipment[0]).toMatchObject({ item: "autre", note: "gilet lesté" }));
  });
});

describe("Côté coach", () => {
  it("la fenêtre montre ce qui manque en premier", async () => {
    show(<AvailabilityButton athleteId="a" />, {
      athlete_equipment: [
        { athlete_id: "a", item: "rameur", has_access: true, note: null },
        { athlete_id: "a", item: "sled", has_access: false, note: null },
      ],
    });
    fireEvent.click(screen.getByRole("button", { name: "Dispos et matériel" }));
    const dialog = await screen.findByRole("dialog");
    const terms = await within(dialog).findAllByRole("term");
    expect(terms.map((t) => t.textContent)).toEqual(["N'a pas", "A", "Non renseigné"]);
    expect(within(dialog).getAllByRole("definition")[0]).toHaveTextContent("Sled");
  });

  it("étiquette du jour : rien si non renseigné", () => {
    const { container, rerender } = render(<WeekDayBadge day={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<WeekDayBadge day={{ athlete_id: "a", dow: 6, available: false, moment: null, max_minutes: null, note: "famille" }} />);
    expect(screen.getByText("Indispo chaque semaine")).toBeInTheDocument();
    expect(screen.getByText("famille")).toBeInTheDocument();
  });
});

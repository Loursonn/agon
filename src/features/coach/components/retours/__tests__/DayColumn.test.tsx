/**
 * Garde-fou du Planning semaine : ce que la colonne d'un jour doit TOUJOURS
 * montrer sans clic ni survol. Deux refontes (17/12 et 21/12) ont fait
 * disparaître le wellness sans que rien ne le signale.
 * Un test rouge ici = une info retirée : demander à Hugo avant de l'adapter.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { DayColumn, type DayColumnProps } from "../DayColumn";

vi.mock("@/features/coach/hooks/useOpenLinkedActivity", () => ({ useOpenLinkedActivity: () => () => false }));
vi.mock("@/features/coach/components/seance/SeancePreview", () => ({ useSeancePreview: () => null }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<typeof import("react-router-dom")>()), useNavigate: () => vi.fn() }));
vi.mock("../DayDetailPanel", () => ({ DayDetailPanel: () => <div>détail wellness</div> }));

const wellness = { score: null, fatigue: 4, sommeil: 3, stress: 5, energie: 4, doms: 2 } as DayColumnProps["wellness"];
const show = (over: Partial<DayColumnProps> = {}) =>
  render(<DayColumn date="2026-12-14" workouts={[]} energy={[]} tests={[]} wellness={null} {...over} />);

describe("colonne du jour (Planning semaine)", () => {
  it("wellness : note sur 100 et les 5 réponses, visibles", () => {
    show({ wellness });
    const block = screen.getByRole("button", { name: /Wellness du jour : 72 sur 100/ });
    expect(block.textContent).toContain("72/100");
    expect(block.textContent).toContain("43542");
  });

  it("wellness : le clic ouvre le détail, pas le panneau du jour", () => {
    const onHeaderClick = vi.fn();
    show({ wellness, onHeaderClick });
    fireEvent.click(screen.getByRole("button", { name: /Wellness du jour/ }));
    expect(screen.getByText("détail wellness")).toBeTruthy();
    expect(onHeaderClick).not.toHaveBeenCalled();
  });

  it("wellness hors de l'en-tête : la pastille de thème ne peut plus le pousser dehors", () => {
    show({ wellness, dayTheme: { theme: "haute_intensite" } as never });
    const header = screen.getByText("14").parentElement!;
    expect(header.contains(screen.getByRole("button", { name: /Wellness du jour/ }))).toBe(false);
  });

  it("jour passé sans wellness : « — », jamais un vide", () => {
    show();
    expect(screen.getByTitle("Wellness non rempli").textContent).toContain("—");
  });

  it("jour à venir : rien à attendre, pas de ligne wellness", () => {
    show({ date: "2099-01-05" });
    expect(screen.queryByTitle("Wellness non rempli")).toBeNull();
  });

  it("blessé / malade et événements du jour restent visibles", () => {
    show({ wellness: { ...wellness!, injuryNote: "Genou droit" }, topSlot: <div>Kiné 18h</div> });
    expect(screen.getByText("Blessé / malade")).toBeTruthy();
    expect(screen.getByText("Genou droit")).toBeTruthy();
    expect(screen.getByText("Kiné 18h")).toBeTruthy();
  });

  it("« + » en bas du jour : ajoute à cette date, sans ouvrir le jour", () => {
    const onAddSession = vi.fn(), onHeaderClick = vi.fn();
    show({ onAddSession, onHeaderClick });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une séance le lundi 14 décembre" }));
    expect(onAddSession).toHaveBeenCalledOnce();
    expect(onHeaderClick).not.toHaveBeenCalled();
  });

  it("sans droit d'ajout : pas de « + »", () => {
    show();
    expect(screen.queryByRole("button", { name: /Ajouter une séance/ })).toBeNull();
  });
});

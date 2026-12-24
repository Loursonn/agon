import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1";
const push = {
  availability: "available", device: "off", activating: false,
  env: { userAgent: IPHONE, maxTouchPoints: 5, standalone: true, permission: "default" },
  devices: { data: [] as { platform: string }[] },
  activate: vi.fn(), test: { mutate: vi.fn() },
};
vi.mock("@/features/shared/hooks/usePushNotifications", () => ({
  usePushNotifications: () => push, reloadToLatestVersion: vi.fn(),
}));

import { NotificationsGate } from "../NotificationsGate";
import { openGate } from "@/lib/notificationsGate";

beforeEach(() => {
  openGate();
  Object.assign(push, { availability: "available", device: "off" });
  push.env.standalone = true;
  push.activate.mockReset();
  push.test.mutate.mockReset();
});

describe("NotificationsGate", () => {
  it("Safari : les quatre étapes en images, puis fermeture", () => {
    push.availability = "ios-install";
    push.env.standalone = false;
    render(<NotificationsGate audience="athlete" />);
    expect(screen.getByText("Touche ••• puis Partager")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAccessibleName(/trois points/);
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText("Étape suivante"));
    expect(screen.getByText("Ouvre Agon depuis l'icône")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Étape précédente"));
    expect(screen.getByText("Touche « Ajouter »")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Plus tard"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("activation réussie : le dit, envoie l'essai, reste ouverte jusqu'à Continuer", () => {
    push.activate.mockImplementation((o: { onSuccess: () => void }) => { push.device = "on"; o.onSuccess(); });
    render(<NotificationsGate audience="coach" />);
    expect(screen.getByText("Un athlète vient d'activer ses notifications")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Activer mes notifications"));
    expect(screen.getByText("C'est activé")).toBeInTheDocument();
    expect(push.test.mutate).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByText("Continuer"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("déjà activé : rien", () => {
    push.device = "on";
    render(<NotificationsGate audience="athlete" />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

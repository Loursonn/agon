import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { send, toast } = vi.hoisted(() => ({
  send: vi.fn(),
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));
vi.mock("@/api/notifications", () => ({ sendWellnessNudge: (id: string) => send(id) }));
vi.mock("sonner", () => ({ toast }));

import { WellnessNudgeButton } from "../WellnessNudgeButton";

const wrap = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe("WellnessNudgeButton", () => {
  beforeEach(() => { send.mockReset(); Object.values(toast).forEach((f) => f.mockReset()); });

  it("envoie la relance et confirme", async () => {
    send.mockResolvedValue("ok");
    wrap(<WellnessNudgeButton athleteId="a1" firstName="Léa" />);
    fireEvent.click(screen.getByTestId("wellness-nudge"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Notif envoyée à Léa"));
    expect(send).toHaveBeenCalledWith("a1");
  });

  it("dit pourquoi rien n'est parti", async () => {
    send.mockResolvedValue("no_device");
    wrap(<WellnessNudgeButton athleteId="a1" firstName="Léa" />);
    fireEvent.click(screen.getByTestId("wellness-nudge"));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith("Léa n’a pas activé les notifications sur son téléphone"));
  });

  it("dans une ligne cliquable, le clic ne remonte pas", async () => {
    send.mockResolvedValue("ok");
    const onRow = vi.fn();
    wrap(<div onClick={onRow}><WellnessNudgeButton athleteId="a1" firstName="Léa" inRow /></div>);
    fireEvent.click(screen.getByTestId("wellness-nudge"));
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(onRow).not.toHaveBeenCalled();
  });
});

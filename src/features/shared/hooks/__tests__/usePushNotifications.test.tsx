import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const steps: string[] = [];
const register = vi.fn(async () => { steps.push("serveur"); });
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/api/notifications", async (original) => ({
  ...(await original<typeof import("@/api/notifications")>()),
  getNotificationSettings: async () => ({}), getPushDevices: async () => [],
  registerPushSubscription: () => register(),
}));
let handlesPush = true;
vi.mock("@/lib/push", async (original) => ({
  ...(await original<typeof import("@/lib/push")>()),
  currentPushEnvironment: () => ({ userAgent: "Android", maxTouchPoints: 5, vapidKey: "BKey", permission: "default" }),
  pushAvailability: () => "available",
  pushRegistration: async () => { steps.push("service worker"); return { pushManager: { getSubscription: async () => null } }; },
  workerHandlesPush: async () => handlesPush,
  subscribeThisDevice: async () => { steps.push("abonnement"); return {}; },
  subscriptionKeys: () => ({ endpoint: "https://p/1", p256dh: "k", auth: "a" }),
}));

import { usePushNotifications } from "../usePushNotifications";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);
let answer: NotificationPermission = "granted";

async function ready() {
  const view = renderHook(() => usePushNotifications(), { wrapper });
  await waitFor(() => expect(view.result.current.device).not.toBe("checking"));
  steps.length = 0;
  return view.result;
}

beforeEach(() => {
  handlesPush = true;
  answer = "granted";
  register.mockClear();
  vi.stubGlobal("Notification", { permission: "default", requestPermission: async () => { steps.push("autorisation"); return answer; } });
});
afterEach(() => vi.unstubAllGlobals());

describe("usePushNotifications", () => {
  it("demande l'autorisation dans le clic même, avant toute attente", async () => {
    const result = await ready();
    act(() => {
      result.current.activate();
      expect(steps).toEqual(["autorisation"]);
    });
    await waitFor(() => expect(result.current.device).toBe("on"));
    expect(steps).toEqual(["autorisation", "service worker", "abonnement", "serveur"]);
  });

  it("refus : rien n'est enregistré", async () => {
    answer = "denied";
    const result = await ready();
    const onError = vi.fn();
    act(() => result.current.activate({ onError }));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect((onError.mock.calls[0][0] as Error).message).toBe("denied");
    expect(register).not.toHaveBeenCalled();
  });

  it("ancienne version de l'app : le dit au lieu d'abonner pour rien", async () => {
    handlesPush = false;
    const result = await ready();
    const onError = vi.fn();
    act(() => result.current.activate({ onError }));
    await waitFor(() => expect(onError).toHaveBeenCalled());
    expect(result.current.device).toBe("needs-update");
    expect(register).not.toHaveBeenCalled();
  });
});

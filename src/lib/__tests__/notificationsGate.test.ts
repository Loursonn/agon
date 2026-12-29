import { describe, expect, it } from "vitest";
import {
  GATE_REOPEN_MS, dismissGate, gateSession, gateView, gateVisibility, openGate, type GateInput,
} from "../notificationsGate";

const input = (over: Partial<GateInput> = {}): GateInput => ({
  availability: "available", permission: "default", device: "checking", standalone: true, platform: "ios",
  registered: [], ...over,
});

describe("gateView", () => {
  it("iPhone : guide dans Safari, activation depuis l'écran d'accueil", () => {
    expect(gateView(input({ availability: "ios-install", device: "off", standalone: false }))).toBe("ios-guide");
    expect(gateView(input())).toBe("activate");
  });

  it("jamais une fois activé, ni là où c'est impossible", () => {
    expect(gateView(input({ device: "on", permission: "granted" }))).toBeNull();
    expect(gateView(input({ availability: "unsupported" }))).toBeNull();
    expect(gateView(input({ availability: "not-configured" }))).toBeNull();
    expect(gateView(input({ device: "no-worker", permission: "granted" }))).toBeNull();
    // Autorisé, vérification en cours : on attend de savoir.
    expect(gateView(input({ permission: "granted" }))).toBeNull();
    expect(gateView(input({ permission: "granted", device: "off" }))).toBe("activate");
  });

  it("onglet du navigateur : rien si ce téléphone est déjà activé dans l'app installée", () => {
    const tab = { availability: "ios-install" as const, device: "off" as const, standalone: false };
    expect(gateView(input({ ...tab, registered: null }))).toBeNull();
    expect(gateView(input({ ...tab, registered: ["ios"] }))).toBeNull();
    expect(gateView(input({ ...tab, registered: ["ios"], forced: true }))).toBe("ios-guide");
    expect(gateView(input({ ...tab, registered: ["desktop"] }))).toBe("ios-guide");
    // Dans l'app installée, un ancien abonnement iPhone ne suffit pas.
    expect(gateView(input({ registered: ["ios"] }))).toBe("activate");
  });

  it("ordinateur : rien si un appareil est déjà activé", () => {
    const pc = { platform: "desktop" as const, standalone: false };
    expect(gateView(input(pc))).toBe("activate");
    expect(gateView(input({ ...pc, registered: ["ios"] }))).toBeNull();
  });

  it("Android : installer d'abord ; refus et vieille version ont leur écran", () => {
    expect(gateView(input({ platform: "android", standalone: false }))).toBe("android-guide");
    expect(gateView(input({ platform: "android" }))).toBe("activate");
    expect(gateView(input({ availability: "denied", permission: "denied", device: "off" }))).toBe("denied");
    expect(gateView(input({ device: "needs-update" }))).toBe("needs-update");
  });
});

describe("« Plus tard »", () => {
  it("ferme jusqu'à la prochaine ouverture", () => {
    dismissGate();
    expect(gateSession()).toEqual({ dismissed: true, forced: false });
    gateVisibility(true, 0);
    gateVisibility(false, GATE_REOPEN_MS - 1);
    expect(gateSession().dismissed).toBe(true);
    gateVisibility(true, 0);
    gateVisibility(false, GATE_REOPEN_MS);
    expect(gateSession().dismissed).toBe(false);
  });

  it("les réglages peuvent la rouvrir", () => {
    dismissGate();
    openGate();
    expect(gateSession()).toEqual({ dismissed: false, forced: true });
  });
});

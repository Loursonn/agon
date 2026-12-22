import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useBackToClose } from "../useBackToClose";

const stack = () => (window.history.state as { agonOverlays?: string[] } | null)?.agonOverlays ?? [];
const back = async () => { await act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 30)); }); };
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

beforeEach(() => window.history.pushState({ key: "page", idx: 4 }, "", "/athlete/program"));
afterEach(settle);

describe("useBackToClose", () => {
  it("garde l'adresse et l'état du routeur, et ferme au retour", async () => {
    const onClose = vi.fn();
    const h = renderHook(() => useBackToClose(onClose));
    expect(window.location.pathname).toBe("/athlete/program");
    expect(window.history.state).toMatchObject({ key: "page", idx: 4 });
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
    h.unmount();
    await settle();
    expect(window.history.state).toEqual({ key: "page", idx: 4 });
  });

  it("deux fenêtres empilées se ferment une par une", async () => {
    const closeDrawer = vi.fn();
    const closeExercise = vi.fn();
    const drawer = renderHook(() => useBackToClose(closeDrawer));
    const exercise = renderHook(() => useBackToClose(closeExercise));
    await back();
    expect(closeExercise).toHaveBeenCalledTimes(1);
    expect(closeDrawer).not.toHaveBeenCalled();
    exercise.unmount();
    await settle();
    await back();
    expect(closeDrawer).toHaveBeenCalledTimes(1);
    drawer.unmount();
  });

  it("fermée par l'écran, elle retire son entrée sans fermer celle du dessous", async () => {
    const closeDrawer = vi.fn();
    const drawer = renderHook(() => useBackToClose(closeDrawer));
    const exercise = renderHook(() => useBackToClose(vi.fn()));
    expect(stack()).toHaveLength(2);
    exercise.unmount();
    await waitFor(() => expect(stack()).toHaveLength(1));
    expect(closeDrawer).not.toHaveBeenCalled();
    drawer.unmount();
    await waitFor(() => expect(stack()).toHaveLength(0));
  });

  it("après un rechargement fenêtre ouverte, le retour ferme toujours la suivante", async () => {
    // Module rechargé : le compteur repart de zéro, l'état du navigateur reste.
    const first = renderHook(() => useBackToClose(vi.fn()));
    vi.resetModules();
    const { useBackToClose: reloaded } = await import("../useBackToClose");
    await settle();
    const onClose = vi.fn();
    const next = renderHook(() => reloaded(onClose));
    expect(new Set(stack()).size).toBe(2);
    await back();
    expect(onClose).toHaveBeenCalledTimes(1);
    next.unmount();
    first.unmount();
  });

  it("ne revient pas en arrière si la fermeture a changé de page", async () => {
    const h = renderHook(() => useBackToClose(vi.fn()));
    window.history.replaceState({ key: "seance" }, "", "/athlete/program/workout/w1");
    h.unmount();
    await settle();
    expect(window.location.pathname).toBe("/athlete/program/workout/w1");
  });
});

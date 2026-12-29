import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useScrollToHash } from "../useScrollToHash";

let grow: () => void = () => {};
const scroll = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  scroll.mockClear();
  vi.stubGlobal("ResizeObserver", class {
    private on = false;
    constructor(cb: () => void) { grow = () => { if (this.on) cb(); }; }
    observe() { this.on = true; }
    disconnect() { this.on = false; }
  });
  document.body.innerHTML = '<div id="ma-semaine"></div>';
  document.getElementById("ma-semaine")!.scrollIntoView = scroll;
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("useScrollToHash", () => {
  it("se recale quand la page grandit, puis s'arrête", () => {
    renderHook(() => useScrollToHash("#ma-semaine"));
    vi.advanceTimersByTime(200);
    expect(scroll).toHaveBeenCalledTimes(1);
    grow();
    expect(scroll).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(3000);
    grow();
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("rend la main dès que la personne touche l'écran", () => {
    renderHook(() => useScrollToHash("#ma-semaine"));
    vi.advanceTimersByTime(200);
    window.dispatchEvent(new Event("touchstart"));
    grow();
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("ne fait rien sans ancre", () => {
    renderHook(() => useScrollToHash(""));
    vi.advanceTimersByTime(4000);
    expect(scroll).not.toHaveBeenCalled();
  });
});

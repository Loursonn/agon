import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { RELOAD_GAP_MS, claimAutoReload, isChunkLoadError } from "@/lib/chunkReload";
import vercel from "../../../vercel.json";

const SAFARI = "'text/html' is not a valid JavaScript MIME type for module script 'https://x/assets/CoachShell-a.js'.";
function Boom({ message }: { message: string }): never { throw new Error(message); }

beforeEach(() => { sessionStorage.clear(); vi.spyOn(console, "error").mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

describe("isChunkLoadError", () => {
  it.each([
    SAFARI,
    "Importing a module script failed.",
    "Failed to fetch dynamically imported module: https://x/assets/a.js",
    "error loading dynamically imported module: https://x/assets/a.js",
  ])("reconnaît « %s »", (m) => expect(isChunkLoadError(new Error(m))).toBe(true));
  it("laisse les vraies erreurs de l'app", () => {
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});

describe("claimAutoReload", () => {
  it("une fois, puis plus avant le délai ; jamais hors ligne", () => {
    expect(claimAutoReload(sessionStorage, 1_000_000, false)).toBe(false);
    expect(claimAutoReload(sessionStorage, 1_000_000, true)).toBe(true);
    expect(claimAutoReload(sessionStorage, 1_000_000 + RELOAD_GAP_MS - 1, true)).toBe(false);
    expect(claimAutoReload(sessionStorage, 1_000_000 + RELOAD_GAP_MS, true)).toBe(true);
  });
});

describe("AppErrorBoundary", () => {
  it("fichier disparu : recharge seul une fois, puis propose le bouton", () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    const first = render(<AppErrorBoundary reload={reload}><Boom message={SAFARI} /></AppErrorBoundary>);
    expect(reload).toHaveBeenCalledExactlyOnceWith(false);
    expect(screen.getByText("Mise à jour d'Agon…")).toBeInTheDocument();
    first.unmount();

    render(<AppErrorBoundary reload={reload}><Boom message={SAFARI} /></AppErrorBoundary>);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/MIME/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recharger" }));
    expect(reload).toHaveBeenLastCalledWith(true);
  });

  it("autre erreur : pas de rechargement tout seul, message et bouton", () => {
    const reload = vi.fn().mockResolvedValue(undefined);
    render(<AppErrorBoundary reload={reload}><Boom message="Oups" /></AppErrorBoundary>);
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText("Oups")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recharger" }));
    expect(reload).toHaveBeenLastCalledWith(false);
  });
});

describe("vercel.json", () => {
  it("un fichier /assets/ disparu ne reçoit pas la page d'accueil", () => {
    const re = new RegExp(`^${vercel.rewrites[0].source}$`);
    expect(re.test("/assets/CoachShell-B2EEnNXV.js")).toBe(false);
    for (const p of ["/", "/coach", "/athlete/bilan", "/coach/athletes/1/suivi"]) expect(re.test(p)).toBe(true);
  });
});

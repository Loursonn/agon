import { describe, expect, it, vi } from "vitest";
import { makeProbe, startConnectivityCheck, type ConnectivityDeps } from "../connectivity";

function setup(online: boolean, probeOk: boolean) {
  let state = online;
  const listeners: ((o: boolean) => void)[] = [];
  let onReturn: () => void = () => {};
  const probe = vi.fn(async () => probeOk);
  const deps: ConnectivityDeps = {
    isOnline: () => state,
    setOnline: (o) => { state = o; listeners.forEach((l) => l(o)); },
    subscribe: (cb) => { listeners.push(cb); return () => {}; },
    probe,
    onReturn: (cb) => { onReturn = cb; },
    setInterval: () => 0,
  };
  return { deps, probe, get state() { return state; }, goOffline: () => deps.setOnline(false), back: () => onReturn() };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("startConnectivityCheck", () => {
  it("le navigateur dit hors ligne mais le serveur répond : repasse en ligne", async () => {
    const t = setup(false, true);
    startConnectivityCheck(t.deps);
    await flush();
    expect(t.state).toBe(true);
  });

  it("vraiment hors ligne : reste hors ligne", async () => {
    const t = setup(false, false);
    startConnectivityCheck(t.deps);
    await flush();
    expect(t.state).toBe(false);
  });

  it("en ligne : n'interroge pas le serveur", async () => {
    const t = setup(true, true);
    startConnectivityCheck(t.deps);
    await flush();
    expect(t.probe).not.toHaveBeenCalled();
  });

  it("passage hors ligne puis retour sur l'onglet : revérifie", async () => {
    const t = setup(true, false);
    startConnectivityCheck(t.deps);
    t.goOffline();
    await flush();
    expect(t.state).toBe(false);
    t.probe.mockResolvedValue(true);
    t.back();
    await flush();
    expect(t.state).toBe(true);
  });
});

describe("makeProbe", () => {
  it("toute réponse HTTP compte comme réseau, une erreur réseau non", async () => {
    const ok = makeProbe("https://x.supabase.co/", vi.fn(async () => new Response("", { status: 401 })) as unknown as typeof fetch);
    expect(await ok()).toBe(true);
    const ko = makeProbe("https://x.supabase.co", vi.fn(async () => { throw new TypeError("Failed to fetch"); }) as unknown as typeof fetch);
    expect(await ko()).toBe(false);
    expect(await makeProbe(undefined)()).toBe(false);
  });
});

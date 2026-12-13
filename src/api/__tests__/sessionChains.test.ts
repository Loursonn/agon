import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "../client";
import {
  deleteSessionChain, detachFromSessionChain, listSessionChains, moveSessionChain, setSessionChain,
} from "../sessionChains";

afterEach(() => setDbForTests(null));

const chainRow = {
  id: "c1", athlete_id: "a1", day: "2026-12-18", created_at: "2026-12-13T10:00:00Z",
  items: [{ kind: "workout", sessionId: "plio", warmup: true }, { kind: "energy", assignmentId: "e1", restBeforeMin: 5 }],
};

describe("sessionChains", () => {
  it("lit les enchaînements de la plage", async () => {
    setDbForTests(fakeDb({ session_chains: [chainRow, { ...chainRow, id: "c2", day: "2026-12-25" }, { ...chainRow, id: "c3", athlete_id: "a2" }] }).db);
    const list = await listSessionChains("a1", "2026-12-14", "2026-12-20");
    expect(list).toEqual([{
      id: "c1", athleteId: "a1", day: "2026-12-18",
      items: [
        { kind: "workout", sessionId: "plio", warmup: true, restBeforeMin: null },
        { kind: "energy", assignmentId: "e1", warmup: false, restBeforeMin: 5 },
      ],
    }]);
  });

  it("lève si la lecture échoue", async () => {
    setDbForTests(fakeDb({}, { table: "session_chains", op: "select" }).db);
    await expect(listSessionChains("a1", "2026-12-14", "2026-12-20")).rejects.toThrow("Lecture des séances enchaînées impossible");
  });

  it("passe par les RPC pour écrire", async () => {
    const calls: [string, Record<string, unknown>][] = [];
    const rec = (name: string, ret: unknown = null) => (args: Record<string, unknown>) => { calls.push([name, args]); return ret; };
    setDbForTests(fakeDb({}, undefined, {
      set_session_chain: rec("set", chainRow),
      delete_session_chain: rec("delete"),
      detach_from_session_chain: rec("detach"),
      move_session_chain: rec("move", chainRow),
    }).db);
    const c = await setSessionChain({ athleteId: "a1", day: "2026-12-18", items: [{ kind: "workout", sessionId: "plio" }, { kind: "energy", assignmentId: "e1" }] });
    expect(c.id).toBe("c1");
    await detachFromSessionChain("c1", "workout:plio");
    await moveSessionChain("c1", "2026-12-19");
    await deleteSessionChain("c1");
    expect(calls.map(([n]) => n)).toEqual(["set", "detach", "move", "delete"]);
    expect(calls[0][1]).not.toHaveProperty("p_chain_id");
    expect(calls[1][1]).toEqual({ p_chain_id: "c1", p_key: "workout:plio" });
  });
});

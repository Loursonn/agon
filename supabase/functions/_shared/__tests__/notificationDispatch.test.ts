import { describe, expect, it } from "vitest";
import { dispatchAll, type DispatchDeps } from "../notificationDispatch";

function fakeDeps(outcomes: Record<string, "ok" | "gone" | "failed" | "throw">) {
  const reports: unknown[][] = [];
  const sent: Array<{ endpoint: string; message: unknown }> = [];
  const deps: DispatchDeps = {
    subscriptions: async (userId) =>
      Object.keys(outcomes).filter((e) => e.startsWith(userId)).map((endpoint) => ({ endpoint, p256dh: "k", auth: "a" })),
    send: async (sub, message) => {
      sent.push({ endpoint: sub.endpoint, message });
      const o = outcomes[sub.endpoint];
      if (o === "throw") throw new Error("réseau");
      return o;
    },
    report: async (...args) => { reports.push(args); },
  };
  return { deps, reports, sent };
}

describe("dispatchAll", () => {
  it("envoie à chaque appareil et rend compte par adresse", async () => {
    const { deps, reports, sent } = fakeDeps({ "u1/a": "ok", "u1/b": "gone", "u1/c": "throw", "u2/a": "failed" });
    const r = await dispatchAll([
      { log_id: "L1", user_id: "u1", kind: "coach", parts: { count: 1, authors: ["Agon"] } },
      { log_id: "L2", user_id: "u2", kind: "wellness2", parts: {} },
    ], deps);
    expect(r).toEqual({ notifications: 2, delivered: 1, gone: 1, failed: 2 });
    expect(reports[0]).toEqual(["L1", 1, ["u1/a"], ["u1/b"], ["u1/c"]]);
    expect(reports[1]).toEqual(["L2", 0, [], [], ["u2/a"]]);
    expect((sent[0].message as { title: string }).title).toBe("Nouveau retour");
  });

  it("rien à dire : aucun envoi, compte rendu à 0 (ne compte pas dans le plafond)", async () => {
    const { deps, reports, sent } = fakeDeps({ "u1/a": "ok" });
    const r = await dispatchAll([{ log_id: "L1", user_id: "u1", kind: "morning", parts: { wellness: false, missed: [] } }], deps);
    expect(sent).toHaveLength(0);
    expect(reports[0]).toEqual(["L1", 0, [], [], []]);
    expect(r.delivered).toBe(0);
  });
});

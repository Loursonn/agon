import { afterEach, describe, expect, it, vi } from "vitest";
import { setDbForTests } from "@/api/client";
import { calendarErrorMessage, getCalendarStatus, getOwnedCalendars, syncCalendar } from "@/api/calendar";

const setup = (target: string | null, invoke = vi.fn(async () => ({ data: { ok: true }, error: null as unknown }))) => {
  const rpc = vi.fn(async (fn: string) => ({ data: fn === "calendar_status" ? [] : target, error: null }));
  setDbForTests({ rpc, functions: { invoke } } as never);
  return { rpc, invoke };
};
afterEach(() => setDbForTests(null));

describe("api/calendar", () => {
  it("coach sans agenda : aucune fonction appelée", async () => {
    const { rpc, invoke } = setup(null);
    await syncCalendar({ appointmentId: "a1" });
    expect(rpc).toHaveBeenCalledWith("calendar_sync_target", { p_appointment: "a1" });
    expect(invoke).not.toHaveBeenCalled();
    expect(await getCalendarStatus()).toBeNull();
  });

  it("coach avec agenda : synchro demandée ; une panne ne remonte jamais", async () => {
    const { invoke } = setup("c1", vi.fn(async () => ({ data: null, error: new Error("panne") })) as never);
    await expect(syncCalendar({ coachId: "c1" })).resolves.toBeUndefined();
    expect(invoke).toHaveBeenCalledWith("google-calendar", { body: { action: "sync", coach_id: "c1" } });
  });

  it("refus de la fonction : message clair", async () => {
    setup(null, vi.fn(async () => ({ data: null, error: { message: "non-2xx", context: { json: async () => ({ error: "reconnexion" }) } } })) as never);
    const e = await getOwnedCalendars().catch((x: unknown) => x);
    expect(calendarErrorMessage(e)).toMatch(/Reconnecte/);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { ApiError, setDbForTests } from "@/api/client";
import {
  appointmentErrorMessage, getAthleteAppointments, getBookingSettings, getFreeSlots, isSlotTaken, pickSlot, proposeAppointment, saveBookingSettings,
  DEFAULT_BOOKING_SETTINGS,
} from "@/api/appointments";

afterEach(() => setDbForTests(null));

describe("api/appointments", () => {
  it("rendez-vous de l'athlète : sans les annulés, prénom du coach à plat", async () => {
    const row = (p: object) => ({ id: "1", athlete_id: "a", status: "propose", starts_at: "2099-01-09T09:00:00Z", coach: { first_name: null, full_name: "Hugo Demo" }, series: { active: true }, ...p });
    setDbForTests(fakeDb({ appointments: [row({}), row({ id: "2", status: "annule" }), row({ id: "3", athlete_id: "b" })] }).db);
    const list = await getAthleteAppointments("a");
    expect(list.map((a) => a.id)).toEqual(["1"]);
    expect(list[0]).toMatchObject({ coach_name: "Hugo", series_active: true });
    expect(list[0]).not.toHaveProperty("coach");
  });

  it("lecture en panne : lève, jamais une liste vide", async () => {
    setDbForTests(fakeDb({}, { table: "appointments", op: "select" }).db);
    await expect(getAthleteAppointments("a")).rejects.toThrow(/rendez-vous/);
  });

  it("disponibilités : null au départ, puis ce qui est enregistré", async () => {
    const { db } = fakeDb({});
    setDbForTests(db);
    expect(await getBookingSettings("c")).toBeNull();
    await saveBookingSettings("c", { ...DEFAULT_BOOKING_SETTINGS, open: true, hours: [{ dow: 5, start: "09:00", end: "19:00" }] });
    expect(await getBookingSettings("c")).toMatchObject({ open: true, duration_min: 45 });
  });

  it("écritures : arguments des RPC", async () => {
    const calls: Record<string, unknown>[] = [];
    setDbForTests(fakeDb({}, undefined, {
      appointment_propose: (a) => { calls.push(a); },
      appointment_pick: (a) => { calls.push(a); },
      appointment_slots: (a) => { calls.push(a); return []; },
    }).db);
    await proposeAppointment("a", { startsAt: "2099-01-09T09:00:00Z", minutes: 45, title: "Point", videoMode: "telephone", videoUrl: null, note: null }, "Europe/Paris", true);
    await pickSlot("1", "2099-01-09T10:00:00Z");
    await getFreeSlots({ appointmentId: "1" });
    expect(calls[0]).toMatchObject({ p_athlete: "a", p_minutes: 45, p_video_mode: "telephone", p_timezone: "Europe/Paris", p_weekly: true });
    expect(calls[1]).toEqual({ p_id: "1", p_starts_at: "2099-01-09T10:00:00Z" });
    expect(calls[2]).toEqual({ p_appointment: "1" });
  });

  it("créneau pris entre-temps : message clair", () => {
    const e = new ApiError("Réservation impossible", { message: "x", code: "RDV01" });
    expect(isSlotTaken(e)).toBe(true);
    expect(appointmentErrorMessage(e)).toBe("Ce créneau vient d'être pris, choisis-en un autre.");
    expect(appointmentErrorMessage(new Error("réseau"))).toMatch(/connexion/);
  });
});

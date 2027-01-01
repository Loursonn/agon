import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_BOOKING_SETTINGS, type Appointment } from "@/api/appointments";
import {
  appointmentWhen, appointmentWhenShort, appointmentsOn, bookingSettingsError, joinUrl, liveStatus, nextAppointment, nextByAthlete,
  normalizeVideoUrl, pendingProposals, slotsByDay, timeInput, toInstant,
} from "@/lib/appointments";
import { appointmentVisibility, appointmentWindow, closeAppointmentWindow, openAppointment, postponeAppointment } from "@/lib/appointmentWindow";

/** Espaces insécables comptés comme des espaces. */
const plain = (s: string) => s.replace(/\u00a0/g, " ");

const NOW = Date.parse("2027-01-05T12:00:00Z");
const rdv = (p: Partial<Appointment>): Appointment => ({
  id: "r", coach_id: "c", athlete_id: "a", series_id: null, title: "Point hebdo",
  starts_at: "2027-01-09T09:00:00Z", ends_at: "2027-01-09T09:45:00Z", status: "propose",
  video_mode: "lien", video_url: "https://visio.example/x", note: null, reply_note: null, coach_name: "Hugo", series_active: false, ...p,
});

describe("dates en toutes lettres", () => {
  it("heure d'hiver, heure d'été, premier du mois", () => {
    expect(plain(appointmentWhen("2027-01-09T09:00:00Z", "Europe/Paris"))).toBe("samedi 9 janvier à 10 h");
    expect(plain(appointmentWhen("2027-04-03T08:30:00Z", "Europe/Paris"))).toBe("samedi 3 avril à 10 h 30");
    expect(plain(appointmentWhen("2027-05-01T07:00:00Z", "Europe/Paris"))).toBe("samedi 1er mai à 9 h");
    expect(plain(appointmentWhenShort("2027-01-09T09:00:00Z", "Europe/Paris"))).toBe("sam. 9 janv., 10 h");
  });
  it("même instant, autre fuseau", () => {
    expect(plain(appointmentWhen("2027-01-09T23:30:00Z", "Indian/Reunion"))).toBe("dimanche 10 janvier à 3 h 30");
  });
});

describe("prochain rendez-vous", () => {
  it("le plus proche encore actif ; un refus ne sort que s'il n'y a rien d'autre", () => {
    const refused = rdv({ id: "non", status: "refuse", starts_at: "2027-01-06T09:00:00Z" });
    const later = rdv({ id: "loin", starts_at: "2027-01-16T09:00:00Z", ends_at: "2027-01-16T09:45:00Z" });
    expect(nextAppointment([later, rdv({ id: "proche", status: "confirme" }), refused], NOW)?.id).toBe("proche");
    expect(nextAppointment([refused], NOW)?.id).toBe("non");
    expect(nextAppointment([rdv({ status: "refuse", starts_at: "2026-12-01T09:00:00Z" })], NOW)).toBeNull();
    expect(nextByAthlete([rdv({ athlete_id: "b" }), refused], NOW).get("b")?.id).toBe("r");
  });
  it("une proposition dépassée n'attend plus de réponse", () => {
    const old = rdv({ starts_at: "2027-01-05T10:00:00Z", ends_at: "2027-01-05T10:45:00Z" });
    expect(liveStatus(old, NOW)).toBe("passe");
    expect(pendingProposals([old, rdv({ id: "ok" })], NOW).map((a) => a.id)).toEqual(["ok"]);
    expect(nextAppointment([old], NOW)).toBeNull();
  });
  it("jour de l'appareil, annulés cachés", () => {
    const day = new Date("2027-01-09T09:00:00Z");
    const iso = `${day.getFullYear()}-01-${String(day.getDate()).padStart(2, "0")}`;
    expect(appointmentsOn([rdv({}), rdv({ status: "annule" })], iso)).toHaveLength(1);
  });
  it("lien : ni au téléphone, ni une fois refusé", () => {
    const soon = { starts_at: "2099-01-09T09:00:00Z", ends_at: "2099-01-09T09:45:00Z" };
    expect(joinUrl(rdv(soon))).toBe("https://visio.example/x");
    expect(joinUrl(rdv({ ...soon, video_mode: "telephone" }))).toBeNull();
    expect(joinUrl(rdv({ ...soon, status: "refuse" }))).toBeNull();
  });
});

describe("saisie", () => {
  it("jour et heure aller-retour", () => {
    expect(timeInput(toInstant("2027-03-28", "10:15")!)).toBe("10:15");
    expect(toInstant("2027-03-28", "")).toBeNull();
  });
  it("lien de visio : https seulement", () => {
    expect(normalizeVideoUrl(" meet.google.com/abc ")).toBe("https://meet.google.com/abc");
    expect(normalizeVideoUrl("http://meet.google.com/abc")).toBeNull();
    expect(normalizeVideoUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeVideoUrl("")).toBeNull();
  });
  it("créneaux rangés par jour", () => {
    const s = (iso: string) => ({ starts_at: iso, ends_at: iso });
    expect(slotsByDay([s("2027-01-10T10:00:00Z"), s("2027-01-09T10:00:00Z"), s("2027-01-09T11:00:00Z")]).map((d) => d.slots.length)).toEqual([2, 1]);
  });
  it("disponibilités : ordre, chevauchement, ouvert sans plage", () => {
    const base = { ...DEFAULT_BOOKING_SETTINGS, open: true };
    expect(bookingSettingsError(base)).toMatch(/au moins une plage/);
    expect(bookingSettingsError({ ...base, hours: [{ dow: 4, start: "20:00", end: "16:00" }] })).toMatch(/Vendredi/);
    expect(bookingSettingsError({ ...base, hours: [{ dow: 5, start: "09:00", end: "12:00" }, { dow: 5, start: "11:00", end: "13:00" }] })).toMatch(/chevauchent/);
    expect(bookingSettingsError({ ...base, hours: [{ dow: 5, start: "09:00", end: "12:00" }, { dow: 5, start: "12:00", end: "13:00" }] })).toBeNull();
  });
});

describe("fenêtre", () => {
  afterEach(closeAppointmentWindow);
  it("« Plus tard » tient jusqu'à la prochaine ouverture (30 min en arrière-plan)", () => {
    openAppointment("x");
    postponeAppointment("x");
    expect(appointmentWindow().openId).toBeNull();
    appointmentVisibility(true, 0);
    appointmentVisibility(false, 60_000);
    expect(appointmentWindow().later.has("x")).toBe(true);
    appointmentVisibility(true, 0);
    appointmentVisibility(false, 31 * 60_000);
    expect(appointmentWindow().later.size).toBe(0);
  });
});

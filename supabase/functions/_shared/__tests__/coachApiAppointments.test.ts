/** Rendez-vous de l'assistant : proposition, application, annulation, lecture. */
import { describe, expect, it } from "vitest";
import { applyDraft, parseUndo, UndoConflict, undoSteps } from "../coachApiApply";
import { type AppointmentRow, type BookingDefaults, buildAppointments } from "../coachApiAppointments";
import { validateDraft } from "../coachApiOps";
import { fakeDb, type Row } from "./fakeDb";

const A = "athlete-1";
const COACH = "coach-1";
const booking: BookingDefaults = {
  timezone: "Europe/Paris", minutes: 45, video: "lien", video_url: "https://example.com/coach", canMeet: false,
  now: new Date("2027-01-04T11:00:00Z"), // 12 h à Paris
};
const op = { op: "propose_appointment", date: "2027-01-12", time: "18:00" };

function validate(ops: unknown[], b: BookingDefaults | undefined = booking) {
  return validateDraft({ kind: "rendez_vous", title: "Point", ops }, { prog: [], newId: () => "n", booking: b });
}
const errorOf = (ops: unknown[], b?: BookingDefaults) => {
  const r = validate(ops, b);
  return r.ok ? null : r.error;
};
const opsOf = (ops: unknown[], b?: BookingDefaults) => {
  const r = validate(ops, b);
  if (!r.ok) throw new Error(r.error);
  return r.value.ops;
};

describe("validation", () => {
  it("les réglages du coach complètent", () => {
    expect(opsOf([op])).toEqual([{
      ...op, timezone: "Europe/Paris", minutes: 45, title: "Point hebdo", video: "lien", video_url: "https://example.com/coach", note: null,
    }]);
  });

  it("téléphone : pas de lien ; Meet par défaut sans agenda relié : lien", () => {
    expect(opsOf([{ ...op, video: "telephone" }])[0]).toMatchObject({ video: "telephone", video_url: null });
    expect(opsOf([op], { ...booking, video: "meet", video_url: null })[0]).toMatchObject({ video: "lien", video_url: null });
    expect(opsOf([op], { ...booking, video: "meet", canMeet: true })[0]).toMatchObject({ video: "meet", video_url: null });
  });

  it.each([
    [{ ...op, date: "2027-02-30" }, "ops[0].date"],
    [{ ...op, time: "18h" }, "ops[0].time"],
    [{ ...op, date: "2027-01-04", time: "12:00" }, "déjà passée"],
    [{ ...op, date: "2027-06-01" }, "90 jours"],
    [{ ...op, minutes: 5 }, "ops[0].minutes"],
    [{ ...op, video: "meet" }, "agenda Google"],
    [{ ...op, video_url: "http://example.com" }, "https://"],
    [{ ...op, video: "telephone", video_url: "https://example.com" }, "ops[0].video_url"],
    [{ ...op, athlete: "x" }, "champ inconnu"],
    [{ op: "autre" }, "ops[0].op"],
  ])("refuse %o", (bad, message) => expect(errorOf([bad])).toContain(message));

  it("deux rendez-vous à la même heure, ou avec soi-même : refusé", () => {
    expect(errorOf([op, { ...op, time: "18:30" }])).toContain("même heure");
    expect(errorOf([op, { ...op, time: "18:45" }])).toBeNull();
    const self = validateDraft({ kind: "rendez_vous", title: "x", ops: [op] }, { prog: [], newId: () => "n" });
    expect(self.ok).toBe(false);
  });
});

const rpcs = {
  coach_api_appointment_propose: (args: Row, tables: Record<string, Row[]>) => {
    const row = { id: "r1", coach_id: args.p_coach, athlete_id: args.p_athlete, status: "propose", starts_at: "2027-01-12T17:00:00+00:00" };
    (tables.appointments ??= []).push(row);
    return row;
  },
  coach_api_appointment_cancel: (args: Row, tables: Record<string, Row[]>) => {
    const row = tables.appointments.find((r) => r.id === args.p_id)!;
    row.status = "annule";
    return row;
  },
};

async function applied() {
  const f = fakeDb({}, undefined, rpcs);
  const res = await applyDraft({ db: f.db, athleteId: A, coachId: COACH, kind: "rendez_vous", ops: opsOf([op]) });
  return { ...f, undo: parseUndo(JSON.parse(JSON.stringify(res.undo))) };
}

describe("application et annulation", () => {
  it("propose, puis annule tant que l'athlète n'a pas répondu", async () => {
    const f = await applied();
    expect(f.undo).toEqual([{ t: "appointment", id: "r1", starts_at: "2027-01-12T17:00:00+00:00" }]);
    expect((await undoSteps(f.db, A, COACH, f.undo)).kept).toBe(0);
    expect(f.tables.appointments[0].status).toBe("annule");
  });

  it("accepté ou déplacé depuis : demande confirmation", async () => {
    const f = await applied();
    f.tables.appointments[0].status = "confirme";
    await expect(undoSteps(f.db, A, COACH, f.undo)).rejects.toBeInstanceOf(UndoConflict);
    f.tables.appointments[0].status = "propose";
    f.tables.appointments[0].starts_at = "2027-01-13T17:00:00Z";
    await expect(undoSteps(f.db, A, COACH, f.undo)).rejects.toBeInstanceOf(UndoConflict);
    await undoSteps(f.db, A, COACH, f.undo, true);
    expect(f.tables.appointments[0].status).toBe("annule");
  });

  it("un rendez-vous passé reste, celui d'un autre coach aussi", async () => {
    const f = await applied();
    f.tables.appointments[0].status = "passe";
    expect((await undoSteps(f.db, A, COACH, f.undo)).kept).toBe(1);
    f.tables.appointments[0].status = "propose";
    await undoSteps(f.db, A, "autre-coach", f.undo);
    expect(f.tables.appointments[0].status).toBe("propose");
  });

  it("heure prise : rien ne reste, message clair", async () => {
    const f = fakeDb();
    f.db.rpc = () => Promise.resolve({ data: null, error: { code: "RDV01", message: "x" } });
    await expect(applyDraft({ db: f.db, athleteId: A, coachId: COACH, kind: "rendez_vous", ops: opsOf([op]) }))
      .rejects.toThrow("mardi 12 janvier à 18\u00a0h : un autre rendez-vous confirmé occupe cette heure");
  });
});

describe("lecture", () => {
  const row: AppointmentRow = {
    id: "r1", athlete_id: A, title: "Point hebdo", starts_at: "2027-07-13T16:00:00Z", ends_at: "2027-07-13T16:45:00Z",
    timezone: "Europe/Paris", status: "propose", video_mode: "lien", video_url: "https://example.com/a", series_id: "s1",
  };

  it("jour et heure du coach, état et lien", () => {
    expect(buildAppointments([row], new Map([[A, "Léa"]]))).toEqual([{
      id: "r1", athlete_id: A, prenom: "Léa", titre: "Point hebdo", date: "2027-07-13", heure: "18:00", fuseau: "Europe/Paris",
      duree_min: 45, etat: "en_attente", appel: "visio", lien: "https://example.com/a", point_hebdo: true,
    }]);
  });

  it("ni athlète sans accord, ni mot laissé, ni lien pour un appel", () => {
    expect(buildAppointments([row], new Map())).toEqual([]);
    const out = buildAppointments([{ ...row, video_mode: "telephone", reply_note: "secret" } as AppointmentRow], new Map([[A, "Léa"]]));
    expect(out[0]).toMatchObject({ appel: "telephone", lien: null });
    expect(JSON.stringify(out)).not.toContain("secret");
  });
});

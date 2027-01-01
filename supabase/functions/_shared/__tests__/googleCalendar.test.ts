import { beforeEach, describe, expect, it, vi } from "vitest";
import { GoogleCalendar } from "../calendar/google";
import { handleCalendar, type CalendarDeps } from "../calendar/handler";
import { candidates, dayIn, eventTitle, syncCoach, weeklyInterval } from "../calendar/sync";
import { fakeCalendarDb, type FakeLink } from "./fakeCalendarDb";
import { FakeGoogle } from "./fakeGoogle";

const CAL = "coach@example.com";
const DAY = 86_400_000;
/** 10 h UTC, dans n jours. */
const at = (n: number, h = 10) => { const d = new Date(Date.now() + n * DAY); d.setUTCHours(h, 0, 0, 0); return d.toISOString(); };
const plus = (iso: string, min = 45) => new Date(Date.parse(iso) + min * 60_000).toISOString();

const link = (p: Partial<FakeLink> = {}): FakeLink => {
  const starts_at = p.starts_at ?? at(3);
  return {
    id: "l1", appointment_id: "a1", event_id: "agon1", adopted: false, rev: 1, done_rev: 0, attempts: 0,
    synced_from: null, synced_to: null, status: "propose", starts_at, ends_at: plus(starts_at), timezone: "Europe/Paris",
    title: "Point hebdo", first_name: "Léa", video_mode: "lien", video_url: null, series_id: null, series_event_id: null, series_day: null, ...p,
  };
};

// jsdom ne connaît pas `AbortSignal.timeout`.
(AbortSignal as { timeout?: unknown }).timeout ??= () => new AbortController().signal;

let g: FakeGoogle;
beforeEach(() => { g = new FakeGoogle(); vi.spyOn(console, "error").mockImplementation(() => {}); });
const port = () => new GoogleCalendar(async () => "jeton", g.fetch);
const setup = (...links: FakeLink[]) => {
  const f = fakeCalendarDb(links);
  return { ...f, sync: () => syncCoach(f.db, port(), "coach", CAL, "verrou") };
};
const first = (f: { state: { links: FakeLink[] } }) => f.state.links[0];

describe("Agon → agenda", () => {
  it("proposé, confirmé, déplacé, à recaler : toujours le même événement", async () => {
    const f = setup(link());
    await f.sync();
    expect(g.events.get("agon1")).toMatchObject({ summary: "Léa : PH (ATTENTE)", transparency: "opaque", colorId: "5" });

    f.change("l1", { status: "confirme" });
    await f.sync();
    expect(g.events.get("agon1")).toMatchObject({ summary: "Léa : PH ✅", colorId: "10" });

    f.change("l1", { starts_at: at(4), ends_at: plus(at(4)) });
    await f.sync();
    expect(g.events.get("agon1")!.start.dateTime).toBe(at(4));

    f.change("l1", { status: "refuse" });
    await f.sync();
    expect(g.events.get("agon1")).toMatchObject({ summary: "Léa : PH (À RECALER)", transparency: "transparent" });
    expect(g.live()).toHaveLength(1);
  });

  it("rien n'a changé : aucune écriture (pas de boucle)", async () => {
    const f = setup(link());
    await f.sync();
    g.writes = [];
    await f.sync();
    await f.sync();
    expect(g.writes).toEqual([]);
  });

  it("réponse de création perdue : l'essai suivant ne fait pas de doublon", async () => {
    g.add("agon1", "Léa : PH (ATTENTE)", at(3));
    const f = setup(link({ status: "confirme" }));
    expect(await f.sync()).toMatchObject({ written: 1, failed: 0 });
    expect(g.live()).toHaveLength(1);
    expect(g.events.get("agon1")!.summary).toBe("Léa : PH ✅");
  });

  it("annulé : l'événement d'Agon disparaît, celui du coach reste, libéré", async () => {
    g.add("agon1", "Léa : PH", at(3));
    g.add("coach1", "Tom : PH (ATTENTE)", at(4));
    const f = setup(
      link({ status: "annule", synced_from: at(3), synced_to: plus(at(3)) }),
      link({ id: "l2", appointment_id: "a2", event_id: "coach1", adopted: true, first_name: "Tom", status: "annule" }),
    );
    await f.sync();
    expect(g.live().map((e) => e.id)).toEqual(["coach1"]);
    expect(g.events.get("coach1")).toMatchObject({ summary: "Tom : PH (ANNULÉ)", transparency: "transparent" });
  });

  it("heure passée pendant une panne : l'événement n'est pas effacé", async () => {
    g.add("agon1", "Léa : PH ✅", at(-0.5));
    const f = setup(link({ status: "passe", starts_at: at(-1) }));
    await f.sync();
    expect(g.live()).toHaveLength(1);
    expect(first(f).done_rev).toBe(1);
  });

  it("visio Meet créée avec un temps de retard, puis enregistrée", async () => {
    g.slowMeet = true;
    const f = setup(link({ video_mode: "meet" }));
    await f.sync();
    expect(first(f).video_url).toMatch(/^https:\/\/meet\.google\.com\//);
    f.change("l1", { status: "confirme" });
    await f.sync();
    expect(g.writes.filter((w) => w.body?.conferenceData)).toHaveLength(1);
  });

  it("Google en panne : rien de perdu, réécrit au retour", async () => {
    const f = setup(link());
    g.down = true;
    await expect(f.sync()).rejects.toMatchObject({ kind: "retry" });
    g.down = false;
    await f.sync();
    expect(g.live()).toHaveLength(1);
  });
});

describe("agenda → Agon", () => {
  const written = async (p: Partial<FakeLink> = {}) => { const f = setup(link(p)); await f.sync(); return f; };

  it("confirmé puis déplacé par le coach : de nouveau en attente, titre remis", async () => {
    const f = await written({ status: "confirme" });
    g.move("agon1", at(5, 8));
    expect(await f.sync()).toMatchObject({ moved: 1 });
    expect(first(f)).toMatchObject({ status: "propose", starts_at: at(5, 8) });
    expect(g.events.get("agon1")).toMatchObject({ summary: "Léa : PH (ATTENTE)", start: { dateTime: at(5, 8) } });
    expect(await f.sync()).toMatchObject({ moved: 0, written: 0 });
  });

  it("supprimé par le coach : annulé, pas recréé", async () => {
    const f = await written();
    g.edit("agon1", { status: "cancelled" });
    expect(await f.sync()).toMatchObject({ deleted: 1, written: 0 });
    expect(first(f).status).toBe("annule");
    await f.sync();
    expect(g.live()).toHaveLength(0);
  });

  it("bougé des deux côtés : Agon gagne et réécrit", async () => {
    const f = await written();
    g.move("agon1", at(5));
    f.change("l1", { starts_at: at(6), ends_at: plus(at(6)), status: "confirme" });
    await f.sync();
    expect(g.events.get("agon1")!.start.dateTime).toBe(at(6));
    expect(first(f).status).toBe("confirme");
  });

  it("le coach change l'événement entre la lecture et l'écriture : réessayé, pas écrasé", async () => {
    const f = await written();
    f.change("l1", { status: "confirme" });
    const real = port();
    const racing = new Proxy(real, {
      get: (t, k) => k === "patch"
        ? (...a: Parameters<typeof real.patch>) => { g.move("agon1", at(9)); return real.patch(...a); }
        : (t as never)[k],
    });
    expect(await syncCoach(f.db, racing, "coach", CAL, "verrou")).toMatchObject({ failed: 1 });
    expect(g.events.get("agon1")!.start.dateTime).toBe(at(9));
  });

  it("heures prises : ni transparent, ni refusé, ni supprimé ; jamais de titre", async () => {
    g.add("dentiste", "Dentiste", at(2));
    g.add("libre", "Idée", at(2), 45, { transparency: "transparent" });
    g.add("refuse", "Réunion", at(2), 45, { attendees: [{ self: true, responseStatus: "declined" }] });
    g.add("vacances", "Vacances", at(2), 45, { start: { date: "2999-01-01" }, end: { date: "2999-01-02" } });
    g.events.get("vacances")!.start = { date: at(4).slice(0, 10) };
    g.events.get("vacances")!.end = { date: at(5).slice(0, 10) };
    const f = setup();
    await f.sync();
    expect(f.state.busy).toEqual([
      { id: "dentiste", from: at(2), to: plus(at(2)) },
      { id: "vacances", from: at(4).slice(0, 10), to: at(5).slice(0, 10) },
    ]);
  });
});

describe("série déjà dans l'agenda", () => {
  const start = at(5);
  const serie = (from: string, p: Partial<FakeLink> = {}) => link({
    adopted: true, event_id: null, starts_at: from, series_id: "s1", series_event_id: "serie", series_day: dayIn(from, "Europe/Paris"), ...p,
  });
  const inst = (from: string) => FakeGoogle.instance("serie", from);
  const week2 = new Date(Date.parse(start) + 7 * DAY).toISOString();
  beforeEach(() => g.add("serie", "Léa : PH (ATTENTE)", start, 45, {}, true));

  it("une réponse ne concerne que sa semaine ; la série n'est jamais modifiée", async () => {
    const f = setup(serie(start, { status: "confirme" }));
    await f.sync();
    expect(g.events.get(inst(start))!.summary).toBe("Léa : PH ✅");
    expect(g.events.get("serie")!.summary).toBe("Léa : PH (ATTENTE)");
    expect(g.events.get(inst(week2))).toBeUndefined();
    expect(g.writes.map((w) => w.method)).toEqual(["PATCH"]);
  });

  it("une semaine déjà déplacée par le coach : Agon prend son heure", async () => {
    g.move(inst(start), at(6, 8));
    const f = setup(serie(start));
    await f.sync();
    expect(first(f)).toMatchObject({ starts_at: at(6, 8), event_id: inst(start) });
  });

  it("une semaine déjà supprimée : annulée, la série continue", async () => {
    g.edit(inst(start), { status: "cancelled" });
    const f = setup(serie(start));
    expect(await f.sync()).toMatchObject({ deleted: 1 });
    expect(f.state.endedSeries).toEqual([]);
  });

  it("toute la série décalée d'une heure : la semaine est retrouvée et suit", async () => {
    const f = setup(serie(start));
    await f.sync();
    g.events.delete(inst(start));
    const later = new Date(Date.parse(start) + 3_600_000).toISOString();
    g.move("serie", later);
    await f.sync();
    expect(first(f)).toMatchObject({ starts_at: later, event_id: inst(later) });
    expect(g.live().filter((e) => !e.recurrence)).toHaveLength(1);
  });

  it("série arrêtée dans l'agenda : Agon cesse de la proposer", async () => {
    g.edit("serie", { recurrence: [`RRULE:FREQ=WEEKLY;UNTIL=${start.slice(0, 10).replaceAll("-", "")}`] });
    const f = setup(serie(week2));
    await f.sync();
    expect(f.state.endedSeries).toEqual(["s1"]);
    expect(first(f).status).toBe("annule");
    expect(g.writes).toEqual([]);
  });
});

describe("actions", () => {
  const ATHLETE = "11111111-1111-4111-8111-111111111111";
  const make = (p: Partial<CalendarDeps> = {}) => {
    const f = fakeCalendarDb();
    const deps: CalendarDeps = {
      admin: f.db, asUser: f.db, userId: "coach", client: { clientId: "id", clientSecret: "secret" },
      origins: ["https://app.test"], fetchImpl: g.fetch, ...p,
    };
    return { ...f, call: (input: Record<string, unknown>, service = false) => handleCalendar(deps, input, service) };
  };
  const connect = async (f: ReturnType<typeof make>) => {
    const url = new URL(String((await f.call({ action: "connect", origin: "https://app.test" })).body.url));
    return url.searchParams;
  };

  it("connexion : adresse connue seulement, droits minimaux, state à usage unique", async () => {
    const f = make();
    expect(await f.call({ action: "connect", origin: "https://pirate.test" })).toMatchObject({ status: 400 });
    const q = await connect(f);
    expect(q.get("redirect_uri")).toBe("https://app.test/oauth/google-agenda");
    expect(q.get("scope")).toBe("https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.calendarlist.readonly");
    expect(q.get("access_type")).toBe("offline");
    const back = { action: "finish", code: "c", state: q.get("state") };
    expect(await f.call(back)).toEqual({ status: 200, body: { ok: true } });
    expect(f.state.token?.refresh_token).toBe("durable");
    expect(await f.call(back)).toEqual({ status: 400, body: { error: "expire" } });
  });

  it("un droit décoché chez Google : refusé et révoqué", async () => {
    const f = make();
    f.state.token = null;
    const q = await connect(f);
    g.scopes = "https://www.googleapis.com/auth/calendar.calendarlist.readonly";
    expect(await f.call({ action: "finish", code: "c", state: q.get("state") })).toMatchObject({ body: { error: "droits_manquants" } });
    expect(f.state.token).toBeNull();
    expect(g.revokedTokens).toEqual(["durable"]);
  });

  it("seuls les agendas du coach, et rien d'autre", async () => {
    const f = make();
    const { body } = await f.call({ action: "calendars" });
    expect((body.calendars as { id: string }[]).map((c) => c.id)).toEqual([CAL, "perso"]);
    expect(await f.call({ action: "choose", calendar_id: "club" })).toMatchObject({ status: 400 });
    expect(await f.call({ action: "choose", calendar_id: "perso" })).toMatchObject({ status: 200 });
    expect(f.state.calendarId).toBe("perso");
  });

  it("accès retiré chez Google : à reconnecter", async () => {
    const f = make();
    g.revoked = true;
    await f.call({ action: "run" }, true);
    expect(f.state.released[0]).toMatchObject({ p_reconnect: true });
    expect(await f.call({ action: "calendars" })).toEqual({ status: 409, body: { error: "reconnexion" } });
    expect(f.state.status).toBe("reconnect");
  });

  it("panne : pas de déconnexion", async () => {
    const f = make();
    g.down = true;
    await f.call({ action: "run" }, true);
    expect(f.state.released[0]).toMatchObject({ p_reconnect: false });
    expect(await f.call({ action: "calendars" })).toEqual({ status: 503, body: { error: "google_indisponible" } });
  });

  it("un athlète ne peut que déclencher une synchro, sans rien en voir", async () => {
    const f = make();
    f.state.isCoach = false;
    for (const action of ["calendars", "existing", "adopt", "disconnect", "connect"]) {
      expect(await f.call({ action })).toMatchObject({ status: 403 });
    }
    f.state.target = "coach";
    expect(await f.call({ action: "sync", coach_id: ATHLETE })).toEqual({ status: 200, body: { ok: true } });
    expect(f.state.released).toHaveLength(1);
    expect(await f.call({ action: "run" })).toMatchObject({ status: 403 });
  });

  it("déconnexion : révoquée chez Google, effacée dans Agon même en panne", async () => {
    const f = make();
    expect(await f.call({ action: "disconnect" })).toEqual({ status: 200, body: { revoked: true } });
    const h = make();
    g.down = true;
    expect(await h.call({ action: "disconnect" })).toEqual({ status: 200, body: { revoked: false } });
    expect(h.state.token).toBeNull();
  });

  it("neuf séries et neuf dates isolées : une ligne chacune, reprises à l'heure habituelle", async () => {
    const f = make();
    for (let i = 0; i < 9; i++) {
      g.add(`iso${i}`, `Prénom${i} : PH (ATTENTE)`, at(2, 9 + i));
      g.add(`serie${i}`, `Prénom${i} : PH (ATTENTE)`, at(9, 9 + i), 45, {}, true);
    }
    const { body } = await f.call({ action: "existing" });
    const list = body.events as { event_id: string; master_id: string | null; count: number }[];
    expect(list).toHaveLength(18);
    const s = list.find((e) => e.master_id === "serie0")!;
    expect(s.count).toBeGreaterThan(5);

    // Première semaine déplacée à la main : la série garde son heure habituelle.
    g.move(s.event_id, at(10, 20));
    expect(await f.call({ action: "adopt", event_id: s.event_id, athlete_id: ATHLETE, series: true })).toMatchObject({ status: 200 });
    expect(f.state.adopted[0]).toMatchObject({ p_athlete: ATHLETE, p_master: "serie0", p_from: at(9, 9), p_interval: 1, p_confirmed: false });
    expect(g.writes).toEqual([]);
  });

  it("répétition que Agon ne sait pas suivre : refusée", async () => {
    const f = make();
    g.add("quotidien", "Léa", at(2), 45, { recurrence: ["RRULE:FREQ=DAILY"] });
    const id = FakeGoogle.instance("quotidien", at(2));
    expect(await f.call({ action: "adopt", event_id: id, athlete_id: ATHLETE, series: true })).toEqual({ status: 409, body: { error: "repetition" } });
  });
});

describe("petits calculs", () => {
  it("titre", () => {
    expect(eventTitle({ first_name: "Léa", title: "Bilan 10 km", status: "confirme" })).toBe("Léa : Bilan 10 km ✅");
  });
  it("répétition", () => {
    expect(weeklyInterval(["RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SA"])).toBe(2);
    expect(weeklyInterval(["RRULE:FREQ=WEEKLY;BYDAY=SA,SU"])).toBeNull();
    expect(weeklyInterval([])).toBeNull();
  });
  it("événement déjà relié : plus proposé", () => {
    const e = { id: "x", etag: null, cancelled: false, title: "", from: at(1), to: plus(at(1)), days: null, busy: true, masterId: null, originalFrom: null, videoUrl: null, recurrence: [] };
    expect(candidates([e], new Set(["x"]), new Set())).toEqual([]);
  });
});

/**
 * Faux Google Agenda, au niveau HTTP : `new FakeGoogle().fetch` remplace `fetch`.
 * Reproduit ce que la doc dit et dont la synchro dépend : séries dépliées,
 * dates déplacées ou supprimées une par une, 409 sur identifiant déjà pris,
 * 412 sur etag périmé, visio créée avec un temps de retard, jeton retiré.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

const compact = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d{3}/g, "");
const WEEK = 7 * 86_400_000;

export class FakeGoogle {
  events = new Map<string, Json>();
  /** Appels d'écriture reçus. */
  writes: { method: string; id: string; body: Json | null }[] = [];
  down = false;
  revoked = false;
  revokedTokens: string[] = [];
  scopes = "https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.calendarlist.readonly";
  /** La visio arrive à la relecture, pas dans la réponse. */
  slowMeet = false;
  calendars: Json[] = [
    { id: "coach@example.com", summary: "Travail", primary: true, accessRole: "owner" },
    { id: "perso", summary: "Perso", accessRole: "owner" },
    { id: "club", summary: "Club", accessRole: "writer" },
  ];
  private n = 0;
  private pendingMeet = new Map<string, string>();

  /** Ajoute un événement comme le coach le ferait. `weeks` : série hebdomadaire. */
  add(id: string, summary: string, from: string, minutes = 45, extra: Json = {}, weekly = false): void {
    this.events.set(id, {
      id, summary, status: "confirmed", etag: `"${++this.n}"`,
      start: { dateTime: from }, end: { dateTime: new Date(Date.parse(from) + minutes * 60_000).toISOString() },
      ...(weekly ? { recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=SA"] } : {}), ...extra,
    });
  }

  /** Change un événement (ou une date de série) comme le coach le ferait. */
  edit(id: string, patch: Json): void {
    const e = this.find(id);
    if (!e) throw new Error(`inconnu : ${id}`);
    this.events.set(id, { ...e, ...patch, id, etag: `"${++this.n}"` });
  }
  move(id: string, from: string, minutes = 45): void {
    this.edit(id, { start: { dateTime: from }, end: { dateTime: new Date(Date.parse(from) + minutes * 60_000).toISOString() } });
  }
  /** Identifiant d'une date de série. */
  static instance(master: string, from: string): string { return `${master}_${compact(from)}`; }

  live(): Json[] { return [...this.events.values()].filter((e) => e.status !== "cancelled"); }

  private find(id: string): Json | null {
    const own = this.events.get(id);
    if (own) return own;
    const cut = id.lastIndexOf("_");
    const master = cut > 0 ? this.events.get(id.slice(0, cut)) : undefined;
    return master ? this.expand(master, 60).find((x) => x.id === id) ?? null : null;
  }

  private expand(m: Json, weeks: number): Json[] {
    if (m.status === "cancelled") return [];
    const start = Date.parse(m.start.dateTime);
    const len = Date.parse(m.end.dateTime) - start;
    const until = /UNTIL=(\d{8})/.exec(m.recurrence[0])?.[1];
    const out: Json[] = [];
    for (let i = 0; i < weeks; i++) {
      const from = new Date(start + i * WEEK).toISOString();
      if (until && from.slice(0, 10).replaceAll("-", "") > until) break;
      const id = FakeGoogle.instance(m.id, from);
      const { recurrence: _r, ...rest } = m;
      out.push(this.events.get(id) ?? {
        ...rest, id, recurringEventId: m.id, originalStartTime: { dateTime: from },
        start: { dateTime: from }, end: { dateTime: new Date(Date.parse(from) + len).toISOString() },
      });
    }
    return out;
  }

  fetch = async (input: string | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const res = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
    const fail = (status: number, reason: string) => res(status, { error: { code: status, errors: [{ reason }] } });
    if (this.down) throw new TypeError("fetch failed");

    if (url.host === "oauth2.googleapis.com") {
      const form = new URLSearchParams(String(init.body));
      if (url.pathname === "/revoke") { this.revokedTokens.push(form.get("token")!); return res(200, {}); }
      if (this.revoked) return res(400, { error: "invalid_grant" });
      const refresh = form.get("grant_type") === "authorization_code" ? { refresh_token: "durable" } : {};
      return res(200, { access_token: `acces-${++this.n}`, expires_in: 3599, scope: this.scopes, ...refresh });
    }
    if (this.revoked) return fail(401, "authError");
    if (url.pathname.endsWith("/calendarList")) return res(200, { items: this.calendars });

    const id = decodeURIComponent(/\/events\/([^/]+)$/.exec(url.pathname)?.[1] ?? "");
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) as Json : null;
    if (method !== "GET") this.writes.push({ method, id: id || body?.id, body });

    if (method === "GET" && !id) {
      const min = Date.parse(url.searchParams.get("timeMin")!);
      const max = Date.parse(url.searchParams.get("timeMax")!);
      const at = (t: Json) => Date.parse(t.dateTime ?? t.date);
      const all = [...this.events.values()].filter((e) => !e.recurringEventId)
        .flatMap((e) => (e.recurrence ? this.expand(e, 60) : [e]));
      return res(200, { items: all.filter((e) => at(e.start) < max && at(e.end) > min) });
    }
    if (method === "POST") {
      if (this.events.has(body!.id)) return fail(409, "duplicate");
      const { conferenceData, ...rest } = body!;
      this.events.set(rest.id, { ...rest, etag: `"${++this.n}"` });
      return res(200, this.meet(rest.id, conferenceData));
    }
    const e = this.find(id);
    if (method === "GET") {
      if (!e) return fail(404, "notFound");
      const link = this.pendingMeet.get(id);
      if (link) { this.pendingMeet.delete(id); this.events.set(id, { ...e, hangoutLink: link }); }
      return res(200, this.find(id));
    }
    if (!e) return fail(404, "notFound");
    if (method === "DELETE") {
      if (e.status === "cancelled") return fail(410, "deleted");
      this.events.set(id, { ...e, status: "cancelled" });
      return res(204);
    }
    const etag = (init.headers as Record<string, string>)["If-Match"];
    if (etag && etag !== e.etag) return fail(412, "conditionNotMet");
    const { conferenceData, ...rest } = body!;
    const next: Json = { ...e, ...rest, id, etag: `"${++this.n}"` };
    if (conferenceData === null) delete next.hangoutLink;
    this.events.set(id, next);
    return res(200, this.meet(id, conferenceData));
  };

  private meet(id: string, conference: Json | null | undefined): Json {
    const e = this.events.get(id)!;
    if (!conference?.createRequest) return e;
    const link = `https://meet.google.com/${conference.createRequest.requestId.slice(0, 8)}`;
    if (this.slowMeet) { this.pendingMeet.set(id, link); return e; }
    this.events.set(id, { ...e, hangoutLink: link });
    return this.events.get(id)!;
  }
}

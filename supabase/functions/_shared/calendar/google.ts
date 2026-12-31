import {
  accessTokenStale, buildAuthorizeUrl, createPkce, exchangeCode, OAuthTokenError, randomToken, refreshTokens,
  type Db, type FetchLike, type OAuthClientConfig,
} from "../oauth.ts";
import { CalendarError, type CalendarEvent, type CalendarPort, type EventWrite, type OwnedCalendar } from "./port.ts";

/**
 * Google Agenda : autorisation, jetons et appels.
 *
 * Droits demandés, les plus étroits qui suffisent : les événements des agendas
 * dont le coach est propriétaire, et la liste de ses agendas pour en choisir un.
 */
export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events.owned",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
];

const API = "https://www.googleapis.com/calendar/v3";
const REVOKE = "https://oauth2.googleapis.com/revoke";

const oauth = (client: OAuthClientConfig) => ({
  label: "Google Agenda",
  client,
  scopes: GOOGLE_SCOPES.join(" "),
  endpoints: { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token" },
});

// ─────────────────────────────── Autorisation ───────────────────────────────

/** `state` et `code_verifier` écrits avant de rendre l'adresse : jamais de retour orphelin. */
export async function startGoogle(db: Db, client: OAuthClientConfig, coachId: string, redirectUri: string): Promise<string> {
  const { verifier, challenge } = await createPkce();
  const state = randomToken(32);
  const { error } = await db.from("calendar_oauth_states").insert({ state, coach_id: coachId, code_verifier: verifier, redirect_uri: redirectUri });
  if (error) throw new Error(`état d'autorisation : ${error.message}`);
  const url = new URL(buildAuthorizeUrl(oauth(client), { redirectUri, state, challenge }));
  // Sans ces deux-là, Google ne redonne pas de jeton durable à une reconnexion.
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  return url.toString();
}

export type FinishResult = "ok" | "expire" | "droits_manquants";

/** Le `state` ne vaut qu'une fois, dix minutes, et pour le coach qui l'a demandé. */
export async function finishGoogle(
  db: Db, client: OAuthClientConfig, coachId: string, code: string, state: string, fetchImpl: FetchLike = fetch,
): Promise<FinishResult> {
  const { data, error } = await db.rpc("calendar_state_consume", { p_state: state, p_coach: coachId });
  if (error) throw new Error(`consommation du state : ${error.message}`);
  const row = ((data ?? []) as { code_verifier: string; redirect_uri: string }[])[0];
  if (!row) return "expire";
  const t = await exchangeCode(oauth(client), { code, verifier: row.code_verifier, redirectUri: row.redirect_uri }, fetchImpl);
  // Le coach peut décocher un droit sur l'écran de Google.
  if (!GOOGLE_SCOPES.every((s) => t.scopes.includes(s)) || !t.refreshToken) {
    await revokeGoogle(t.refreshToken ?? t.accessToken, fetchImpl);
    return "droits_manquants";
  }
  await writeToken(db, coachId, t.accessToken, t.refreshToken, t.expiresAt);
  return "ok";
}

async function writeToken(db: Db, coachId: string, access: string, refresh: string | undefined, expiresAt: string | undefined): Promise<void> {
  const { error } = await db.rpc("calendar_token_write", {
    p_coach: coachId, p_access: access, p_refresh: refresh ?? null, p_expires_at: expiresAt ?? null,
  });
  if (error) throw new Error(`écriture du jeton : ${error.message}`);
}

interface Tokens { access_token: string | null; refresh_token: string | null; expires_at: string | null }

async function readToken(db: Db, coachId: string): Promise<Tokens | null> {
  const { data, error } = await db.rpc("calendar_token_read", { p_coach: coachId });
  if (error) throw new Error(`lecture du jeton : ${error.message}`);
  return ((data ?? []) as Tokens[])[0] ?? null;
}

/** Jeton d'accès valable. Google garde le même jeton durable : deux rafraîchissements simultanés ne se gênent pas. */
export async function googleAccessToken(db: Db, client: OAuthClientConfig, coachId: string, fetchImpl: FetchLike = fetch, force = false): Promise<string> {
  const t = await readToken(db, coachId);
  if (!t?.access_token || !t.refresh_token) throw new CalendarError("auth", "aucun jeton");
  if (!force && !accessTokenStale(t.expires_at, Date.now(), 120)) return t.access_token;
  try {
    const next = await refreshTokens(oauth(client), t.refresh_token, fetchImpl);
    await writeToken(db, coachId, next.accessToken, next.refreshToken, next.expiresAt);
    return next.accessToken;
  } catch (e) {
    if (!(e instanceof OAuthTokenError)) throw e;
    // `invalid_grant` = accès retiré par le coach. Le reste (panne, réglage serveur) se réessaie.
    throw new CalendarError(e.code === "invalid_grant" ? "auth" : "retry", e.message);
  }
}

async function revokeGoogle(token: string, fetchImpl: FetchLike): Promise<boolean> {
  try {
    const res = await fetchImpl(REVOKE, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Coupe l'accès chez Google (au mieux), puis efface tout dans Agon (toujours). */
export async function disconnectGoogle(db: Db, coachId: string, fetchImpl: FetchLike = fetch): Promise<{ revoked: boolean }> {
  const t = await readToken(db, coachId).catch(() => null);
  const token = t?.refresh_token ?? t?.access_token;
  const revoked = token ? await revokeGoogle(token, fetchImpl) : false;
  const { error } = await db.rpc("calendar_disconnect", { p_coach: coachId });
  if (error) throw new Error(`déconnexion : ${error.message}`);
  return { revoked };
}

// ─────────────────────────────── Événements ───────────────────────────────

interface GoogleTime { date?: string; dateTime?: string }
interface GoogleEvent {
  id: string; etag?: string; status?: string; summary?: string; eventType?: string; transparency?: string;
  start?: GoogleTime; end?: GoogleTime; originalStartTime?: GoogleTime; recurringEventId?: string; recurrence?: string[];
  hangoutLink?: string; attendees?: { self?: boolean; responseStatus?: string }[];
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}

const iso = (t?: GoogleTime): string | null => (t?.dateTime ? new Date(t.dateTime).toISOString() : null);

export function toCalendarEvent(e: GoogleEvent): CalendarEvent {
  const cancelled = e.status === "cancelled";
  const declined = e.attendees?.some((a) => a.self && a.responseStatus === "declined") === true;
  return {
    id: e.id,
    etag: e.etag ?? null,
    cancelled,
    title: e.summary ?? "",
    from: iso(e.start),
    to: iso(e.end),
    days: e.start?.date && e.end?.date ? { from: e.start.date, to: e.end.date } : null,
    busy: !cancelled && !declined && e.transparency !== "transparent" && e.eventType !== "workingLocation" && e.eventType !== "birthday",
    masterId: e.recurringEventId ?? null,
    originalFrom: iso(e.originalStartTime),
    videoUrl: e.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri ?? e.hangoutLink ?? null,
    recurrence: e.recurrence ?? [],
  };
}

// Couleurs d'événement de Google : 5 jaune, 10 vert, 8 gris.
const COLORS: Record<NonNullable<EventWrite["tone"]>, string> = { attente: "5", confirme: "10", libre: "8" };

export function toGoogleBody(w: EventWrite): Record<string, unknown> {
  const body: Record<string, unknown> = { status: "confirmed" };
  if (w.title !== undefined) body.summary = w.title;
  if (w.from) body.start = { dateTime: w.from, timeZone: w.timezone };
  if (w.to) body.end = { dateTime: w.to, timeZone: w.timezone };
  if (w.busy !== undefined) body.transparency = w.busy ? "opaque" : "transparent";
  if (w.tone) body.colorId = COLORS[w.tone];
  if (w.location !== undefined) body.location = w.location;
  if (w.createVideo) body.conferenceData = { createRequest: { requestId: w.createVideo, conferenceSolutionKey: { type: "hangoutsMeet" } } };
  else if (w.removeVideo) body.conferenceData = null;
  return body;
}

export class GoogleCalendar implements CalendarPort {
  /** `token(true)` force un nouveau jeton : appelé une fois, après un 401. */
  constructor(private token: (force?: boolean) => Promise<string>, private fetchImpl: FetchLike = fetch) {}

  private async call<T>(method: string, path: string, query: Record<string, string> = {}, body?: unknown, etag?: string | null): Promise<T> {
    const url = `${API}${path}?${new URLSearchParams(query)}`;
    const send = async (force: boolean) => {
      const headers: Record<string, string> = { Authorization: `Bearer ${await this.token(force)}`, Accept: "application/json" };
      if (body !== undefined) headers["Content-Type"] = "application/json";
      if (etag) headers["If-Match"] = etag;
      const init: RequestInit = { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) };
      try {
        return await this.fetchImpl(url, init);
      } catch {
        throw new CalendarError("retry", "Google Agenda injoignable");
      }
    };
    let res = await send(false);
    if (res.status === 401) res = await send(true);
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;
    // Le corps n'est pas journalisé : il peut contenir des titres. Seul le motif sert.
    const reason = await res.json().then((j: { error?: { errors?: { reason?: string }[] } }) => j.error?.errors?.[0]?.reason, () => undefined);
    const msg = `Google Agenda ${res.status}${reason ? ` ${reason}` : ""}`;
    if (res.status === 401 || reason === "insufficientPermissions") throw new CalendarError("auth", msg);
    if (res.status === 404 || res.status === 410) throw new CalendarError("gone", msg);
    if (res.status === 409 || res.status === 412) throw new CalendarError("conflict", msg);
    if (res.status === 429 || res.status >= 500 || /[lL]imitExceeded|quotaExceeded/.test(reason ?? "")) throw new CalendarError("retry", msg);
    throw new CalendarError("bad", msg);
  }

  private events(calendarId: string, eventId?: string): string {
    return `/calendars/${encodeURIComponent(calendarId)}/events${eventId ? `/${encodeURIComponent(eventId)}` : ""}`;
  }

  private async pages<T>(path: string, query: Record<string, string>): Promise<T[]> {
    const out: T[] = [];
    let pageToken: string | undefined;
    for (let i = 0; i < 20; i++) {
      const page = await this.call<{ items?: T[]; nextPageToken?: string }>("GET", path, pageToken ? { ...query, pageToken } : query);
      out.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
      if (!pageToken) return out;
    }
    // Une lecture coupée ferait passer des heures prises pour libres.
    throw new CalendarError("bad", "Agenda trop rempli pour être lu en entier");
  }

  async calendars(): Promise<OwnedCalendar[]> {
    const items = await this.pages<{ id: string; summary?: string; summaryOverride?: string; primary?: boolean; accessRole?: string }>(
      "/users/me/calendarList", { minAccessRole: "owner", maxResults: "250" });
    return items.filter((c) => c.accessRole === "owner")
      .map((c) => ({ id: c.id, name: c.summaryOverride ?? c.summary ?? c.id, primary: c.primary === true }))
      .sort((a, b) => Number(b.primary) - Number(a.primary));
  }

  async list(calendarId: string, from: string, to: string): Promise<CalendarEvent[]> {
    const items = await this.pages<GoogleEvent>(this.events(calendarId), {
      timeMin: from, timeMax: to, singleEvents: "true", showDeleted: "true", maxResults: "2500",
    });
    return items.map(toCalendarEvent);
  }

  async get(calendarId: string, eventId: string): Promise<CalendarEvent | null> {
    try {
      return toCalendarEvent(await this.call<GoogleEvent>("GET", this.events(calendarId, eventId)));
    } catch (e) {
      if (e instanceof CalendarError && e.kind === "gone") return null;
      throw e;
    }
  }

  // Aucun courriel envoyé par Google : c'est Agon qui prévient l'athlète.
  private static WRITE = { conferenceDataVersion: "1", sendUpdates: "none" };

  async insert(calendarId: string, eventId: string, w: EventWrite): Promise<CalendarEvent> {
    return toCalendarEvent(await this.call<GoogleEvent>("POST", this.events(calendarId), GoogleCalendar.WRITE, { id: eventId, ...toGoogleBody(w) }));
  }

  async patch(calendarId: string, eventId: string, w: EventWrite, etag?: string | null): Promise<CalendarEvent> {
    return toCalendarEvent(await this.call<GoogleEvent>("PATCH", this.events(calendarId, eventId), GoogleCalendar.WRITE, toGoogleBody(w), etag));
  }

  async remove(calendarId: string, eventId: string): Promise<void> {
    try {
      await this.call("DELETE", this.events(calendarId, eventId), { sendUpdates: "none" });
    } catch (e) {
      if (!(e instanceof CalendarError && e.kind === "gone")) throw e;
    }
  }
}

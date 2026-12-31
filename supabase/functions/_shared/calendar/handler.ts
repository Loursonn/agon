import { OAuthTokenError, type Db, type FetchLike, type OAuthClientConfig } from "../oauth.ts";
import { disconnectGoogle, finishGoogle, GoogleCalendar, googleAccessToken, startGoogle } from "./google.ts";
import { CalendarError, type CalendarPort } from "./port.ts";
import { adopt, candidates, syncCoach, type SyncReport } from "./sync.ts";

/**
 * Actions de l'Edge Function `google-calendar`, sans HTTP pour être testées.
 * `run` et `forget` : service_role seulement. Le reste : le coach connecté, sauf
 * `sync`, que l'athlète déclenche aussi (sa réponse part tout de suite dans
 * l'agenda) sans jamais rien en recevoir d'autre que « ok ».
 */
export interface CalendarDeps {
  /** service_role */
  admin: Db;
  /** Client avec le jeton de l'appelant ; `null` pour le cron. */
  asUser: Db | null;
  userId: string | null;
  client: OAuthClientConfig | null;
  /** Adresses de l'app autorisées pour le retour de Google. */
  origins: string[];
  fetchImpl?: FetchLike;
}

export interface Reply { status: number; body: Record<string, unknown> }

export const CALLBACK_PATH = "/oauth/google-agenda";
const reply = (body: Record<string, unknown>, status = 200): Reply => ({ status, body });
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const text = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

function port(d: CalendarDeps, coachId: string): CalendarPort {
  return new GoogleCalendar((force) => googleAccessToken(d.admin, d.client!, coachId, d.fetchImpl, force), d.fetchImpl);
}

async function rpc<T>(db: Db, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn} : ${error.message}`);
  return data as T;
}

/** Un passage sur les agendas dus (ou celui d'un coach). Une panne chez l'un n'arrête pas les autres. */
export async function runSync(d: CalendarDeps, coachId: string | null): Promise<{ coaches: number; failed: number } & SyncReport> {
  const claimed = await rpc<{ coach_id: string; calendar_id: string; lock_token: string }[] | null>(d.admin, "calendar_claim", { p_coach: coachId, p_limit: 10 });
  const total = { coaches: 0, moved: 0, deleted: 0, written: 0, failed: 0 };
  for (const c of claimed ?? []) {
    let error: string | null = null;
    let reconnect = false;
    try {
      const r = await syncCoach(d.admin, port(d, c.coach_id), c.coach_id, c.calendar_id, c.lock_token);
      total.moved += r.moved; total.deleted += r.deleted; total.written += r.written; total.failed += r.failed;
    } catch (e) {
      error = e instanceof Error ? e.message : "erreur";
      reconnect = e instanceof CalendarError && e.kind === "auth";
      total.failed++;
      console.error("google-calendar", error);
    }
    await rpc(d.admin, "calendar_release", { p_coach: c.coach_id, p_token: c.lock_token, p_error: error, p_reconnect: reconnect });
    total.coaches++;
  }
  return total;
}

async function chosenCalendar(d: CalendarDeps, coachId: string): Promise<string | null> {
  const { data, error } = await d.admin.from("calendar_connections").select("calendar_id").eq("coach_id", coachId).maybeSingle();
  if (error) throw new Error(`agenda : ${error.message}`);
  return (data as { calendar_id: string | null } | null)?.calendar_id ?? null;
}

export async function handleCalendar(d: CalendarDeps, input: Record<string, unknown>, isService: boolean): Promise<Reply> {
  const action = input.action;
  if (isService) {
    if (action === "run") return d.client ? reply({ ...(await runSync(d, null)) }) : reply({ error: "non_configure" }, 503);
    // Suppression de compte : révoquer chez Google avant d'effacer.
    if (action === "forget" && UUID.test(String(input.coach_id))) return reply({ ...(await disconnectGoogle(d.admin, String(input.coach_id), d.fetchImpl)) });
    return reply({ error: "requete" }, 400);
  }
  const me = d.userId;
  if (!me || !d.asUser) return reply({ error: "non_autorise" }, 401);
  if (!d.client) return reply({ error: "non_configure" }, 503);

  if (action === "sync") {
    const ids = [input.coach_id, input.appointment_id].map((v) => (typeof v === "string" && UUID.test(v) ? v : null));
    // La base dit si l'appelant est concerné, et si l'agenda mérite d'être relu.
    const target = await rpc<string | null>(d.asUser, "calendar_sync_target", { p_coach: ids[0], p_appointment: ids[1] });
    if (target) await runSync(d, target);
    return reply({ ok: true });
  }

  if ((await rpc<boolean | null>(d.asUser, "i_am_coach", {})) !== true) return reply({ error: "non_autorise" }, 403);
  try {
    switch (action) {
      case "connect": {
        const origin = String(input.origin ?? "");
        if (!d.origins.includes(origin)) return reply({ error: "adresse" }, 400);
        return reply({ url: await startGoogle(d.admin, d.client, me, origin + CALLBACK_PATH) });
      }
      case "finish": {
        const code = text(input.code, 2000);
        const state = text(input.state, 200);
        if (!code || !state) return reply({ error: "requete" }, 400);
        const r = await finishGoogle(d.admin, d.client, me, code, state, d.fetchImpl);
        return r === "ok" ? reply({ ok: true }) : reply({ error: r }, 400);
      }
      case "calendars": return reply({ calendars: await port(d, me).calendars() });
      case "choose": {
        // Relu chez Google : l'écran ne peut pas désigner l'agenda d'un autre.
        const chosen = (await port(d, me).calendars()).find((c) => c.id === input.calendar_id);
        if (!chosen) return reply({ error: "introuvable" }, 400);
        await rpc(d.admin, "calendar_choose", { p_coach: me, p_calendar_id: chosen.id, p_name: chosen.name });
        await runSync(d, me);
        return reply({ ok: true });
      }
      case "disconnect": return reply({ ...(await disconnectGoogle(d.admin, me, d.fetchImpl)) });
      case "existing": {
        const calendarId = await chosenCalendar(d, me);
        if (!calendarId) return reply({ error: "introuvable" }, 400);
        const now = Date.now();
        const [events, links, series] = await Promise.all([
          port(d, me).list(calendarId, new Date(now).toISOString(), new Date(now + 60 * 86_400_000).toISOString()),
          d.admin.from("appointment_calendar").select("event_id").eq("coach_id", me),
          d.admin.from("appointment_series").select("calendar_event_id").eq("coach_id", me).eq("active", true),
        ]);
        if (links.error || series.error) throw new Error("liens illisibles");
        const ids = (rows: Record<string, string | null>[], k: string) => new Set(rows.map((r) => r[k]).filter((v): v is string => !!v));
        return reply({ events: candidates(events, ids(links.data ?? [], "event_id"), ids(series.data ?? [], "calendar_event_id"), now) });
      }
      case "adopt": {
        const calendarId = await chosenCalendar(d, me);
        const eventId = text(input.event_id, 1100);
        if (!calendarId || !eventId || !UUID.test(String(input.athlete_id))) return reply({ error: "requete" }, 400);
        const r = await adopt(d.admin, port(d, me), { coachId: me, calendarId, athleteId: String(input.athlete_id), eventId, series: input.series === true });
        return r === "ok" ? reply({ ok: true }) : reply({ error: r }, 409);
      }
      default: return reply({ error: "requete" }, 400);
    }
  } catch (e) {
    if (e instanceof CalendarError) {
      if (e.kind === "auth") {
        await d.admin.from("calendar_connections").update({ status: "reconnect" }).eq("coach_id", me);
        return reply({ error: "reconnexion" }, 409);
      }
      return reply({ error: "google_indisponible" }, 503);
    }
    if (e instanceof OAuthTokenError) return reply({ error: "google_refus" }, 400);
    throw e;
  }
}

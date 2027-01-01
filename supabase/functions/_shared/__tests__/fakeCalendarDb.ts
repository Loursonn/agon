import type { Db } from "../oauth.ts";
import type { Link } from "../calendar/sync.ts";

/**
 * Les fonctions SQL de l'agenda, en mémoire et réduites à ce que la synchro en
 * attend. Les vraies sont testées par `supabase/tests/google_agenda.sql`.
 */
export interface FakeLink extends Omit<Link, "due"> { done_rev: number; attempts: number }

export function fakeCalendarDb(links: FakeLink[] = []) {
  const same = (a: string | null, b: string | null) => a !== null && b !== null && Date.parse(a) === Date.parse(b);
  const state = {
    links,
    busy: [] as { id: string; from: string; to: string }[],
    token: { access_token: "acces", refresh_token: "durable", expires_at: "2999-01-01T00:00:00Z" } as Record<string, string | null> | null,
    states: new Map<string, { coach_id: string; code_verifier: string; redirect_uri: string }>(),
    released: [] as Record<string, unknown>[],
    endedSeries: [] as string[],
    adopted: [] as Record<string, unknown>[],
    status: "active",
    calendarId: "coach@example.com" as string | null,
    target: null as string | null,
    isCoach: true,
  };
  const link = (id: unknown) => state.links.find((l) => l.id === id)!;
  /** Agon change un rendez-vous (réponse de l'athlète, coach…). */
  const change = (id: string, patch: Partial<FakeLink>) => { Object.assign(link(id), patch); link(id).rev++; link(id).attempts = 0; };

  const rpcs: Record<string, (a: Record<string, never>) => unknown> = {
    calendar_links: () => state.links
      .filter((l) => l.rev > l.done_rev || ["propose", "confirme", "refuse"].includes(l.status))
      .map(({ done_rev, attempts: _a, ...l }) => ({ ...l, due: l.rev > done_rev })),
    calendar_pushed: (a) => {
      const l = link(a.p_link);
      Object.assign(l, { done_rev: Math.max(l.done_rev, a.p_rev), event_id: a.p_event_id ?? l.event_id, synced_from: a.p_from, synced_to: a.p_to, attempts: 0 });
      if (l.video_mode === "meet" && a.p_video_url) l.video_url = a.p_video_url;
    },
    calendar_push_failed: (a) => { link(a.p_link).attempts++; },
    calendar_pulled: (a) => { state.busy = a.p_busy; },
    calendar_event_moved: (a) => {
      const l = link(a.p_link);
      if (!same(l.starts_at, l.synced_from ?? l.starts_at) || Date.parse(a.p_from) <= Date.now()) return false;
      const hour = !same(l.starts_at, a.p_from);
      Object.assign(l, { synced_from: a.p_from, synced_to: a.p_to });
      change(l.id, { starts_at: a.p_from, ends_at: a.p_to, ...(hour ? { status: "propose" as const } : {}) });
      return true;
    },
    calendar_event_deleted: (a) => { const l = link(a.p_link); l.status = "annule"; l.done_rev = l.rev; },
    calendar_series_ended: (a) => { state.endedSeries.push(a.p_series); },
    calendar_adopt: (a) => { state.adopted.push(a); return "id"; },
    calendar_token_read: () => (state.token ? [state.token] : []),
    calendar_token_write: (a) => { state.token = { access_token: a.p_access, refresh_token: a.p_refresh ?? state.token?.refresh_token ?? null, expires_at: a.p_expires_at }; },
    calendar_state_consume: (a) => {
      const s = state.states.get(a.p_state);
      if (!s || s.coach_id !== a.p_coach) return [];
      state.states.delete(a.p_state);
      return [s];
    },
    calendar_claim: (a) => [{ coach_id: a.p_coach ?? "coach", calendar_id: state.calendarId, lock_token: "verrou" }],
    calendar_release: (a) => { state.released.push(a); },
    calendar_choose: (a) => { state.calendarId = a.p_calendar_id; },
    calendar_disconnect: () => { state.token = null; state.calendarId = null; },
    calendar_sync_target: () => state.target,
    i_am_coach: () => state.isCoach,
  };

  const db: Db = {
    rpc: async (fn, args = {}) => {
      if (!rpcs[fn]) throw new Error(`rpc inconnue : ${fn}`);
      return { data: rpcs[fn](args as Record<string, never>) ?? null, error: null };
    },
    from: (table) => {
      const rows = () => table === "appointment_calendar" ? state.links.map((l) => ({ event_id: l.event_id })) : [];
      const q = {
        select: () => q, eq: () => q,
        maybeSingle: async () => ({ data: { calendar_id: state.calendarId }, error: null }),
        insert: async (r: { state: string; coach_id: string; code_verifier: string; redirect_uri: string }) => { state.states.set(r.state, r); return { error: null }; },
        update: (p: { status?: string }) => { if (p.status) state.status = p.status; return q; },
        then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows(), error: null }).then(ok),
      };
      return q;
    },
  };
  return { db, state, change };
}

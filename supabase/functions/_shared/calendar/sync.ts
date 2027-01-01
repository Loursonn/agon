import type { Db } from "../oauth.ts";
import { CalendarError, type CalendarEvent, type CalendarPort, type EventWrite } from "./port.ts";

/**
 * Synchro d'un coach avec son agenda, dans les deux sens.
 *
 *   1. lire l'agenda ;
 *   2. appliquer dans Agon ce que le coach y a changé (heure, suppression) ;
 *   3. enregistrer ses heures prises ;
 *   4. écrire dans l'agenda ce qui a changé dans Agon.
 *
 * Pas de boucle : `synced_from/to` est l'heure sur laquelle les deux étaient
 * d'accord. L'agenda s'en écarte = le coach a bougé. Agon s'en écarte = Agon
 * a bougé. Les deux à la fois : Agon gagne, et réécrit.
 */

const DAY_MS = 86_400_000;
/** Plus loin que les 90 jours ouverts au maximum à la réservation. */
export const WINDOW_DAYS = 100;
const MAX_WRITES = 40;

export interface Link {
  id: string;
  appointment_id: string | null;
  event_id: string | null;
  adopted: boolean;
  rev: number;
  due: boolean;
  synced_from: string | null;
  synced_to: string | null;
  status: "propose" | "confirme" | "refuse" | "annule" | "passe";
  starts_at: string | null;
  ends_at: string | null;
  timezone: string | null;
  title: string | null;
  first_name: string | null;
  video_mode: "lien" | "telephone" | "meet" | null;
  video_url: string | null;
  series_id: string | null;
  series_event_id: string | null;
  series_day: string | null;
}

export interface SyncReport { moved: number; deleted: number; written: number; failed: number }

const same = (a: string | null, b: string | null) => a !== null && b !== null && Date.parse(a) === Date.parse(b);
const live = (l: Link) => l.status === "propose" || l.status === "confirme" || l.status === "refuse";

async function rpc<T>(db: Db, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(`${fn} : ${error.message}`);
  return data as T;
}

/** Jour local « AAAA-MM-JJ » d'un instant. */
export function dayIn(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** « Léa : PH (ATTENTE) », « Léa : PH ✅ », « Léa : PH (À RECALER) ». Un autre titre que « Point hebdo » reste entier. */
export function eventTitle(l: Pick<Link, "first_name" | "title" | "status">): string {
  const label = !l.title || l.title.trim().toLowerCase() === "point hebdo" ? "PH" : l.title.trim();
  const end = l.status === "confirme" ? "✅" : l.status === "refuse" ? "(À RECALER)" : l.status === "propose" ? "(ATTENTE)" : "(ANNULÉ)";
  return `${l.first_name ? `${l.first_name} : ` : ""}${label} ${end}`;
}

/** Ce qu'Agon écrit. `event` : l'événement tel qu'il est aujourd'hui, `null` = à créer. */
export function eventWrite(l: Link, event: CalendarEvent | null): EventWrite {
  const w: EventWrite = {
    title: eventTitle(l),
    busy: l.status !== "refuse",
    tone: l.status === "confirme" ? "confirme" : l.status === "refuse" ? "libre" : "attente",
  };
  if (!event || !same(event.from, l.starts_at) || !same(event.to, l.ends_at)) {
    w.from = l.starts_at!;
    w.to = l.ends_at!;
    w.timezone = l.timezone!;
  }
  // Lieu et visio d'un événement que le coach a créé lui-même : on n'y touche pas.
  if (!l.adopted) {
    w.location = l.video_mode === "lien" ? l.video_url : l.video_mode === "telephone" ? "Téléphone" : null;
    if (l.video_mode !== "meet" && event?.videoUrl) w.removeVideo = true;
  }
  if (l.video_mode === "meet" && !event?.videoUrl) w.createVideo = `${l.id}-${l.rev}`;
  return w;
}

export async function syncCoach(db: Db, port: CalendarPort, coachId: string, calendarId: string, lockToken: string, now = Date.now()): Promise<SyncReport> {
  const report: SyncReport = { moved: 0, deleted: 0, written: 0, failed: 0 };
  const events = await port.list(calendarId, new Date(now - DAY_MS).toISOString(), new Date(now + WINDOW_DAYS * DAY_MS).toISOString());
  const byId = new Map(events.map((e) => [e.id, e]));
  const readLinks = () => rpc<Link[] | null>(db, "calendar_links", { p_coach: coachId }).then((r) => r ?? []);

  /*
    Une date de série : son identifiant change quand le coach déplace TOUTE la
    série. On la retrouve alors par sa série et son jour.
  */
  const inSeries = (l: Link): CalendarEvent | undefined => {
    if (!l.series_event_id || !l.series_day || !l.timezone) return undefined;
    const own = events.filter((e) => e.masterId === l.series_event_id && e.originalFrom && dayIn(e.originalFrom, l.timezone!) === l.series_day);
    return own.find((e) => !e.cancelled) ?? own[0];
  };
  const find = async (l: Link): Promise<CalendarEvent | null> => {
    const direct = l.event_id ? byId.get(l.event_id) : undefined;
    if (direct && !direct.cancelled) return direct;
    const seen = inSeries(l) ?? direct;
    if (seen) return seen;
    // Hors de la fenêtre lue : seul l'agenda peut dire s'il existe encore.
    return l.event_id ? await port.get(calendarId, l.event_id) : null;
  };

  // ── Agenda → Agon ──
  const found = new Map<string, CalendarEvent>();
  const force = new Set<string>();
  for (const l of await readLinks()) {
    if (!l.appointment_id || !live(l)) continue;
    const isNew = l.synced_from === null;
    if (isNew && !l.adopted) continue;
    const e = await find(l);
    if (!e || e.cancelled) {
      await rpc(db, "calendar_event_deleted", { p_link: l.id });
      // Date absente d'une série encore suivie : le coach a mis fin à la série.
      if (!e && l.series_id && l.series_event_id) await rpc(db, "calendar_series_ended", { p_series: l.series_id });
      report.deleted++;
      continue;
    }
    found.set(l.id, e);
    const known = isNew ? [l.starts_at, l.ends_at] : [l.synced_from, l.synced_to];
    if (!same(e.from, known[0]) || !same(e.to, known[1])) {
      const applied = e.from && e.to
        ? await rpc<boolean>(db, "calendar_event_moved", { p_link: l.id, p_from: e.from, p_to: e.to })
        : false;
      if (applied) report.moved++;
      else force.add(l.id); // heure impossible, ou Agon a bougé aussi : Agon réécrit la sienne
    } else if (e.id !== l.event_id) {
      force.add(l.id);
    } else if (l.video_mode === "meet" && e.videoUrl && e.videoUrl !== l.video_url) {
      await rpc(db, "calendar_pushed", { p_link: l.id, p_rev: 0, p_event_id: e.id, p_from: l.synced_from, p_to: l.synced_to, p_video_url: e.videoUrl });
    }
  }

  await rpc(db, "calendar_pulled", {
    p_coach: coachId, p_token: lockToken,
    p_busy: events.filter((e) => e.busy).flatMap((e) => (e.from && e.to ? [{ id: e.id, from: e.from, to: e.to }]
      : e.days ? [{ id: e.id, from: e.days.from, to: e.days.to }] : [])),
  });

  // ── Agon → agenda ──
  const todo = (await readLinks()).filter((l) => l.due || force.has(l.id)).slice(0, MAX_WRITES);
  for (const l of todo) {
    try {
      if (await write(db, port, calendarId, l, found.get(l.id) ?? null)) report.written++;
    } catch (e) {
      if (e instanceof CalendarError && e.kind === "auth") throw e;
      report.failed++;
      await rpc(db, "calendar_push_failed", { p_link: l.id, p_error: e instanceof Error ? e.message : "erreur" });
      // Google en panne ou saturé : inutile d'insister sur les suivants.
      if (e instanceof CalendarError && e.kind === "retry") break;
    }
  }
  return report;
}

async function write(db: Db, port: CalendarPort, calendarId: string, l: Link, event: CalendarEvent | null): Promise<boolean> {
  const done = (eventId: string | null, from: string | null, to: string | null, video: string | null) =>
    rpc(db, "calendar_pushed", { p_link: l.id, p_rev: l.rev, p_event_id: eventId, p_from: from, p_to: to, p_video_url: video });

  // L'heure est passée pendant une panne : l'agenda garde ce qu'il a.
  if (l.status === "passe") {
    await done(null, l.synced_from, l.synced_to, null);
    return false;
  }
  if (!l.appointment_id || !live(l)) {
    // Annulé. L'événement d'Agon disparaît ; celui que le coach avait créé reste, libéré.
    if (l.event_id && l.adopted) {
      await port.patch(calendarId, l.event_id, { title: eventTitle(l), busy: false, tone: "libre" }).catch((e) => {
        if (!(e instanceof CalendarError && e.kind === "gone")) throw e;
      });
    } else if (l.event_id) {
      await port.remove(calendarId, l.event_id);
    }
    await done(null, l.synced_from, l.synced_to, null);
    return l.event_id !== null;
  }

  let out: CalendarEvent;
  if (event) {
    out = await port.patch(calendarId, event.id, eventWrite(l, event), event.etag);
  } else {
    if (!l.event_id) throw new CalendarError("gone", "date absente de la série");
    try {
      out = await port.insert(calendarId, l.event_id, eventWrite(l, null));
    } catch (e) {
      // Déjà créé par un essai dont la réponse s'est perdue : on le met à jour.
      if (!(e instanceof CalendarError && e.kind === "conflict")) throw e;
      out = await port.patch(calendarId, l.event_id, eventWrite(l, await port.get(calendarId, l.event_id)));
    }
  }
  // La visio se crée à part : souvent prête tout de suite, sinon relue au passage suivant.
  if (l.video_mode === "meet" && !out.videoUrl) out = (await port.get(calendarId, out.id)) ?? out;
  await done(out.id, l.starts_at, l.ends_at, l.video_mode === "meet" ? out.videoUrl : null);
  return true;
}

// ─────────────────────── Événements déjà dans l'agenda ───────────────────────

export interface Candidate {
  /** Événement, ou première date à venir de la série. */
  event_id: string;
  master_id: string | null;
  title: string;
  from: string;
  to: string;
  /** Dates à venir lues (série). */
  count: number;
}

/** Ce que le coach peut relier : événements datés à venir, une ligne par série, sans ceux d'Agon. */
export function candidates(events: CalendarEvent[], linkedEvents: Set<string>, linkedSeries: Set<string>, now = Date.now()): Candidate[] {
  const out = new Map<string, Candidate>();
  const ordered = events.filter((e) => e.busy && e.from && e.to && Date.parse(e.from) > now)
    .sort((a, b) => Date.parse(a.from!) - Date.parse(b.from!));
  for (const e of ordered) {
    const minutes = (Date.parse(e.to!) - Date.parse(e.from!)) / 60_000;
    if (minutes < 10 || minutes > 240 || linkedEvents.has(e.id) || (e.masterId && linkedSeries.has(e.masterId))) continue;
    const key = e.masterId ?? e.id;
    const seen = out.get(key);
    if (seen) seen.count++;
    else out.set(key, { event_id: e.id, master_id: e.masterId, title: e.title, from: e.from!, to: e.to!, count: 1 });
  }
  return [...out.values()];
}

/** Intervalle en semaines d'une série « un jour par semaine », `null` pour toute autre répétition. */
export function weeklyInterval(recurrence: string[]): number | null {
  const rules = recurrence.filter((r) => r.startsWith("RRULE:"));
  if (rules.length !== 1) return null;
  const parts = new Map(rules[0].slice(6).split(";").map((p) => p.split("=") as [string, string]));
  if (parts.get("FREQ") !== "WEEKLY" || (parts.get("BYDAY") ?? "").includes(",")) return null;
  const n = Number(parts.get("INTERVAL") ?? 1);
  return Number.isInteger(n) && n >= 1 && n <= 8 ? n : null;
}

export type AdoptResult = "ok" | "introuvable" | "repetition" | "deja" | "pris" | "refuse";

/** Relie un événement (ou sa série) à l'athlète choisi par le coach. Relu dans l'agenda : rien ne vient de l'écran. */
export async function adopt(
  db: Db, port: CalendarPort, p: { coachId: string; calendarId: string; athleteId: string; eventId: string; series: boolean }, now = Date.now(),
): Promise<AdoptResult> {
  const e = await port.get(p.calendarId, p.eventId);
  if (!e || e.cancelled || !e.from || !e.to) return "introuvable";
  let from = e.from;
  let to = e.to;
  let interval = 1;
  const masterId = p.series ? e.masterId : null;
  if (p.series) {
    const master = masterId ? await port.get(p.calendarId, masterId) : null;
    if (!master || master.cancelled || !master.from || !master.to) return "introuvable";
    const n = weeklyInterval(master.recurrence);
    if (n === null) return "repetition";
    interval = n;
    // L'heure habituelle, pas celle d'une semaine déplacée à la main.
    const usual = (await port.list(p.calendarId, new Date(now).toISOString(), new Date(now + WINDOW_DAYS * DAY_MS).toISOString()))
      .filter((x) => x.masterId === masterId && x.originalFrom && Date.parse(x.originalFrom) > now)
      .map((x) => x.originalFrom!).sort()[0];
    if (!usual) return "introuvable";
    from = usual;
    to = new Date(Date.parse(usual) + Date.parse(master.to) - Date.parse(master.from)).toISOString();
  }
  const { error } = await db.rpc("calendar_adopt", {
    p_coach: p.coachId, p_athlete: p.athleteId, p_event_id: p.eventId, p_from: from, p_to: to,
    p_confirmed: !p.series && e.title.includes("✅"), p_video_url: e.videoUrl, p_master: masterId, p_interval: interval,
  });
  if (!error) return "ok";
  const code = (error as { code?: string }).code;
  if (code === "RDV05") return "deja";
  if (code === "RDV01") return "pris";
  if (code === "RDV04") return "introuvable";
  if (code === "42501") return "refuse";
  throw new Error(`calendar_adopt : ${error.message}`);
}

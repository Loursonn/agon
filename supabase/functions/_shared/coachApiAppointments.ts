/**
 * Rendez-vous coach / athlète pour l'assistant du coach : lecture des prochains
 * rendez-vous, proposition, annulation.
 *
 * Tout passe par les fonctions SQL `coach_api_appointment_*`, qui suivent les
 * mêmes règles que l'app. Deux choses ne sortent jamais : l'agenda Google du
 * coach (ni titre, ni heure prise, ni « occupé ») et le mot laissé par l'athlète.
 */
import { appointmentWhen } from "./domain/appointmentTime.ts";
import { cleanText, fail, int, type Obj, oneOf, onlyKeys, reqText } from "./coachApiCheck.ts";
import { ApplyConflict, type Db, type Row, type UndoStep } from "./coachApiDb.ts";

export const API_VIDEO_MODES = ["lien", "telephone", "meet"] as const;
export type ApiVideoMode = typeof API_VIDEO_MODES[number];

export interface AppointmentOp {
  op: "propose_appointment";
  date: string;
  time: string;
  timezone: string;
  minutes: number;
  title: string;
  video: ApiVideoMode;
  video_url: string | null;
  note: string | null;
}

/** Réglages du coach (Paramètres › Rendez-vous) : ils complètent la proposition. */
export interface BookingDefaults {
  timezone: string;
  minutes: number;
  video: ApiVideoMode;
  video_url: string | null;
  /** Un agenda Google est relié : Agon peut créer un lien Meet. */
  canMeet: boolean;
  now: Date;
}

export const APPOINTMENT_LIMITS = { ops: 10, title: 80, note: 500, minMinutes: 10, maxMinutes: 240, horizonDays: 90 } as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Jour et heure d'un instant dans un fuseau : `["2027-01-12", "18:00"]`. */
export function localParts(at: Date, timeZone: string): [string, string] {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  return [date, time];
}

function day(v: unknown, path: string): string {
  const ok = typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  if (!ok) fail(path, "date AAAA-MM-JJ attendue");
  return v as string;
}

const startMs = (op: { date: string; time: string }) => Date.parse(`${op.date}T${op.time}:00Z`);

function parseOp(o: Obj, path: string, b: BookingDefaults): AppointmentOp {
  oneOf(o.op, ["propose_appointment"], `${path}.op`);
  onlyKeys(o, ["op", "date", "time", "minutes", "title", "video", "video_url", "note"], path);
  const date = day(o.date, `${path}.date`);
  if (typeof o.time !== "string" || !TIME.test(o.time)) fail(`${path}.time`, "heure HH:MM attendue (24 h)");
  const time = o.time;

  const [today, clock] = localParts(b.now, b.timezone);
  if (`${date} ${time}` <= `${today} ${clock}`) fail(path, "cette heure est déjà passée");
  if (Date.parse(date) - Date.parse(today) > APPOINTMENT_LIMITS.horizonDays * 86_400_000) {
    fail(`${path}.date`, `${APPOINTMENT_LIMITS.horizonDays} jours à l'avance au maximum`);
  }

  const url = o.video_url === undefined ? null : reqText(o.video_url, 500, `${path}.video_url`);
  if (url && !/^https:\/\/\S+$/.test(url)) fail(`${path}.video_url`, "adresse https:// attendue");
  const asked = o.video === undefined ? null : oneOf(o.video, API_VIDEO_MODES, `${path}.video`);
  if (asked === "meet" && !b.canMeet) fail(`${path}.video`, "« meet » demande un agenda Google relié (Paramètres › Rendez-vous)");
  if (url && asked && asked !== "lien") fail(`${path}.video_url`, "seulement avec \"video\": \"lien\"");
  const wanted = asked ?? (url ? "lien" : b.video);
  const video = wanted === "meet" && !b.canMeet ? "lien" : wanted;

  return {
    op: "propose_appointment",
    date,
    time,
    timezone: b.timezone,
    minutes: o.minutes === undefined ? b.minutes : int(o.minutes, APPOINTMENT_LIMITS.minMinutes, APPOINTMENT_LIMITS.maxMinutes, `${path}.minutes`),
    title: o.title === undefined ? "Point hebdo" : reqText(o.title, APPOINTMENT_LIMITS.title, `${path}.title`),
    video,
    video_url: video === "lien" ? url ?? b.video_url : null,
    note: o.note === undefined ? null : cleanText(o.note, APPOINTMENT_LIMITS.note, `${path}.note`) || null,
  };
}

export function parseAppointmentOps(raw: Obj[], booking: BookingDefaults | undefined): AppointmentOp[] {
  if (!booking) fail("kind", "rendez_vous : pas de rendez-vous possible avec toi-même");
  if (raw.length > APPOINTMENT_LIMITS.ops) fail("ops", `${APPOINTMENT_LIMITS.ops} rendez-vous maximum`);
  const ops = raw.map((o, i) => parseOp(o, `ops[${i}]`, booking));
  ops.forEach((a, i) => {
    const clash = ops.findIndex((b, j) => j < i && startMs(a) < startMs(b) + b.minutes * 60_000 && startMs(b) < startMs(a) + a.minutes * 60_000);
    if (clash >= 0) fail(`ops[${i}]`, `même heure que ops[${clash}]`);
  });
  return ops;
}

/** « mardi 12 janvier à 18 h ». */
export const appointmentOpWhen = (op: Pick<AppointmentOp, "date" | "time">) => appointmentWhen(`${op.date}T${op.time}:00Z`, "UTC");

// ─────────────────────────────── Écriture ───────────────────────────────────

const REFUSALS: Record<string, string> = {
  RDV01: "un autre rendez-vous confirmé occupe cette heure",
  RDV04: "cette heure est déjà passée",
};

export async function applyAppointmentOps(db: Db, athleteId: string, coachId: string, ops: AppointmentOp[], journal: UndoStep[]) {
  for (const op of ops) {
    const { data, error } = await db.rpc("coach_api_appointment_propose", {
      p_coach: coachId, p_athlete: athleteId, p_day: op.date, p_time: op.time, p_timezone: op.timezone,
      p_minutes: op.minutes, p_title: op.title, p_video_mode: op.video, p_video_url: op.video_url, p_note: op.note,
    });
    if (error) {
      const why = REFUSALS[error.code as string];
      if (why) throw new ApplyConflict(`${appointmentOpWhen(op)} : ${why}`);
      throw new Error("coach_api_appointment_propose: " + error.message);
    }
    journal.push({ t: "appointment", id: data.id, starts_at: data.starts_at });
  }
}

type AppointmentStep = Extract<UndoStep, { t: "appointment" }>;

async function readAppointment(db: Db, athleteId: string, coachId: string, id: string): Promise<Row | null> {
  const { data, error } = await db.from("appointments").select("id, status, starts_at")
    .eq("id", id).eq("athlete_id", athleteId).eq("coach_id", coachId).maybeSingle();
  if (error) throw new Error("appointments: " + error.message);
  return data;
}

/** L'athlète a accepté, ou l'heure a bougé : annuler demande un second oui du coach. */
export async function appointmentChanged(db: Db, athleteId: string, coachId: string, s: AppointmentStep): Promise<boolean> {
  const row = await readAppointment(db, athleteId, coachId, s.id);
  if (!row || row.status === "annule" || row.status === "passe") return false;
  return row.status === "confirme" || Date.parse(row.starts_at as string) !== Date.parse(s.starts_at);
}

/** Annule le rendez-vous ; un rendez-vous passé reste (1 élément gardé). */
export async function undoAppointment(db: Db, athleteId: string, coachId: string, s: AppointmentStep): Promise<number> {
  const row = await readAppointment(db, athleteId, coachId, s.id);
  if (!row || row.status === "annule") return 0;
  if (row.status === "passe") return 1;
  const { error } = await db.rpc("coach_api_appointment_cancel", { p_coach: coachId, p_id: s.id });
  if (error?.code === "RDV02") return 1;
  if (error) throw new Error("coach_api_appointment_cancel: " + error.message);
  return 0;
}

// ─────────────────────────────── Lecture ────────────────────────────────────

const STATES: Record<string, string> = { propose: "en_attente", confirme: "confirme", refuse: "a_recaler" };

export interface AppointmentRow {
  id: string;
  athlete_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  timezone: string;
  status: string;
  video_mode: string;
  video_url: string | null;
  series_id: string | null;
}

export function buildAppointments(rows: AppointmentRow[], names: Map<string, string | null>) {
  return rows.filter((r) => names.has(r.athlete_id) && r.status in STATES).map((r) => {
    const [date, heure] = localParts(new Date(r.starts_at), r.timezone);
    return {
      id: r.id,
      athlete_id: r.athlete_id,
      prenom: names.get(r.athlete_id) ?? null,
      titre: r.title,
      date,
      heure,
      fuseau: r.timezone,
      duree_min: Math.round((Date.parse(r.ends_at) - Date.parse(r.starts_at)) / 60_000),
      etat: STATES[r.status],
      appel: r.video_mode === "telephone" ? "telephone" : "visio",
      lien: r.video_mode === "telephone" ? null : r.video_url,
      point_hebdo: r.series_id !== null,
    };
  });
}

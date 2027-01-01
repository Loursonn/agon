// coach-api — API de l'assistant IA personnel d'un coach (Claude).
//
// Lecture des données des athlètes qui l'ont accepté, et propositions :
// déposées pour que le coach les applique d'un clic dans Agon, ou appliquées
// tout de suite quand le coach l'a demandé à son assistant. Chaque
// application garde l'état d'avant et s'annule (POST /drafts/:id/annuler).
//
// Deux façons de s'authentifier :
//  - la clé `agon_…` de l'assistant, pour toutes les routes ;
//  - la session Supabase du coach, depuis l'app, pour appliquer et annuler
//    seulement (l'application se fait ici, au même endroit que pour
//    l'assistant, et le journal d'annulation n'est écrit que par le serveur).
//
// Documentation pour les coachs : docs/API_COACH.md.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  AI_ASSISTANT_SINCE, aiConsentScope, type DraftKind, type DraftOp, type PlanState, normName, validateDraft, type ProgSessionShape,
  type VideoBank, type VideoBankEntry, videoKey,
} from "../_shared/coachApiOps.ts";
import { ApplyConflict, applyDraft, parseUndo, UndoConflict, undoSteps } from "../_shared/coachApiApply.ts";
import { readSummaryHealth } from "../_shared/coachApiHealth.ts";
import { readHealthDetails } from "../_shared/coachApiHealthDetails.ts";
import { analysesWithoutWatch, everHadWatch, readWatchEfforts, refsWithoutWatch } from "../_shared/watchOrigin.ts";
import { type PaceAnalysisRow, type PaceRefRow, paceRefsFrom, paceTargetsOf } from "../_shared/coachApiPaces.ts";
import { apiRunContext, buildFiches, buildHabits, buildPeriodisation, buildSummary, energyModality, energyPlannedKm, energySessionsOut, firstName, parsePeriod, readProgram, type SummaryInput } from "../_shared/coachApiRead.ts";
import { readBilanInput, readCoachingStart, readOccurrenceLogs } from "../_shared/bilanRead.ts";
import { buildBilanOut, withoutWatch } from "../_shared/coachApiBilan.ts";
import { bilanPeriod, computeBilan, energySessionOf } from "../_shared/domain/bilan.ts";
import { runPlanNeeds } from "../_shared/domain/plannedRunKm.ts";
import { addDays } from "../_shared/domain/dates.ts";
import type { CareState } from "../_shared/coachApiCare.ts";
import { emptyPlanState, type LifeEventState } from "../_shared/coachApiPlan.ts";
import { cleanText, Invalid, isObj, oneOf, onlyKeys, reqText } from "../_shared/coachApiCheck.ts";
import { collectDocIds } from "../_shared/fiches.ts";
import { type AppointmentRow, type BookingDefaults, buildAppointments } from "../_shared/coachApiAppointments.ts";
import { API_FICHE_CATEGORIES, ficheDeleteRefusal } from "../_shared/coachApiFiches.ts";
import { INJURY_EXPORT_COLUMNS } from "../_shared/domain/injuries.ts";
import { assignmentTouched, type EnergyEditTarget } from "../_shared/coachApiEnergyEdit.ts";

const RATE_LIMIT_PER_MINUTE = 60;
const MAX_BODY_BYTES = 100_000;
/** Fiche déposée : 10 Mo, la limite du bucket `docs` (en base64 : un tiers de plus). */
const MAX_FICHE_BYTES = 10 * 1024 * 1024;
const MAX_FICHE_BODY = 14_500_000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  // `x-client-info` et `apikey` : ajoutés par supabase-js. Sans eux, le navigateur
  // bloque « Appliquer » et « Annuler » depuis l'app.
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", ...extra },
  });

/** Erreur destinée à l'appelant : un code stable, et une phrase pour corriger. */
const fail = (status: number, error: string, message: string, extra: Record<string, string> = {}) =>
  json({ error, message }, status, extra);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^agon_[A-Za-z0-9]{32,64}$/;

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Date du jour à Paris : c'est le calendrier des athlètes, pas celui d'UTC. */
function todayParis(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}

interface Caller {
  /** Null quand l'appel vient de l'app (session du coach). */
  keyId: string | null;
  coachId: string;
  via: "api" | "app";
}

interface AllowedAthlete {
  id: string;
  first_name: string | null;
  full_name: string | null;
  /** Accord IA donné sous le texte qui nomme les détails santé (`AI_HEALTH_DETAILS_SINCE`). */
  health_details: boolean;
  /** Accord IA donné sous le texte qui nomme les raisons d'annulation (`AI_CANCEL_REASONS_SINCE`). */
  cancel_reasons: boolean;
  /** Accord IA donné sous le texte qui nomme les notes de bloc (`AI_BLOCK_NOTES_SINCE`). */
  block_notes: boolean;
  /** Accord IA donné sous le texte qui nomme les rendez-vous (`AI_APPOINTMENTS_SINCE`). */
  appointments: boolean;
}

/**
 * Athlètes du coach dont les données peuvent partir chez son assistant IA :
 * rattachés à lui, et ayant accepté le traitement IA sous un texte qui nomme
 * cet assistant (`doc_version >= AI_ASSISTANT_SINCE`). Un accord donné sous
 * l'ancien texte, qui ne nommait que Google Gemini, ne compte pas.
 *
 * Les autres n'existent pas pour l'API — même leur prénom ne sort pas.
 */
async function allowedAthletes(admin: SupabaseClient, coachId: string): Promise<Map<string, AllowedAthlete>> {
  // Athlètes co-coachés : mêmes droits que ceux dont il est le coach référent
  const { data: coLinks, error: lErr } = await admin
    .from("athlete_co_coaches")
    .select("athlete_id")
    .eq("co_coach_id", coachId);
  if (lErr) throw new Error("athlete_co_coaches: " + lErr.message);
  const coIds = (coLinks ?? []).map((l) => l.athlete_id as string);

  let q = admin.from("profiles").select("id, first_name, full_name");
  // Un coach-athlète qui se coache lui-même (coach_id = lui) est aussi son
  // propre athlète : visible s'il a donné l'accord, comme les autres.
  q = coIds.length ? q.or(`coach_id.eq.${coachId},id.in.(${coIds.join(",")})`) : q.eq("coach_id", coachId);
  const { data: athletes, error } = await q;
  if (error) throw new Error("profiles: " + error.message);
  const ids = (athletes ?? []).map((a) => a.id as string);
  if (ids.length === 0) return new Map();

  const { data: consents, error: cErr } = await admin
    .from("current_consents")
    .select("user_id, doc_version")
    .in("user_id", ids)
    .eq("purpose", "ai_programming")
    .eq("granted", true)
    .gte("doc_version", AI_ASSISTANT_SINCE);
  if (cErr) throw new Error("current_consents: " + cErr.message);

  // user_id → version du texte accepté (la vue n'a qu'une ligne par finalité).
  const accepted = new Map((consents ?? []).map((c) => [c.user_id as string, String(c.doc_version)]));
  return new Map(
    (athletes ?? [])
      .filter((a) => accepted.has(a.id as string))
      .map((a) => [a.id as string, { ...a, ...aiConsentScope(accepted.get(a.id as string)!) } as AllowedAthlete]),
  );
}

/**
 * Trace l'accès avant de servir. Si la trace ne peut pas être écrite, on ne
 * sert pas : une transmission qu'on ne peut pas retrouver ensuite est une
 * transmission qu'on ne pourra pas déclarer à l'athlète qui le demande.
 */
async function logAccess(admin: SupabaseClient, caller: Caller, route: string, athleteId: string | null) {
  // Le journal trace ce que l'assistant a lu ; le coach dans l'app n'est pas
  // un tiers.
  if (!caller.keyId) return;
  const { error } = await admin.from("coach_api_access_log").insert({
    key_id: caller.keyId,
    coach_id: caller.coachId,
    athlete_id: athleteId,
    route,
  });
  if (error) throw new Error("access_log: " + error.message);
}

async function appData(admin: SupabaseClient, athleteId: string, keys: string[]) {
  const { data, error } = await admin
    .from("app_data")
    .select("key, value")
    .eq("athlete_id", athleteId)
    .in("key", keys);
  if (error) throw new Error("app_data: " + error.message);
  const values: Record<string, unknown> = {};
  for (const row of data ?? []) values[row.key as string] = row.value;
  return { values };
}

/**
 * Prochaine occurrence de chaque séance : le nombre de fois qu'elle a été
 * planifiée avant aujourd'hui (hors séances sautées), plus un. Même compte
 * que `fetchOccurrencesForSessions` côté app.
 */
async function nextOccurrences(admin: SupabaseClient, athleteId: string, sessionIds: string[], today: string) {
  const out = new Map<string, number>();
  await Promise.all(sessionIds.map(async (sid) => {
    const { count, error } = await admin
      .from("workout_logs")
      .select("id", { count: "exact", head: true })
      .eq("athlete_id", athleteId)
      .eq("session_id", sid)
      .neq("status", "skipped")
      .lt("scheduled_date", today);
    if (error) throw new Error("workout_logs: " + error.message);
    out.set(sid, (count ?? 0) + 1);
  }));
  return out;
}

/** Bibliothèque visible du coach : exercices publics et les siens. */
async function library(admin: SupabaseClient, coachId: string) {
  const { data, error } = await admin
    .from("exercises")
    .select("id, name")
    .or(`is_public.eq.true,created_by.eq.${coachId}`)
    .limit(5000);
  if (error) throw new Error("exercises: " + error.message);
  const map = new Map<string, { id: string; name: string }>();
  for (const e of data ?? []) {
    const k = normName(e.name as string);
    if (k && !map.has(k)) map.set(k, { id: e.id as string, name: e.name as string });
  }
  return map;
}

/**
 * Banque d'exercices pour `set_exercise_video` : exercices visibles du coach
 * (publics et les siens) par nom exact, avec leur vidéo, et son droit de
 * modifier la banque (même règle que la policy `exercises_update_certified`).
 */
async function videoBank(admin: SupabaseClient, coachId: string): Promise<VideoBank> {
  const [{ data: me, error: pErr }, { data, error }] = await Promise.all([
    admin.from("profiles").select("is_admin, is_certified_coach").eq("id", coachId).maybeSingle(),
    admin.from("exercises").select("id, name, youtube_id").or(`is_public.eq.true,created_by.eq.${coachId}`).limit(5000),
  ]);
  if (pErr) throw new Error("profiles: " + pErr.message);
  if (error) throw new Error("exercises: " + error.message);
  const byName = new Map<string, VideoBankEntry[]>();
  for (const e of data ?? []) {
    const k = videoKey(e.name as string);
    if (!k) continue;
    const list = byName.get(k) ?? [];
    list.push({ id: e.id as string, name: e.name as string, youtube_id: (e.youtube_id as string | null) || null });
    byName.set(k, list);
  }
  return { canEdit: me?.is_admin === true || me?.is_certified_coach === true, byName };
}

/** La proposition pose-t-elle une vidéo d'exercice ? (lu avant validation) */
function hasVideoOp(raw: unknown): boolean {
  const ops = (raw as { ops?: unknown } | null)?.ops;
  return Array.isArray(ops) && ops.some((o) => (o as { op?: unknown } | null)?.op === "set_exercise_video");
}

/** Séances énergétiques citées par des `update_energy_session` (identifiants bien formés seulement). */
function energyEditIds(raw: unknown): string[] {
  const ops = (raw as { ops?: unknown } | null)?.ops;
  if (!Array.isArray(ops)) return [];
  const ids = ops.flatMap((o) => {
    const x = o as { op?: unknown; energy_session_id?: unknown } | null;
    return x?.op === "update_energy_session" && typeof x.energy_session_id === "string" && UUID.test(x.energy_session_id)
      ? [x.energy_session_id]
      : [];
  });
  return [...new Set(ids)].slice(0, 50);
}

/**
 * État des séances énergétiques à modifier : propriétaire, et séances
 * programmées (réalisées, commencées ou notées ; chez un autre athlète).
 */
async function energyEditState(admin: SupabaseClient, athleteId: string, ids: string[]): Promise<Map<string, EnergyEditTarget>> {
  const out = new Map<string, EnergyEditTarget>();
  if (ids.length === 0) return out;
  const { data: rows, error } = await admin.from("energy_sessions").select("id, name, athlete_id, session_kind").in("id", ids);
  if (error) throw new Error("energy_sessions: " + error.message);
  const { data: asg, error: aErr } = await admin
    .from("energy_session_assignments")
    .select("energy_session_id, athlete_id, status, block_logs, rpe_score")
    .in("energy_session_id", ids);
  if (aErr) throw new Error("energy_session_assignments: " + aErr.message);
  for (const r of rows ?? []) {
    // Séance d'un autre athlète : comme si elle n'existait pas.
    if (r.athlete_id !== null && r.athlete_id !== athleteId) continue;
    const mine = (asg ?? []).filter((a) => a.energy_session_id === r.id);
    out.set(r.id as string, {
      name: r.name as string,
      athlete_id: (r.athlete_id as string | null) ?? null,
      session_kind: (r.session_kind as string | null) ?? null,
      shared: mine.some((a) => a.athlete_id !== athleteId),
      touched: mine.some((a) => assignmentTouched(a)),
    });
  }
  return out;
}

/** Noms des exercices que la proposition ajoute à la banque. */
function newExerciseNames(draft: { ops?: unknown }): string[] {
  const ops = Array.isArray(draft.ops) ? draft.ops : [];
  return ops.flatMap((o) => {
    const x = o as { op?: unknown; name?: unknown } | null;
    return x?.op === "create_exercise" && typeof x.name === "string" ? [x.name] : [];
  });
}

const VIDEO_NOTE = " Vidéo de la banque, visible pour tous les athlètes qui ont cet exercice.";

function newExerciseNote(names: string[], applied: boolean): string {
  if (names.length === 0) return "";
  const list = names.map((n) => `« ${n} »`).join(", ");
  return applied
    ? ` Nouvel exercice dans la banque : ${list} (avec sa vidéo).`
    : ` Nouvel exercice dans la banque à l'application : ${list} (avec sa vidéo).`;
}

/**
 * Séances énergétiques qu'une semaine peut placer chez cet athlète : la
 * banque du coach (les siennes et les publiques) et les copies déjà faites
 * pour lui. Jamais celles d'un autre athlète.
 */
async function energyForAthlete(admin: SupabaseClient, coachId: string, athleteId: string) {
  const { data, error } = await admin
    .from("energy_sessions")
    .select("id, name")
    .is("archived_at", null)
    .or(`athlete_id.eq.${athleteId},and(athlete_id.is.null,or(is_public.eq.true,created_by.eq.${coachId}))`)
    .limit(5000);
  if (error) throw new Error("energy_sessions: " + error.message);
  return new Map((data ?? []).map((e) => [e.id as string, { name: e.name as string }]));
}

/**
 * Périodisation, compétitions et tests de l'athlète. `dates` : jours cités
 * par des retraits du planning, dont on charge aussi les placements.
 */
async function planState(admin: SupabaseClient, athleteId: string, dates: string[] = []): Promise<PlanState> {
  const q = async <T>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string) => {
    const { data, error } = await p;
    if (error) throw new Error(`${what}: ${error.message}`);
    return data ?? [];
  };
  const macros = await q(admin.from("macrocycles").select("id, name, start_date, end_date, objective").eq("athlete_id", athleteId).limit(200), "macrocycles");
  const mesos = macros.length === 0 ? [] : await q(
    admin.from("mesocycles")
      .select("id, macrocycle_id, name, start_date, end_date, objective, frequency, deload_week, volume_config, intensity_config")
      .in("macrocycle_id", macros.map((m) => m.id)).limit(500),
    "mesocycles",
  );
  const cycleCols = "id, mesocycle_id, name, start_date, end_date, objective";
  const [direct, viaMeso] = await Promise.all([
    q(admin.from("cycles").select(cycleCols).eq("athlete_id", athleteId).limit(500), "cycles"),
    mesos.length === 0 ? [] : q(admin.from("cycles").select(cycleCols).in("mesocycle_id", mesos.map((m) => m.id)).limit(500), "cycles"),
  ]);
  const cycles = [...new Map([...direct, ...viaMeso].map((c) => [c.id, c])).values()];
  const micros = cycles.length === 0 ? [] : await q(
    admin.from("microcycles").select("id, cycle_id, week_number, start_date, end_date, is_deload")
      .in("cycle_id", cycles.map((c) => c.id)).limit(3000),
    "microcycles",
  );
  const [competitions, tests, lifeEvents, placements, energyPlacements, themes] = await Promise.all([
    // Annulées exclues (cancelled_at) : l'assistant ne planifie pas autour.
    q(admin.from("competitions").select("id, name, date, type, priority, location").eq("athlete_id", athleteId).is("cancelled_at", null).order("date").limit(500), "competitions"),
    q(admin.from("test_sessions").select("id, title, date, type, completed").eq("athlete_id", athleteId).order("date").limit(500), "test_sessions"),
    lifeEventState(admin, athleteId),
    dates.length === 0 ? [] : q(
      admin.from("workout_logs").select("session_id, scheduled_date, status, microcycle_id").eq("athlete_id", athleteId).in("scheduled_date", dates),
      "workout_logs",
    ),
    dates.length === 0 ? [] : q(
      admin.from("energy_session_assignments").select("energy_session_id, scheduled_date, status, microcycle_id").eq("athlete_id", athleteId).in("scheduled_date", dates),
      "energy_session_assignments",
    ),
    dates.length === 0 ? [] : q(admin.from("day_themes").select("date").eq("athlete_id", athleteId).in("date", dates), "day_themes"),
  ]);
  return {
    macros, mesos, cycles, micros,
    competitions, tests: tests.map((t) => ({ ...t, completed: t.completed === true })), lifeEvents,
    placements: placements.map((p) => ({ session_id: p.session_id, date: p.scheduled_date, status: p.status, microcycle_id: p.microcycle_id })),
    energyPlacements: energyPlacements.map((p) => ({ energy_session_id: p.energy_session_id, date: p.scheduled_date, status: p.status, microcycle_id: p.microcycle_id })),
    themeDates: themes.map((t) => t.date),
  } as unknown as PlanState;
}

/** Événements de vie de l'athlète, pour les modifier ou les supprimer par id. */
async function lifeEventState(admin: SupabaseClient, athleteId: string): Promise<LifeEventState[]> {
  const { data, error } = await admin.from("athlete_life_events")
    .select("id, title, date_start, date_end").eq("athlete_id", athleteId).order("date_start").limit(1000);
  if (error) throw new Error(`athlete_life_events: ${error.message}`);
  return (data ?? []) as LifeEventState[];
}

/** Une semaine qui touche aux événements de vie : on charge seulement ceux-là. */
function hasLifeEventOp(raw: unknown): boolean {
  const ops = (raw as { ops?: unknown } | null)?.ops;
  return Array.isArray(ops) && ops.some((o) => typeof (o as { op?: unknown } | null)?.op === "string" && /_life_event$/.test((o as { op: string }).op));
}

/** Jours cités par les retraits d'une planification (avant validation). */
function removalDates(raw: unknown): string[] {
  const ops = (raw as { ops?: unknown } | null)?.ops;
  if (!Array.isArray(ops)) return [];
  const out = new Set<string>();
  for (const o of ops.slice(0, 50)) {
    const r = o as { op?: unknown; date?: unknown } | null;
    if (typeof r?.op === "string" && r.op.startsWith("remove_") && typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
      out.add(r.date);
    }
  }
  return [...out];
}

/**
 * Fiches et habitudes de l'athlète, telles que l'assistant peut les voir et
 * les proposer. Jamais les fiches que l'athlète a lui-même ajoutées.
 */
async function careData(admin: SupabaseClient, coachId: string, athleteId: string) {
  const q = async <T>(p: PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string) => {
    const { data, error } = await p;
    if (error) throw new Error(`${what}: ${error.message}`);
    return data ?? [];
  };
  const [docsAll, assignments, energyOwned, habits, profile] = await Promise.all([
    q(admin.from("docs")
      .select("id, title, description, category, kind, athlete_id, origin_id, variant_label, tags, uploaded_by")
      .eq("coach_id", coachId).is("archived_at", null)
      .or(`athlete_id.is.null,athlete_id.eq.${athleteId}`)
      .order("created_at", { ascending: false }).limit(1000), "docs"),
    q(admin.from("doc_assignments").select("doc_id, source, coach_note, seen_at").eq("athlete_id", athleteId), "doc_assignments"),
    q(admin.from("energy_sessions").select("id, name, fiches").eq("athlete_id", athleteId).is("archived_at", null).limit(500), "energy_sessions"),
    q(admin.from("habits").select("id, name, emoji, color, created_by, sort_order").eq("athlete_id", athleteId).eq("is_active", true), "habits"),
    q(admin.from("profiles").select("habit_tracker_enabled").eq("id", athleteId), "profiles"),
  ]);
  const docs = docsAll.filter((d) => d.uploaded_by !== athleteId);
  const claudeIds = docs.filter((d) => d.athlete_id === null && Array.isArray(d.tags) && d.tags.includes("claude")).map((d) => d.id as string);
  const elsewhere = claudeIds.length === 0 ? [] : await q(
    admin.from("doc_assignments").select("doc_id").in("doc_id", claudeIds).neq("athlete_id", athleteId),
    "doc_assignments",
  );
  const shared = new Set(elsewhere.map((a) => a.doc_id as string));
  return { docs, assignments, energyOwned, habits, tracker: profile[0]?.habit_tracker_enabled === true, shared };
}

function careState(d: Awaited<ReturnType<typeof careData>>): CareState {
  return {
    fiches: d.docs.map((x) => ({
      id: x.id as string,
      title: x.title as string,
      bank: x.athlete_id === null,
      claude: Array.isArray(x.tags) && x.tags.includes("claude"),
      shared: d.shared.has(x.id as string),
    })),
    manualFiches: d.assignments.filter((a) => a.source === "manuel").map((a) => a.doc_id as string),
    energyOwned: d.energyOwned.map((e) => ({ id: e.id as string, name: e.name as string, fiches: Array.isArray(e.fiches) ? e.fiches : [] })),
    habits: d.habits.map((h) => ({ id: h.id as string, name: h.created_by ? h.name as string : null, mine: !!h.created_by })),
    habitTracker: d.tracker,
  };
}

// ─────────────────────────────── Routes ─────────────────────────────────────

async function getAthletes(admin: SupabaseClient, caller: Caller) {
  const allowed = await allowedAthletes(admin, caller.coachId);
  await logAccess(admin, caller, "GET /athletes", null);
  return json({
    athletes: [...allowed.values()].map((a) => ({ id: a.id, prenom: firstName(a) })),
    note: "Seuls apparaissent les athlètes qui ont accepté le traitement de leurs données par l'assistant IA de leur coach.",
  });
}

async function getProgram(admin: SupabaseClient, caller: Caller, athleteId: string) {
  await logAccess(admin, caller, "GET /athletes/:id/program", athleteId);
  const { values } = await appData(admin, athleteId, ["asp:prog"]);
  const prog = Array.isArray(values["asp:prog"]) ? (values["asp:prog"] as ProgSessionShape[]) : [];
  const today = todayParis();
  const [next, energy, paceRefs] = await Promise.all([
    nextOccurrences(admin, athleteId, prog.map((s) => s.id), today),
    // Séances énergie des 4 prochaines semaines : ids à citer, modalité, km prévus.
    admin.from("energy_session_assignments")
      .select("energy_session_id, scheduled_date, status, rpe_score, actual_duration_min, distance_km, planned_fields, energy_sessions(name, session_kind, modality, total_duration_s, total_distance_m, intervals)")
      .eq("athlete_id", athleteId).gte("scheduled_date", today).lte("scheduled_date", addDays(today, PROGRAM_ENERGY_DAYS - 1))
      .order("scheduled_date").limit(200),
    readPaceRefs(admin, athleteId),
  ]);
  if (energy.error) throw new Error(energy.error.message);
  const energyLogs = (energy.data ?? []) as unknown as NonNullable<SummaryInput["energyLogs"]>;
  const zoneBounds = runPlanNeeds(energyPlannedKm(energyLogs, paceRefs).rows).bounds
    ? await readZoneBounds(admin, athleteId, today)
    : null;
  return json({
    athlete_id: athleteId,
    sessions: readProgram(prog, next),
    seances_energie: energySessionsOut(energyLogs, paceRefs, zoneBounds),
  });
}

/** Horizon des séances énergie de `GET /program`, aujourd'hui compris. */
const PROGRAM_ENERGY_DAYS = 28;

async function getSummary(admin: SupabaseClient, caller: Caller, athlete: AllowedAthlete, url: URL) {
  const period = parsePeriod(url.searchParams.get("from"), url.searchParams.get("to"), todayParis());
  if (!period.ok) return fail(400, "periode_invalide", period.error);
  const { from, to } = period;

  await logAccess(admin, caller, "GET /athletes/:id/summary", athlete.id);

  // Au-delà de la période : les séances repoussées sont comptées à part.
  const until = addDays(to, 60);
  const [{ values }, health, details, logs, prs, acts, days, themes, energy, comps, tests, life, injuries, excluded, paceRefs, start] = await Promise.all([
    appData(admin, athlete.id, ["asp:goals", "asp:prog"]),
    // Wellness (archives comprises), pesées, objectif de poids : tables santé.
    readSummaryHealth(admin, athlete.id, from, to),
    // Douleur, maladie, bilan hebdo : seulement sous le texte IA qui les nomme.
    athlete.health_details ? readHealthDetails(admin, athlete.id, from, to) : Promise.resolve(null),
    admin.from("workout_logs")
      .select("id, criterion_met, prescribed, scheduled_date, session_id, session_name, status, rpe_score, duration_s, athlete_modifications, validation_source, cancel_kind, cancel_reason, moved_to, original_scheduled_date, added_by_athlete, sets_total, sets_done, has_entries")
      .eq("athlete_id", athlete.id).gte("scheduled_date", from).lte("scheduled_date", until)
      .order("scheduled_date").limit(500),
    admin.from("exercise_pr_logs")
      .select("date, exercise_ref, kg")
      .eq("athlete_id", athlete.id).gte("date", from).lte("date", to)
      .order("date").limit(500),
    // Vues `ai_provider_*` uniquement : elles excluent déjà les sources que
    // nous nous interdisons de transmettre à une IA (Garmin, décision du
    // 27/10/2026). Lire les tables brutes contournerait cette garantie.
    admin.from("ai_provider_activities")
      .select("local_date, sport, duration_s, distance_m, avg_hr, max_hr, elevation_gain_m, source")
      .eq("athlete_id", athlete.id).gte("local_date", from).lte("local_date", to)
      .order("local_date").limit(500),
    admin.from("ai_provider_dailies")
      .select("day, sleep_total_min, sleep_score, resting_hr, hrv_ms, stress_avg, steps, training_load, source")
      .eq("athlete_id", athlete.id).gte("day", from).lte("day", to)
      .order("day").limit(500),
    admin.from("day_themes")
      .select("date, label, intensity, dominante")
      .eq("athlete_id", athlete.id).gte("date", from).lte("date", to)
      .order("date").limit(500),
    admin.from("energy_session_assignments")
      .select("id, criterion_met, prescribed, energy_session_id, scheduled_date, status, rpe_score, actual_duration_min, distance_km, planned_fields, block_logs, validation_source, cancel_kind, cancel_reason, moved_to, original_scheduled_date, energy_sessions(name, session_kind, modality, total_duration_s, total_distance_m, intervals, notes, classique_structure, success_criterion)")
      .eq("athlete_id", athlete.id).gte("scheduled_date", from).lte("scheduled_date", until)
      .order("scheduled_date").limit(500),
    // Pas `athlete_comment` ni `notes` : texte libre. Annulées exclues.
    admin.from("competitions")
      .select("id, date, name, type, priority, location")
      .eq("athlete_id", athlete.id).gte("date", from).is("cancelled_at", null)
      .order("date").limit(100),
    // Pas `results_note` ni `description`.
    admin.from("test_sessions")
      .select("id, date, title, type, completed, results_structured")
      .eq("athlete_id", athlete.id).gte("date", from).lte("date", to)
      .order("date").limit(200),
    admin.from("athlete_life_events")
      .select("id, date_start, date_end, title, kind, unavailable")
      .eq("athlete_id", athlete.id).lte("date_start", to).gte("date_end", from)
      .order("date_start").limit(100),
    // Colonnes en liste blanche : ni titre, ni diagnostic, ni notes.
    admin.from("medical_entries")
      .select(INJURY_EXPORT_COLUMNS)
      .eq("athlete_id", athlete.id).eq("kind", "blessure")
      .order("date", { ascending: false }).limit(200),
    // Noms des sources exclues de l'IA (4 lignes de règles, aucune donnée
    // d'athlète) : pour que l'assistant ne lise pas une liste vide comme
    // « aucune sortie ».
    admin.from("data_source_policies").select("source").eq("ai_allowed", false),
    // VMA, VC retenue, seuil 1 : les allures de course de l'athlète.
    readPaceRefs(admin, athlete.id),
    admin.rpc("coaching_start", { p_athlete: athlete.id }),
  ]);
  for (const r of [logs, prs, acts, days, themes, energy, comps, tests, life, injuries, excluded, start]) if (r.error) throw new Error(r.error.message);

  const energyLogs = (energy.data ?? []) as unknown as NonNullable<SummaryInput["energyLogs"]>;
  // Bornes FC du jour seulement si un bloc en durée est ciblé en zone FC
  // (comme la carte « Course à pied » du Planning).
  const zoneBounds = runPlanNeeds(energyPlannedKm(energyLogs, paceRefs).rows).bounds
    ? await readZoneBounds(admin, athlete.id, todayParis())
    : null;
  // Séances d'avant le prévu figé : leur rang, pour lire la bonne occurrence du programme.
  const occurrenceLogs = await readOccurrenceLogs(admin, athlete.id, (logs.data ?? []).filter((l) => l.scheduled_date <= to), to);

  return json(buildSummary({
    athlete,
    from,
    to,
    today: todayParis(),
    coachingStart: (start.data as string | null) ?? null,
    appData: values,
    health,
    healthDetails: details,
    cancelReasons: athlete.cancel_reasons,
    blockNotes: athlete.block_notes,
    prog: values["asp:prog"],
    workoutLogs: logs.data ?? [],
    occurrenceLogs,
    prs: prs.data ?? [],
    activities: acts.data ?? [],
    dailies: days.data ?? [],
    excludedSources: (excluded.data ?? []).map((r) => String(r.source)),
    dayThemes: themes.data ?? [],
    energyLogs,
    zoneBounds,
    competitions: comps.data ?? [],
    tests: tests.data ?? [],
    lifeEvents: life.data ?? [],
    injuries: injuries.data ?? [],
    paceRefs,
  }));
}

/**
 * Bilan d'une période : les 4 semaines qui suivent le « Début du coaching », ou
 * `from` / `to`. Même lecture et même calcul que l'app (`src/api/bilan.ts`),
 * moins ce qui vient d'une montre et ce que l'accord IA ne couvre pas.
 */
async function getBilan(admin: SupabaseClient, caller: Caller, athlete: AllowedAthlete, url: URL) {
  const from = url.searchParams.get("from"), to = url.searchParams.get("to");
  // Dates mal écrites : refusées avant toute lecture.
  if (from || to) {
    const dates = bilanPeriod(from, to, null);
    if (!dates.ok) return fail(400, "periode_invalide", dates.error);
  }
  await logAccess(admin, caller, "GET /athletes/:id/bilan", athlete.id);
  const today = todayParis();
  const coachingStart = await readCoachingStart(admin, athlete.id);
  const p = bilanPeriod(from, to, coachingStart);
  if (!p.ok) return fail(400, "periode_invalide", p.error);

  const [raw, paceRefs, hadWatch, efforts] = await Promise.all([
    readBilanInput(admin, athlete.id, { period: p.period, today, coachingStart, runContext: apiRunContext(null) }),
    readPaceRefs(admin, athlete.id),
    everHadWatch(admin, athlete.id),
    readWatchEfforts(admin, athlete.id),
  ]);
  const input = withoutWatch(raw, { hadWatch, efforts });
  const logs = input.energy.map((l) => ({ ...l, energy_sessions: energySessionOf(l, today) })) as unknown as NonNullable<SummaryInput["energyLogs"]>;
  const bounds = runPlanNeeds(energyPlannedKm(logs, paceRefs).rows).bounds ? await readZoneBounds(admin, athlete.id, today) : null;
  const bilan = computeBilan({ ...input, runContext: apiRunContext(paceRefs, bounds) });
  return json(buildBilanOut(bilan, { id: athlete.id, prenom: firstName(athlete) }, { health: athlete.health_details, reasons: athlete.cancel_reasons }));
}

/** Bornes FC des zones valides au jour (`hr_zone_bounds_at`) ; aucune : null. */
async function readZoneBounds(admin: SupabaseClient, athleteId: string, day: string): Promise<number[] | null> {
  const { data, error } = await admin.rpc("hr_zone_bounds_at", { p_athlete: athleteId, p_day: day });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : null;
  const bounds = Array.isArray(row?.bounds) ? (row.bounds as unknown[]).map(Number).filter(Number.isFinite) : [];
  return bounds.length ? bounds : null;
}

/**
 * Références de course de l'athlète au jour (même calcul que les écrans de
 * séance, `useAthletePaceRefs`), sans la VC tirée d'une montre : lectures
 * légères, aucune série.
 */
async function readPaceRefs(admin: SupabaseClient, athleteId: string): Promise<Record<string, number>> {
  const day = todayParis();
  const [watch, refs, analyses] = await Promise.all([
    // Un effort relevé par la montre ne doit pas ressortir en allure.
    readWatchEfforts(admin, athleteId),
    admin.from("performance_logs")
      .select("metric_name, value, date, notes")
      .eq("athlete_id", athleteId).eq("is_active_reference", true).limit(500),
    admin.from("hyrox_test_analyses")
      .select("date, source_result_ids, running:outputs->scores->running")
      .eq("athlete_id", athleteId).lte("date", day).limit(200),
  ]);
  if (refs.error) throw new Error("performance_logs: " + refs.error.message);
  if (analyses.error) throw new Error("hyrox_test_analyses: " + analyses.error.message);
  return paceRefsFrom(
    refsWithoutWatch((refs.data ?? []) as Array<PaceRefRow & { notes: string | null }>, watch),
    analysesWithoutWatch((analyses.data ?? []) as unknown as Array<PaceAnalysisRow & { source_result_ids: unknown }>, watch),
    day,
  );
}

async function getPeriodisation(admin: SupabaseClient, caller: Caller, athleteId: string) {
  await logAccess(admin, caller, "GET /athletes/:id/periodisation", athleteId);
  const st = await planState(admin, athleteId);
  return json(buildPeriodisation(st as unknown as Parameters<typeof buildPeriodisation>[0]));
}

/** Banque de tests du coach (les siens et ceux d'Agon), pour nommer un test. */
async function getTests(admin: SupabaseClient, caller: Caller, url: URL) {
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q && (q.length < 2 || q.length > 60)) return fail(400, "recherche_invalide", "q : entre 2 et 60 caractères");
  let query = admin
    .from("test_definitions")
    .select("name, category, kind")
    .or(`is_global.eq.true,created_by.eq.${caller.coachId}`)
    .order("name")
    .limit(q ? 20 : 100);
  if (q) query = query.ilike("name", "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%");
  const { data, error } = await query;
  if (error) throw new Error("test_definitions: " + error.message);
  return json({ tests: (data ?? []).map((t) => ({ nom: t.name, categorie: t.category, type: t.kind })) });
}

async function getExercices(admin: SupabaseClient, caller: Caller, url: URL) {
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 60) return fail(400, "recherche_invalide", "q : entre 2 et 60 caractères");
  // Les jokers de LIKE sont échappés : la recherche porte sur le texte tapé.
  const pattern = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
  // `details=1` : nom et vidéo, pour savoir quels exercices en ont déjà une.
  const details = url.searchParams.get("details") === "1";
  const { data, error } = await admin
    .from("exercises")
    .select("name, youtube_id")
    .or(`is_public.eq.true,created_by.eq.${caller.coachId}`)
    .ilike("name", pattern)
    .order("name")
    .limit(20);
  if (error) throw new Error("exercises: " + error.message);
  const rows = data ?? [];
  if (details) {
    return json({ exercices: rows.map((e) => ({ name: e.name, youtube_id: e.youtube_id || null, video: !!e.youtube_id })) });
  }
  // `video` : l'exercice a-t-il déjà sa vidéo de démo ? Sans : set_exercise_video ;
  // absent de la banque : create_exercise.
  return json({ exercices: rows.map((e) => ({ name: e.name, video: !!e.youtube_id })) });
}

/** `cibles_allure` d'une séance, absent quand elle n'en a pas. */
function withPaceTargets<T>(list: T[]): { cibles_allure?: T[] } {
  return list.length > 0 ? { cibles_allure: list } : {};
}

/** Banque de séances énergétiques du coach, pour en placer une dans une semaine. */
async function getEnergyBank(admin: SupabaseClient, caller: Caller, url: URL) {
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q && (q.length < 2 || q.length > 60)) return fail(400, "recherche_invalide", "q : entre 2 et 60 caractères");
  let query = admin
    .from("energy_sessions")
    .select("id, name, session_kind, modality, total_duration_s, total_distance_m, intervals")
    .is("archived_at", null)
    .is("athlete_id", null)
    .or(`is_public.eq.true,created_by.eq.${caller.coachId}`)
    .order("created_at", { ascending: false })
    .limit(q ? 20 : 50);
  if (q) query = query.ilike("name", "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%");
  const { data, error } = await query;
  if (error) throw new Error("energy_sessions: " + error.message);
  return json({
    seances: (data ?? []).map((e) => ({
      id: e.id,
      nom: e.name,
      type: e.session_kind,
      sport: energyModality(e.modality),
      modality: energyModality(e.modality),
      duree_min: e.total_duration_s ? Math.round(Number(e.total_duration_s) / 60) : null,
      distance_km: e.total_distance_m ? Math.round(Number(e.total_distance_m) / 10) / 100 : null,
      // Séance de banque : la cible seule (« SV2 »), l'allure dépend de l'athlète.
      ...withPaceTargets(paceTargetsOf(e.intervals, null)),
    })),
  });
}

async function getFiches(admin: SupabaseClient, caller: Caller, athleteId: string) {
  await logAccess(admin, caller, "GET /athletes/:id/fiches", athleteId);
  const d = await careData(admin, caller.coachId, athleteId);
  const { values } = await appData(admin, athleteId, ["asp:prog"]);
  const prog = Array.isArray(values["asp:prog"]) ? values["asp:prog"] as { id: string; name: string; fiches?: unknown }[] : [];
  const links = [
    ...prog.flatMap((s) => collectDocIds([s.fiches as never]).map((doc_id) => ({ doc_id, session_id: s.id, session_name: s.name, type: "muscu" as const }))),
    ...d.energyOwned.flatMap((e) => collectDocIds([e.fiches as never]).map((doc_id) => ({ doc_id, session_id: e.id as string, session_name: e.name as string, type: "energie" as const }))),
  ];
  const visible = new Set(d.docs.map((x) => x.id as string));
  return json(buildFiches({
    docs: d.docs as never,
    // Une fiche attribuée qui n'est plus visible ici (archivée, ajout de
    // l'athlète) ne sort pas : son titre n'est pas du coach.
    assignments: d.assignments.filter((a) => visible.has(a.doc_id as string)) as never,
    links: links.filter((l) => visible.has(l.doc_id)),
  }));
}

async function getHabitudes(admin: SupabaseClient, caller: Caller, athleteId: string) {
  await logAccess(admin, caller, "GET /athletes/:id/habitudes", athleteId);
  const d = await careData(admin, caller.coachId, athleteId);
  const today = todayParis();
  const since = new Date(Date.parse(today + "T00:00:00Z") - 27 * 86_400_000).toISOString().slice(0, 10);
  const { data: logs, error } = d.habits.length === 0
    ? { data: [], error: null }
    : await admin.from("habit_logs").select("habit_id, date").eq("athlete_id", athleteId)
      .in("habit_id", d.habits.map((h) => h.id)).gte("date", since);
  if (error) throw new Error("habit_logs: " + error.message);
  return json(buildHabits({ today, tracker: d.tracker, habits: d.habits as never, logs: (logs ?? []) as never }));
}

const FICHE_MIME: Record<string, { ext: string; kind: "pdf" | "image"; magic: (b: Uint8Array) => boolean }> = {
  "application/pdf": { ext: "pdf", kind: "pdf", magic: (b) => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  "image/jpeg": { ext: "jpg", kind: "image", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", kind: "image", magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/webp": {
    ext: "webp", kind: "image",
    magic: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
};

/**
 * Fiche fabriquée par l'assistant (PDF ou image) : ajoutée à la banque du
 * coach, étiquetée « claude ». Aucun athlète ne la voit tant qu'une
 * proposition ne l'attribue ou ne la rattache pas à une séance.
 */
async function postFiche(admin: SupabaseClient, caller: Caller, req: Request) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_FICHE_BODY) return fail(413, "corps_trop_long", "Fiche : 10 Mo maximum.");
  const text = await req.text();
  if (text.length > MAX_FICHE_BODY) return fail(413, "corps_trop_long", "Fiche : 10 Mo maximum.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail(400, "json_invalide", "Le corps de la requête doit être du JSON.");
  }

  let row: { title: string; description: string | null; category: string; mime: string; bytes: Uint8Array };
  try {
    if (!isObj(raw)) throw new Invalid("body : objet JSON attendu");
    onlyKeys(raw, ["title", "description", "category", "mime_type", "content_base64"], "body");
    const mime = oneOf(raw.mime_type, Object.keys(FICHE_MIME), "mime_type");
    if (typeof raw.content_base64 !== "string") throw new Invalid("content_base64 : texte base64 attendu");
    const b64 = raw.content_base64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw new Invalid("content_base64 : base64 invalide");
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    if (bytes.length === 0 || bytes.length > MAX_FICHE_BYTES) throw new Invalid("content_base64 : fichier vide ou de plus de 10 Mo");
    if (!FICHE_MIME[mime].magic(bytes)) throw new Invalid(`content_base64 : le contenu n'est pas un fichier ${mime}`);
    row = {
      title: reqText(raw.title, 120, "title"),
      description: raw.description === undefined || raw.description === null ? null : (cleanText(raw.description, 1000, "description") || null),
      category: raw.category === undefined ? "autre" : oneOf(raw.category, API_FICHE_CATEGORIES, "category"),
      mime,
      bytes,
    };
  } catch (e) {
    if (e instanceof Invalid) return fail(400, "fiche_invalide", e.message);
    return fail(400, "fiche_invalide", "content_base64 : base64 invalide");
  }

  await logAccess(admin, caller, "POST /fiches", null);
  const id = crypto.randomUUID();
  const path = `${caller.coachId}/banque/${id}.${FICHE_MIME[row.mime].ext}`;
  const { error: upErr } = await admin.storage.from("docs").upload(path, row.bytes, { contentType: row.mime, upsert: false });
  if (upErr) throw new Error("storage docs: " + upErr.message);
  const { error } = await admin.from("docs").insert({
    id,
    coach_id: caller.coachId,
    athlete_id: null,
    uploaded_by: caller.coachId,
    title: row.title,
    description: row.description,
    category: row.category,
    tags: ["claude"],
    created_via: "api",
    kind: FICHE_MIME[row.mime].kind,
    file_path: path,
    file_size: row.bytes.length,
    mime_type: row.mime,
    is_self_service: false,
  });
  if (error) {
    await admin.storage.from("docs").remove([path]);
    throw new Error("docs: " + error.message);
  }
  return json({
    id,
    titre: row.title,
    message: "Fiche ajoutée à la banque du coach, étiquetée « claude ». Aucun athlète ne la voit : attribue-la (assign_fiche) ou rattache-la à une séance (attach_fiche) dans une proposition. Pour la retirer : DELETE /fiches/" + id + ".",
  }, 201);
}

/**
 * Retire une fiche déposée par l'assistant, tant que personne ne l'a reçue.
 * « Déposée par l'assistant » = marquée created_via 'api' à la création (ou,
 * pour les plus anciennes, étiquetée « claude ») : retirer l'étiquette dans
 * l'app ne la rend plus « introuvable » (T-delete-fiches-id-renvoie-404).
 */
async function deleteFiche(admin: SupabaseClient, caller: Caller, docId: string) {
  const { data: doc, error } = await admin
    .from("docs").select("id, file_path, tags, created_via").eq("id", docId).eq("coach_id", caller.coachId).maybeSingle();
  if (error) throw new Error("docs: " + error.message);
  const first = ficheDeleteRefusal(doc as never, null);
  if (first) return fail(first.status, first.code, first.message);
  await logAccess(admin, caller, "DELETE /fiches/:id", null);
  const count = async (table: string, column: string) => {
    const { count: n, error: cErr } = await admin.from(table).select("id", { count: "exact", head: true }).eq(column, docId);
    if (cErr) throw new Error(`${table}: ${cErr.message}`);
    return n ?? 0;
  };
  const refusal = ficheDeleteRefusal(doc as never, {
    assignments: await count("doc_assignments", "doc_id"),
    variants: await count("docs", "origin_id"),
    comments: await count("doc_comments", "doc_id"),
  });
  if (refusal) return fail(refusal.status, refusal.code, refusal.message);
  if (doc!.file_path) {
    const { error: rmErr } = await admin.storage.from("docs").remove([doc!.file_path as string]);
    if (rmErr) throw new Error("storage docs: " + rmErr.message);
  }
  const { error: dErr } = await admin.from("docs").delete().eq("id", docId).eq("coach_id", caller.coachId);
  if (dErr) throw new Error("docs: " + dErr.message);
  return json({ status: "supprimee", message: "Fiche retirée de la banque." });
}

/** Réglages de rendez-vous du coach, avec les valeurs par défaut d'Agon s'il n'a rien réglé. */
async function bookingDefaults(admin: SupabaseClient, coachId: string): Promise<BookingDefaults> {
  const [settings, calendar] = await Promise.all([
    admin.from("coach_booking_settings").select("timezone, duration_min, video_mode, video_url").eq("coach_id", coachId).maybeSingle(),
    admin.from("calendar_connections").select("calendar_id").eq("coach_id", coachId).maybeSingle(),
  ]);
  if (settings.error) throw new Error("coach_booking_settings: " + settings.error.message);
  if (calendar.error) throw new Error("calendar_connections: " + calendar.error.message);
  const s = settings.data;
  return {
    timezone: s?.timezone ?? "Europe/Paris",
    minutes: s?.duration_min ?? 45,
    video: s?.video_mode ?? "lien",
    video_url: s?.video_url ?? null,
    canMeet: !!calendar.data?.calendar_id,
    now: new Date(),
  };
}

/**
 * Prochains rendez-vous du coach de la clé, avec leur état et leur lien. Rien de
 * son agenda Google, ni le mot laissé par l'athlète. Un athlète dont l'accord ne
 * nomme pas les rendez-vous est signalé, sans rien dire des siens.
 */
async function getRendezVous(admin: SupabaseClient, caller: Caller, url: URL) {
  const allowed = await allowedAthletes(admin, caller.coachId);
  const only = url.searchParams.get("athlete_id");
  if (only && !allowed.has(only)) return fail(404, "athlete_introuvable", "Athlète inconnu ou non disponible.");
  const asked = only ? [allowed.get(only)!] : [...allowed.values()];
  const named = asked.filter((a) => a.appointments);

  let rows: AppointmentRow[] = [];
  if (named.length > 0) {
    const { data, error } = await admin.from("appointments")
      .select("id, athlete_id, title, starts_at, ends_at, timezone, status, video_mode, video_url, series_id")
      .eq("coach_id", caller.coachId).in("athlete_id", named.map((a) => a.id))
      .in("status", ["propose", "confirme", "refuse"]).gt("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: true }).limit(200);
    if (error) throw new Error("appointments: " + error.message);
    rows = (data ?? []) as AppointmentRow[];
  }
  // Une ligne par athlète transmis : on doit pouvoir dire à chacun ce qui est parti.
  const sent = [...new Set(rows.map((r) => r.athlete_id))];
  for (const id of sent.length > 0 ? sent : [only]) await logAccess(admin, caller, "GET /rendez-vous", id);

  return json({
    rendez_vous: buildAppointments(rows, new Map(named.map((a) => [a.id, firstName(a)]))),
    accord_manquant: asked.filter((a) => !a.appointments).map((a) => ({ athlete_id: a.id, prenom: firstName(a) })),
  });
}

async function postDraft(admin: SupabaseClient, caller: Caller, athleteId: string, req: Request) {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return fail(413, "corps_trop_long", "100 Ko maximum");
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail(400, "json_invalide", "Le corps de la requête doit être du JSON.");
  }

  await logAccess(admin, caller, "POST /athletes/:id/drafts", athleteId);

  // `appliquer: true` : le coach a demandé à son assistant d'écrire
  // directement. Retiré avant la validation, qui n'accepte que la proposition.
  let applyNow = false;
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "appliquer" in raw) {
    const r = raw as Record<string, unknown>;
    if (typeof r.appliquer !== "boolean") return fail(400, "proposition_invalide", "appliquer : true ou false attendu");
    applyNow = r.appliquer;
    const { appliquer: _drop, ...rest } = r;
    raw = rest;
  }

  const kind = (raw as { kind?: unknown } | null)?.kind;
  const { values } = await appData(admin, athleteId, ["asp:prog", "asp:goals"]);
  const prog = Array.isArray(values["asp:prog"]) ? (values["asp:prog"] as ProgSessionShape[]) : [];

  const result = validateDraft(raw, {
    prog,
    newId: () => crypto.randomUUID(),
    library: kind === "programme" || kind === "semaine" || kind === "plan" ? await library(admin, caller.coachId) : undefined,
    today: todayParis(),
    energy: kind === "semaine" || kind === "plan" ? await energyForAthlete(admin, caller.coachId, athleteId) : undefined,
    plan: kind === "plan"
      ? { ...await planState(admin, athleteId, removalDates(raw)), ...careState(await careData(admin, caller.coachId, athleteId)) }
      : kind === "semaine" && hasLifeEventOp(raw)
      ? { ...emptyPlanState(), lifeEvents: await lifeEventState(admin, athleteId) }
      : undefined,
    videos: kind === "programme" && hasVideoOp(raw) ? await videoBank(admin, caller.coachId) : undefined,
    athleteId,
    energyEdit: kind === "plan" ? await energyEditState(admin, athleteId, energyEditIds(raw)) : undefined,
    booking: kind === "rendez_vous" && athleteId !== caller.coachId ? await bookingDefaults(admin, caller.coachId) : undefined,
  });
  if (!result.ok) return fail(400, "proposition_invalide", result.error);

  const draft = result.value;
  if (applyNow && draft.kind === "axe") {
    return fail(400, "proposition_invalide", "appliquer : un axe de travail est un texte pour le coach, il ne s'applique pas");
  }
  // Empreinte du contenu visé, pour prévenir le coach s'il a changé avant
  // qu'il applique. Pas `updated_at` : l'éditeur de programmation ne le tient
  // pas à jour (voir migration 20261030110000). Une semaine n'en a pas : elle
  // ne modifie rien d'existant, elle ajoute.
  const target = draft.kind === "programme" || draft.kind === "planning"
    ? "asp:prog"
    : draft.kind === "objectifs"
    ? "asp:goals"
    : null;
  const base = target ? await sha256Hex(JSON.stringify(values[target] ?? null)) : null;

  const { data, error } = await admin
    .from("coach_api_drafts")
    .insert({
      coach_id: caller.coachId,
      athlete_id: athleteId,
      key_id: caller.keyId,
      kind: draft.kind,
      title: draft.title,
      body: draft.body,
      ops: draft.ops,
      base_hash: base,
    })
    .select("id, athlete_id, kind, title, status, created_at, ops")
    .single();
  if (error) throw new Error("coach_api_drafts: " + error.message);

  if (applyNow) {
    const applied = await applyStored(admin, caller, data as StoredDraft);
    if (applied.status !== 200) {
      // La proposition reste en attente : le coach peut la voir et cliquer.
      return applied;
    }
    return json({ ...(await applied.json()), id: data.id, ops: draft.ops }, 201);
  }

  return json({
    ...data,
    message: "Proposition déposée. Elle n'est appliquée que si le coach la valide dans Agon."
      + (hasVideoOp(draft) ? VIDEO_NOTE : "") + newExerciseNote(newExerciseNames(draft), false),
  }, 201);
}

interface StoredDraft {
  id: string;
  athlete_id: string;
  kind: DraftKind;
  ops: DraftOp[];
}

/** L'athlète est-il encore celui de ce coach ? (et, pour l'assistant, d'accord) */
async function canWriteFor(admin: SupabaseClient, caller: Caller, athleteId: string): Promise<boolean> {
  if (caller.via === "api") return (await allowedAthletes(admin, caller.coachId)).has(athleteId);
  const { data } = await admin.from("profiles").select("coach_id").eq("id", athleteId).maybeSingle();
  if (data?.coach_id === caller.coachId) return true;
  const { data: link } = await admin
    .from("athlete_co_coaches")
    .select("athlete_id")
    .eq("athlete_id", athleteId)
    .eq("co_coach_id", caller.coachId)
    .maybeSingle();
  return !!link;
}

/**
 * Applique une proposition en attente. Réservation atomique d'abord : deux
 * clics, ou l'app et l'assistant en même temps, n'appliquent qu'une fois.
 */
async function applyStored(admin: SupabaseClient, caller: Caller, draft: StoredDraft): Promise<Response> {
  if (!(await canWriteFor(admin, caller, draft.athlete_id))) {
    return fail(404, "athlete_introuvable", "Athlète inconnu ou non disponible.");
  }
  const { data: claimed, error: cErr } = await admin
    .from("coach_api_drafts")
    .update({ status: "applied", decided_at: new Date().toISOString(), applied_via: caller.via })
    .eq("id", draft.id).eq("coach_id", caller.coachId).eq("status", "pending")
    .select("id");
  if (cErr) throw new Error("coach_api_drafts: " + cErr.message);
  if (!claimed || claimed.length === 0) return fail(409, "deja_traitee", "Cette proposition a déjà été appliquée, écartée ou annulée.");

  if (draft.kind === "axe") return json({ status: "applied", message: "Axe de travail retenu." });

  try {
    // Chaque exercice ajouté à la banque est tracé, comme les autres écritures.
    for (const n of newExerciseNames(draft)) {
      await logAccess(admin, caller, ("create_exercise " + n).slice(0, 80), draft.athlete_id);
    }
    const res = await applyDraft({
      db: admin, athleteId: draft.athlete_id, coachId: caller.coachId, kind: draft.kind, ops: draft.ops, today: todayParis(),
    });
    const { error: uErr } = await admin.from("coach_api_drafts").update({ undo: res.undo }).eq("id", draft.id);
    if (uErr) console.error("coach-api undo journal:", uErr.message);
    return json({
      status: "applied",
      ...(res.goals ? { goals: res.goals } : {}),
      message: "Appliqué dans Agon. Annulable : POST /drafts/" + draft.id + "/annuler."
        + (hasVideoOp(draft) ? VIDEO_NOTE : "") + newExerciseNote(newExerciseNames(draft), true),
    });
  } catch (e) {
    await admin.from("coach_api_drafts").update({ status: "pending", decided_at: null, applied_via: null }).eq("id", draft.id);
    if (e instanceof ApplyConflict) {
      return fail(409, "ne_s_applique_plus", `${e.message}. Rien n'a été modifié.`);
    }
    throw e;
  }
}

async function postApply(admin: SupabaseClient, caller: Caller, draftId: string) {
  const { data, error } = await admin
    .from("coach_api_drafts")
    .select("id, athlete_id, kind, ops")
    .eq("id", draftId).eq("coach_id", caller.coachId)
    .maybeSingle();
  if (error) throw new Error("coach_api_drafts: " + error.message);
  if (!data) return fail(404, "proposition_introuvable", "Proposition inconnue.");
  await logAccess(admin, caller, "POST /drafts/:id/appliquer", data.athlete_id as string);
  return applyStored(admin, caller, data as StoredDraft);
}

/**
 * Annule une proposition appliquée : rejoue son journal à l'envers. Refuse
 * (409) si le programme ou les objectifs ont changé depuis, sauf
 * `{ "forcer": true }` — le coach l'a confirmé en connaissance de cause.
 */
async function postUndo(admin: SupabaseClient, caller: Caller, draftId: string, req: Request) {
  let force = false;
  const text = await req.text();
  if (text.trim()) {
    try {
      force = (JSON.parse(text) as { forcer?: unknown })?.forcer === true;
    } catch {
      return fail(400, "json_invalide", "Le corps de la requête doit être du JSON.");
    }
  }
  const { data, error } = await admin
    .from("coach_api_drafts")
    .select("id, athlete_id, kind, status, undo")
    .eq("id", draftId).eq("coach_id", caller.coachId)
    .maybeSingle();
  if (error) throw new Error("coach_api_drafts: " + error.message);
  if (!data) return fail(404, "proposition_introuvable", "Proposition inconnue.");
  if (data.status !== "applied") return fail(409, "pas_appliquee", "Seule une proposition appliquée s'annule.");
  if (!(await canWriteFor(admin, caller, data.athlete_id as string))) {
    return fail(404, "athlete_introuvable", "Athlète inconnu ou non disponible.");
  }
  await logAccess(admin, caller, "POST /drafts/:id/annuler", data.athlete_id as string);

  const { data: claimed, error: cErr } = await admin
    .from("coach_api_drafts")
    .update({ status: "undone", undone_at: new Date().toISOString() })
    .eq("id", draftId).eq("status", "applied")
    .select("id");
  if (cErr) throw new Error("coach_api_drafts: " + cErr.message);
  if (!claimed || claimed.length === 0) return fail(409, "pas_appliquee", "Seule une proposition appliquée s'annule.");

  try {
    const report = await undoSteps(admin, data.athlete_id as string, caller.coachId, parseUndo(data.undo), force);
    const exercisesNote = report.keptExercises.length > 0
      ? ` ${report.keptExercises.map((n) => `« ${n} »`).join(", ")} ${report.keptExercises.length > 1 ? "restent" : "reste"} dans la banque d'exercices : déjà utilisé ailleurs.`
      : "";
    return json({
      status: "undone",
      conserves: report.kept,
      ...(report.keptExercises.length > 0 ? { exercices_conserves: report.keptExercises } : {}),
      message: (report.kept > 0
        ? `Annulé. ${report.kept} élément(s) déjà réalisé(s) par l'athlète sont restés en place.`
        : report.keptExercises.length > 0 ? "Annulé." : "Annulé : tout est revenu comme avant.") + exercisesNote,
    });
  } catch (e) {
    await admin.from("coach_api_drafts").update({ status: "applied", undone_at: null }).eq("id", draftId);
    if (e instanceof UndoConflict) {
      if (e.keys.includes("rendez_vous")) {
        return fail(409, "modifie_depuis", `Le rendez-vous a été accepté ou déplacé depuis. L'annuler préviendra l'athlète : renvoie avec { "forcer": true } si le coach le confirme.`);
      }
      const what = e.keys.map((k) => (k === "asp:goals" ? "les objectifs" : "le programme")).join(" et ");
      return fail(409, "modifie_depuis", `${what} ont été modifiés depuis. Annuler effacerait ces modifications : renvoie avec { "forcer": true } si le coach le confirme.`);
    }
    throw e;
  }
}

async function getDrafts(admin: SupabaseClient, caller: Caller, url: URL) {
  const status = url.searchParams.get("status");
  if (status && !["pending", "applied", "rejected", "undone"].includes(status)) {
    return fail(400, "statut_invalide", "status : pending, applied, rejected ou undone");
  }
  // Un athlète qui a retiré son accord sort aussi de ce qui a été proposé
  // pour lui : relire ces propositions serait encore traiter ses données.
  const allowed = await allowedAthletes(admin, caller.coachId);
  const athleteId = url.searchParams.get("athlete_id");
  if (athleteId && !allowed.has(athleteId)) return fail(404, "athlete_introuvable", "Athlète inconnu ou non disponible.");
  const ids = athleteId ? [athleteId] : [...allowed.keys()];
  if (ids.length === 0) return json({ drafts: [] });

  const details = url.searchParams.get("details");
  if (details && details !== "0" && details !== "1") return fail(400, "details_invalide", "details : 0 ou 1");

  await logAccess(admin, caller, "GET /drafts", athleteId);

  let q = admin
    .from("coach_api_drafts")
    .select(details === "1" ? DRAFT_COLUMNS + ", ops" : DRAFT_COLUMNS)
    .eq("coach_id", caller.coachId)
    .in("athlete_id", ids)
    .order("created_at", { ascending: false })
    .limit(50);
  if (status) q = q.eq("status", status);
  const { data, error } = await q;
  if (error) throw new Error("coach_api_drafts: " + error.message);
  return json({ drafts: data ?? [] });
}

const DRAFT_COLUMNS = "id, athlete_id, kind, title, body, status, applied_via, created_at, decided_at, undone_at";

/**
 * Une proposition entière, opérations comprises : relire ce qui a été proposé
 * (ou appliqué) avant d'en faire une autre. Le journal d'annulation reste en base.
 */
async function getDraft(admin: SupabaseClient, caller: Caller, draftId: string) {
  const { data, error } = await admin
    .from("coach_api_drafts")
    .select(DRAFT_COLUMNS + ", ops")
    .eq("id", draftId).eq("coach_id", caller.coachId)
    .maybeSingle();
  if (error) throw new Error("coach_api_drafts: " + error.message);
  // Athlète qui a retiré son accord : même réponse qu'une proposition inconnue.
  const athleteId = (data as { athlete_id?: string } | null)?.athlete_id;
  if (!data || !athleteId || !(await allowedAthletes(admin, caller.coachId)).has(athleteId)) {
    return fail(404, "proposition_introuvable", "Proposition inconnue.");
  }
  await logAccess(admin, caller, "GET /drafts/:id", athleteId);
  return json({ draft: data });
}

// ─────────────────────────────── Entrée ─────────────────────────────────────

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const url = new URL(req.url);
    const path = url.pathname.replace(/^.*?\/coach-api/, "").replace(/\/+$/, "") || "/";
    const seg = path.split("/").filter(Boolean);
    const route = `${req.method} /${seg.map((s, i) => (i === 1 && (seg[0] === "athletes" || seg[0] === "drafts" || seg[0] === "fiches") ? ":id" : s)).join("/")}`;
    const appRoute = route === "POST /drafts/:id/appliquer" || route === "POST /drafts/:id/annuler";

    // ── Authentification ──
    const auth = req.headers.get("Authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    let caller: Caller;

    if (KEY.test(token)) {
      const { data: k, error: kErr } = await admin
        .from("coach_api_keys")
        .select("id, coach_id, revoked_at")
        .eq("key_hash", await sha256Hex(token))
        .maybeSingle();
      if (kErr) throw new Error("coach_api_keys: " + kErr.message);
      if (!k || k.revoked_at) return fail(401, "cle_invalide", "Clé inconnue ou révoquée.");
      caller = { keyId: k.id as string, coachId: k.coach_id as string, via: "api" };
    } else if (appRoute && token) {
      // Depuis l'app : la session du coach connecté.
      const { data: u, error: uErr } = await admin.auth.getUser(token);
      if (uErr || !u?.user) return fail(401, "session_invalide", "Session expirée : reconnecte-toi.");
      caller = { keyId: null, coachId: u.user.id, via: "app" };
    } else {
      return fail(401, "cle_invalide", "En-tête attendu : Authorization: Bearer agon_…");
    }

    // Un compte qui n'est plus coach perd l'accès, même avec une clé valide.
    const { data: profile } = await admin.from("profiles").select("role").eq("id", caller.coachId).maybeSingle();
    // « coach_athlete » : un coach qui s'entraîne aussi. C'est un coach.
    if (profile?.role !== "coach" && profile?.role !== "coach_athlete") return fail(403, "compte_non_coach", "Ce compte n'est pas (ou plus) un compte coach.");

    // ── Débit (clé de l'assistant seulement) ──
    if (caller.keyId) {
      const { data: hits, error: hErr } = await admin.rpc("coach_api_hit", { p_key: caller.keyId });
      if (hErr) throw new Error("coach_api_hit: " + hErr.message);
      if ((hits as number) > RATE_LIMIT_PER_MINUTE) {
        return fail(429, "trop_de_requetes", `${RATE_LIMIT_PER_MINUTE} requêtes par minute maximum.`, { "Retry-After": "60" });
      }
      await admin.from("coach_api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", caller.keyId);
    }

    // ── Routage ──
    if (route === "POST /drafts/:id/appliquer" || route === "POST /drafts/:id/annuler") {
      if (!UUID.test(seg[1])) return fail(404, "proposition_introuvable", "Proposition inconnue.");
      return route.endsWith("appliquer")
        ? await postApply(admin, caller, seg[1])
        : await postUndo(admin, caller, seg[1], req);
    }
    if (caller.via === "app") return fail(403, "reserve_assistant", "Route réservée à la clé de l'assistant.");

    if (route === "GET /athletes") return await getAthletes(admin, caller);
    if (route === "GET /exercices") return await getExercices(admin, caller, url);
    if (route === "GET /rendez-vous") return await getRendezVous(admin, caller, url);
    if (route === "GET /drafts") return await getDrafts(admin, caller, url);
    if (route === "GET /drafts/:id") {
      if (!UUID.test(seg[1])) return fail(404, "proposition_introuvable", "Proposition inconnue.");
      return await getDraft(admin, caller, seg[1]);
    }
    if (route === "GET /seances-energie") return await getEnergyBank(admin, caller, url);
    if (route === "GET /tests") return await getTests(admin, caller, url);
    if (route === "POST /fiches") return await postFiche(admin, caller, req);
    if (route === "DELETE /fiches/:id") {
      if (!UUID.test(seg[1])) return fail(404, "fiche_introuvable", "Id de fiche invalide : prends l'id renvoyé par POST /fiches.");
      return await deleteFiche(admin, caller, seg[1]);
    }

    if (seg[0] === "athletes" && seg.length === 3) {
      const athleteId = seg[1];
      const allowed = UUID.test(athleteId) ? await allowedAthletes(admin, caller.coachId) : new Map();
      const athlete = allowed.get(athleteId);
      // Même réponse pour « pas ton athlète » et « n'a pas accepté » : la
      // différence révélerait la décision de l'athlète à qui ne la connaît pas.
      if (!athlete) return fail(404, "athlete_introuvable", "Athlète inconnu ou non disponible.");

      if (route === "GET /athletes/:id/summary") return await getSummary(admin, caller, athlete, url);
      if (route === "GET /athletes/:id/bilan") return await getBilan(admin, caller, athlete, url);
      if (route === "GET /athletes/:id/program") return await getProgram(admin, caller, athleteId);
      if (route === "GET /athletes/:id/periodisation") return await getPeriodisation(admin, caller, athleteId);
      if (route === "GET /athletes/:id/fiches") return await getFiches(admin, caller, athleteId);
      if (route === "GET /athletes/:id/habitudes") return await getHabitudes(admin, caller, athleteId);
      if (route === "POST /athletes/:id/drafts") return await postDraft(admin, caller, athleteId, req);
    }

    return fail(404, "route_inconnue", "Routes : GET /athletes, GET /athletes/:id/summary, GET /athletes/:id/bilan, GET /athletes/:id/program, GET /athletes/:id/periodisation, GET /athletes/:id/fiches, GET /athletes/:id/habitudes, POST /athletes/:id/drafts, GET /rendez-vous, POST /fiches, DELETE /fiches/:id, GET /drafts, GET /drafts/:id, POST /drafts/:id/appliquer, POST /drafts/:id/annuler, GET /exercices?q=, GET /seances-energie?q=, GET /tests?q=");
  } catch (e) {
    console.error("coach-api:", e instanceof Error ? e.message : e);
    return fail(500, "erreur_serveur", "Erreur interne. Réessaie plus tard.");
  }
});

/**
 * `GET /athletes/:id/bilan` : mêmes nombres que l'app, et rien de ce qu'une IA
 * n'a pas le droit de lire.
 */
import { afterEach, describe, expect, it } from "vitest";
import { getBilan } from "@/api/bilan";
import { setDbForTests } from "@/api/client";
import { readBilanInput, readCoachingStart } from "../bilanRead";
import { buildBilanOut, withoutWatch } from "../coachApiBilan";
import { AI_CANCEL_REASONS_SINCE, AI_HEALTH_DETAILS_SINCE, aiConsentScope } from "../coachApiOps";
import { apiRunContext } from "../coachApiRead";
import { bilanPeriod, computeBilan } from "../domain/bilan";
import { everHadWatch, readWatchEfforts } from "../watchOrigin";
import { fakeDb, type Row } from "./fakeDb";

const A = "a1", TODAY = "2027-01-10", START = "2026-12-02";
const blank = {
  fatigue: 3, sommeil: 3, stress: 3, energie: 3, doms: 3, bedtime: null, wake: null, sleep_hours: 7, sleep_interrupted: null,
  sleep_interrupt_note: null, doms_zones: [], doms_points: [], injury_note: "SECRET-note", weight_kg: null, archived: false,
};
const session = { name: "Footing", session_kind: "footing", modality: "course", total_duration_s: 3000, total_distance_m: 10000, intervals: null, notes: null };
const energy = (id: string, day: string, over: Row = {}): Row => ({
  id, athlete_id: A, scheduled_date: day, status: "completed", rpe_score: 5, block_logs: {}, actual_duration_min: 48, distance_km: 9.5,
  activity_type: "course", planned_fields: [], energy_sessions: session, ...over,
});
const unanswered = { status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null, activity_type: null, planned_fields: null };

const tables = (over: Record<string, Row[]> = {}): Record<string, Row[]> => ({
  energy_session_assignments: [
    energy("n1", "2026-12-03"),
    energy("n2", "2026-12-05", unanswered), // vue par la montre
    energy("n3", "2026-12-07", unanswered), // manquée
  ],
  workout_logs: [
    { id: "w1", athlete_id: A, session_id: "s1", session_name: "Force", scheduled_date: "2026-12-04", status: "completed", rpe_score: 8, duration_s: 3600, sets_total: 2, sets_done: 2, has_entries: true,
      athlete_modifications: { sessionComment: "SECRET-commentaire", sessionSets: { e1: [{ done: true, kg: 100, reps: 5 }, { done: true, kg: 100, reps: 5 }] } } },
    { id: "w2", athlete_id: A, session_id: "s1", session_name: "Force", scheduled_date: "2026-12-11", status: "skipped", cancel_kind: "athlete", cancel_reason: "motivation" },
    { id: "w3", athlete_id: A, session_id: "s1", session_name: "Force", scheduled_date: "2026-12-12", status: "skipped", cancel_kind: "athlete", cancel_reason: "maladie" },
    { id: "z", athlete_id: "a2", session_id: "s1", session_name: "SECRET-autre", scheduled_date: "2026-12-04", status: "completed", rpe_score: 8 },
  ],
  app_data: [
    { athlete_id: A, key: "asp:prog", value: [{ id: "s1", blocs: [{ exercices: [{ id: "e1", exercise_name: "Squat", mode: "classique", params: { nb_series: 2, charge_unit: "kg", charge: { mode: "global", value: 100 } } }] }] }] },
    { athlete_id: A, key: "asp:goals", value: { sleepTarget: 8 } },
    { athlete_id: A, key: "asp:nutrition_strategy", value: { strategy: "maintenance", can_track_calories: true, tdee_ref: 2500 } },
    { athlete_id: A, key: "asp:nutrition_log", value: { "2026-12-03": { total_calories_consumed: 2500, active_calories: 777 } } },
  ],
  wellness_entries: Array.from({ length: 8 }, (_, i) => ({ athlete_id: A, day: `2026-12-0${i + 2}`, ...blank, pain: i < 3 ? 6 : 0, sleep_source: i < 4 ? "watch" : "manual", sleep_hours: i < 4 ? 5.11 : 7 })),
  weekly_reviews: [{ athlete_id: A, status: "submitted", week_start: "2026-11-30", kept: [{ text: "SECRET-engagement", status: "kept" }] }],
  weekly_retours: [{ athlete_id: A, week_start: "2026-11-30", comment: "SECRET-retour" }],
  exercise_pr_logs: [{ athlete_id: A, exercise_ref: "Squat", kg: 110, date: "2026-10-01" }, { athlete_id: A, exercise_ref: "Squat", kg: 117, date: "2026-12-04" }],
  athlete_test_results: [
    { id: "r1", athlete_id: A, performed_at: "2026-12-06", notes: "Effort détecté automatiquement", test_definitions: { name: "Test montre" }, athlete_test_values: [{ value: 1234, test_variables: { key: "k", label: "Temps", unit: "s", better_when: "lower" } }] },
    { id: "r2", athlete_id: A, performed_at: "2026-12-07", notes: null, test_definitions: { name: "Test déclaré" }, athlete_test_values: [{ value: 40, test_variables: { key: "k", label: "Hauteur", unit: "cm", better_when: "higher" } }] },
  ],
  competitions: [{ id: "c1", athlete_id: A, date: "2026-12-13", name: "Hyrox", type: "competition", athlete_comment: "SECRET-course" }],
  profiles: [{ id: A, habit_tracker_enabled: true, home_hidden_sections: ["+weekly_review"], base_metabolism: 1500 }],
  habits: [{ id: "h1", athlete_id: A, is_active: true, name: "SECRET-habitude", created_by: null }, { id: "h2", athlete_id: A, is_active: true, name: "Marcher", created_by: "coach" }],
  habit_logs: [{ athlete_id: A, habit_id: "h2", date: "2026-12-03" }],
  provider_connections: [{ athlete_id: A, provider: "garmin" }],
  activity_plan_links: [
    { id: "l1", athlete_id: A, activity_id: "act1", planned_kind: "energy", planned_id: "n2", status: "auto", local_date: "2026-12-05" },
    { id: "l2", athlete_id: A, activity_id: "act2", planned_kind: "energy", planned_id: "n1", status: "confirmed", local_date: "2026-12-03" },
  ],
  provider_activities: [
    { id: "act1", athlete_id: A, sport: "running", distance_m: 11110, duration_s: 3333, local_date: "2026-12-05" },
    { id: "act2", athlete_id: A, sport: "running", distance_m: 9990, duration_s: 2999, local_date: "2026-12-03" },
  ],
  ...over,
});
const rpcs = { coaching_start: () => START };

/** Par défaut : l'accord du 15/11 (détails santé, sans les raisons d'annulation). */
async function api(data: Record<string, Row[]>, docVersion = AI_HEALTH_DETAILS_SINCE) {
  const scope = aiConsentScope(docVersion);
  const { db } = fakeDb(data, undefined, rpcs);
  const coachingStart = await readCoachingStart(db, A);
  const p = bilanPeriod(null, null, coachingStart);
  if (p.ok === false) throw new Error(p.error);
  const raw = await readBilanInput(db, A, { period: p.period, today: TODAY, coachingStart, runContext: apiRunContext({ VMA: 18 }) });
  const clean = withoutWatch(raw, { hadWatch: await everHadWatch(db, A), efforts: await readWatchEfforts(db, A) });
  return buildBilanOut(computeBilan(clean), { id: A, prenom: "Léa" }, { health: scope.health_details, reasons: scope.cancel_reasons });
}

afterEach(() => setDbForTests(null));

describe("bilan de l'API", () => {
  it("mêmes séances faites et dues que l'app, en tout, par semaine et par type", async () => {
    setDbForTests(fakeDb(tables(), undefined, rpcs).db);
    const { bilan: app } = (await getBilan(A, {}, TODAY))!;
    const out = await api(tables());
    // Faites : n1, w1. Dues : elles, n2, n3 et w2 (w3 est excusée).
    expect(app.sessions.attendance).toMatchObject({ done: 2, due: 5, toConfirm: 1, missed: 1, cancelled: 1 });
    expect(out.seances).toMatchObject({ faites: 2, dues: 5, pourcentage: 40, sans_reponse: 2, annulees: 1, competitions: { remplies: 1, prevues: 1 } });
    expect(out.par_semaine.map((w) => [w.seances.faites, w.seances.dues])).toEqual(app.weeks.map((w) => [w.sessions.attendance.done, w.sessions.attendance.due]));
    expect(out.par_type.map((t) => [t.type, t.seances.faites, t.seances.dues])).toEqual(app.byType.map((t) => [t.type, t.attendance.done, t.attendance.due]));
    // L'app montre la montre, l'API la saisie.
    expect(app.volume.runKm).toMatchObject({ real: 10, fromWatch: 1 });
    expect(out.prevu_realise.course_km).toMatchObject({ reel: 9.5, prevu: 30 });
    expect(app.nutrition?.logged.n).toBe(1);
  });

  it("la réponse est la même avec ou sans montre : rien ne s'en déduit", async () => {
    const seen = await api(tables());
    const none = await api(tables({ activity_plan_links: [], provider_activities: [] }));
    expect(seen).toEqual(none);
    const json = JSON.stringify(seen);
    for (const v of ["montre", "watch", "garmin", "confirmer", "5.11", "1234", "11.1", "3333"]) expect(json).not.toContain(v);
    expect(seen.progres.tests.map((t) => t.test)).toEqual(["Test déclaré"]);
    // 4 nuits déclarées à 7 h ; les 4 nuits de montre (5,11 h) sont tues.
    expect(seen.bien_etre.moyennes.sommeil_h).toBe(7);
  });

  it("montre déjà reliée, origine de la nuit inconnue : elle ne sort pas", async () => {
    const rows = tables().wellness_entries.map((r) => ({ ...r, sleep_source: null }));
    expect((await api(tables({ wellness_entries: rows }))).bien_etre.moyennes.sommeil_h).toBeNull();
    expect((await api(tables({ wellness_entries: rows, provider_connections: [] }))).bien_etre.moyennes.sommeil_h).not.toBeNull();
  });

  it("accord d'avant le 23/12 : ni texte libre, ni raison d'annulation, ni nutrition", async () => {
    const json = JSON.stringify(await api(tables()));
    for (const v of ["SECRET", "motivation", "maladie", "excus", "nutrition", "777", "\"raison"]) expect(json).not.toContain(v);
    expect(json).toContain("habitude de l'athlète n°1");
    expect(json).toContain("Marcher");
  });

  it("accord du 23/12 : les raisons s'ajoutent, au total et par semaine, et rien d'autre ne change", async () => {
    const old = await api(tables()), out = await api(tables(), AI_CANCEL_REASONS_SINCE);
    // w3 (maladie) est excusée : comptée ici, pas dans `annulees`.
    expect(out.seances).toMatchObject({
      annulees: 1, raisons_annulation: [{ raison: "maladie", nombre: 1 }, { raison: "motivation", nombre: 1 }],
    });
    expect(out.par_semaine.map((w) => w.seances.raisons_annulation?.length)).toEqual([0, 2, 0, 0]);
    // Sans ces champs, la réponse est celle de l'ancien accord.
    const strip = JSON.parse(JSON.stringify(out, (k, v) => (k === "raisons_annulation" ? undefined : v)));
    expect(strip).toEqual(JSON.parse(JSON.stringify(old)));
    const json = JSON.stringify(out);
    for (const v of ["SECRET", "nutrition", "777", "watch", "garmin", "5.11", "1234"]) expect(json).not.toContain(v);
  });

  it("raison absente ou inconnue : null, jamais la valeur brute", async () => {
    const [w1, w2, w3] = tables().workout_logs;
    const out = await api(tables({ workout_logs: [w1, { ...w2, cancel_reason: null }, { ...w3, cancel_reason: "SECRET-phrase" }] }), AI_CANCEL_REASONS_SINCE);
    expect(out.seances.raisons_annulation).toEqual([{ raison: null, nombre: 2 }]);
  });

  it("sans l'accord santé du 15/11 : ni douleur, ni maladie, ni envie, ni weekly review", async () => {
    const out = await api(tables(), "2026-10-30");
    expect(out).not.toHaveProperty("sante");
    expect(out.par_semaine.every((w) => !("sante" in w))).toBe(true);
    const json = JSON.stringify(out);
    for (const v of ["ouleur", "malade", "envie", "weekly", "ngagement"]) expect(json).not.toContain(v);
    expect((await api(tables())).sante).toMatchObject({ douleur: { max: 6, jours_a_4_ou_plus: 3 }, weekly_reviews: { envoyees: 1, attendues: 4, retours_du_coach: 1 } });
  });

  it("une lecture en erreur lève, elle ne rend pas un bilan vide", async () => {
    for (const table of ["workout_logs", "energy_session_assignments", "wellness_entries", "weekly_reviews", "exercise_pr_logs"]) {
      const { db } = fakeDb(tables(), { table, op: "select" }, rpcs);
      const p = bilanPeriod(START, null, START);
      if (p.ok === false) throw new Error(p.error);
      await expect(readBilanInput(db, A, { period: p.period, today: TODAY, coachingStart: START, runContext: apiRunContext(null) })).rejects.toThrow(table);
    }
  });
});

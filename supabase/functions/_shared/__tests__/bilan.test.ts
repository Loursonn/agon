/**
 * Bilan d'une période (P45, étape 3). Les nombres attendus sont comptés à la
 * main à partir des lignes ci-dessous, pas repris du calcul.
 */
import { describe, expect, it } from "vitest";
import {
  bilanPeriod, computeBilan, takeaways,
  type BilanEnergyRow, type BilanInput, type BilanPeriod, type BilanWorkoutRow,
} from "../domain/bilan";
import { attendanceOf, energyFacts, excuseFinder, judge, workoutFacts } from "../domain/sessionState";
import { runPlanContextFromRefs } from "../domain/plannedRunKm";
import { wellnessEntries, wellnessRowsToHistory, type WellnessRow } from "../domain/wellness";

/** Début du coaching un mercredi : S1 = mer. 2 → mar. 8, S4 = mer. 23 → mar. 29. */
const START = "2026-12-02";
const TODAY = "2027-01-10";
const period = (from: string | null = null, to: string | null = null, start: string | null = START): BilanPeriod => {
  const p = bilanPeriod(from, to, start);
  if (p.ok === false) throw new Error(p.error);
  return p.period;
};

const kg = (charge: number, rir: number | null = 2, n = 5) => ({
  nb_series: n, reps: { mode: "global", value: 5 }, reps_mode: { mode: "global", value: "EC" }, charge_unit: "kg",
  charge: { mode: "global", value: charge }, rir: { mode: "global", value: rir }, tempo: { mode: "global", value: "" },
});
const squat = (params: unknown = kg(100)) => ({ id: "e1", exercise_id: "x1", exercise_name: "Squat", mode: "classique", params });
const prescribed = (exercices: unknown[] = [squat()], success_criterion?: string) =>
  ({ v: 1, occurrence: 1, rank: 1, blocs: [{ id: "b", name: "Force", exercices }], success_criterion });
const sets = (n: number, done: number, over: Record<string, unknown> = {}) =>
  Array.from({ length: n }, (_, i) => (i < done ? { done: true, kg: 100, reps: 5, rir: 2, ...over } : { done: false }));

let seq = 0;
/** Muscu de 5 séries prévues, faite en entier sauf indication. */
function workout(day: string, over: Partial<BilanWorkoutRow> & { did?: number } = {}): BilanWorkoutRow {
  const { did = 5, ...rest } = over;
  return {
    id: `w${++seq}`, session_id: "s1", session_name: "Force", scheduled_date: day, status: "completed", rpe_score: 8, duration_s: 3600,
    sets_total: 5, sets_done: did, has_entries: did > 0, prescribed: prescribed(), criterion_met: null,
    athlete_modifications: { sessionSets: { e1: sets(5, did) } }, ...rest,
  };
}
const empty = { status: "planned", rpe_score: null, duration_s: null, sets_total: 0, sets_done: 0, has_entries: false, athlete_modifications: null } as const;

const footing = (over: Record<string, unknown> = {}) => ({
  name: "Footing", session_kind: "footing", modality: "course", total_duration_s: 3000, total_distance_m: 10000, intervals: null, notes: null, ...over,
});
function energy(day: string, over: Partial<BilanEnergyRow> = {}): BilanEnergyRow {
  return {
    id: `n${++seq}`, scheduled_date: day, status: "completed", rpe_score: 5, block_logs: {}, actual_duration_min: 48, distance_km: 9.5,
    activity_type: "course", planned_fields: [], criterion_met: null, prescribed: null, energy_sessions: footing(), ...over,
  };
}

function input(over: Partial<BilanInput> = {}): BilanInput {
  return {
    period: period(), today: TODAY, coachingStart: START, workouts: [], energy: [], program: [], occurrenceLogs: [], tests: [], competitions: [],
    excuses: {}, wellness: [], sleepTargetH: null, reviewsEnabled: true, reviews: [], coachReplies: [],
    habits: { enabled: false, list: [], logs: [] }, nutrition: null, records: [], testResults: [],
    runContext: runPlanContextFromRefs({ VMA: 18 }), ...over,
  };
}

const wrow = (day: string, over: Partial<WellnessRow> = {}): WellnessRow => ({
  athlete_id: "a", day, fatigue: 3, sommeil: 3, stress: 3, energie: 3, doms: 3, bedtime: null, wake: null, sleep_hours: null,
  sleep_interrupted: null, sleep_interrupt_note: null, doms_zones: [], doms_points: [], injury_note: null, weight_kg: null, archived: false, ...over,
});
const wellness = (rows: WellnessRow[]) => wellnessEntries(wellnessRowsToHistory(rows));
const days = (from: number, n: number, over: Partial<WellnessRow> = {}) =>
  Array.from({ length: n }, (_, i) => wrow(`2026-12-${String(from + i).padStart(2, "0")}`, over));

describe("période", () => {
  it("28 jours depuis le début du coaching, en semaines de 7 jours", () => {
    const p = period();
    expect([p.from, p.to]).toEqual(["2026-12-02", "2026-12-29"]);
    expect(p.weeks).toEqual([
      { n: 1, from: "2026-12-02", to: "2026-12-08", full: true },
      { n: 2, from: "2026-12-09", to: "2026-12-15", full: true },
      { n: 3, from: "2026-12-16", to: "2026-12-22", full: true },
      { n: 4, from: "2026-12-23", to: "2026-12-29", full: true },
    ]);
  });

  it("dates modifiables, dernière semaine courte signalée, bornes refusées", () => {
    expect(period("2026-12-01", "2026-12-10").weeks[1]).toEqual({ n: 2, from: "2026-12-08", to: "2026-12-10", full: false });
    expect(period(null, "2026-12-28").from).toBe("2026-12-01");
    expect(period("2026-12-01", null).to).toBe("2026-12-28");
    for (const [f, t, s] of [["2026-13-01", null, START], ["2026-12-10", "2026-12-01", START], ["2026-01-01", "2026-12-01", START], [null, null, null]]) {
      expect(bilanPeriod(f, t, s).ok).toBe(false);
    }
  });
});

describe("séances : les cas du chantier", () => {
  it("déplacée puis faite, déplacée puis manquée : comptées une fois, à la nouvelle date", () => {
    const b = computeBilan(input({
      workouts: [
        workout("2026-12-03", { ...empty, status: "skipped", cancel_kind: "coach", moved_to: "2026-12-04" }),
        workout("2026-12-04", { original_scheduled_date: "2026-12-03" }),
        workout("2026-12-10", { ...empty, original_scheduled_date: "2026-12-07" }),
      ],
    }));
    expect(b.sessions.attendance).toMatchObject({ done: 1, due: 2, pct: 50, missed: 1 });
    expect(b.sessions.moved).toEqual({ n: 2, done: 1 });
    // La manquée est due en S2, sa nouvelle semaine.
    expect(b.weeks.map((w) => [w.sessions.attendance.done, w.sessions.attendance.due])).toEqual([[1, 1], [0, 1], [0, 0], [0, 0]]);
  });

  it("notée sans être validée : faite", () => {
    const b = computeBilan(input({ workouts: [workout("2026-12-03", { status: "planned", validation_source: null })] }));
    expect(b.sessions.attendance).toMatchObject({ done: 1, due: 1 });
  });

  it("faite en partie : comptée faite, montrée à part", () => {
    const b = computeBilan(input({ workouts: [workout("2026-12-03", { did: 3 }), workout("2026-12-05")] }));
    expect(b.sessions.attendance).toMatchObject({ done: 2, due: 2, partial: 1 });
    expect(b.volume.sets).toMatchObject({ planned: 10, done: 8, compared: { planned: 10, done: 8, pct: 80, n: 2 } });
  });

  it("retirée par le coach : non due ; annulée pour maladie : non due, sa raison gardée", () => {
    const b = computeBilan(input({
      workouts: [
        workout("2026-12-03", { ...empty, status: "skipped", cancel_kind: "coach" }),
        workout("2026-12-04", { ...empty, status: "skipped", cancel_kind: "athlete", cancel_reason: "maladie" }),
        workout("2026-12-05", { ...empty, status: "skipped", cancel_kind: "athlete", cancel_reason: "temps" }),
      ],
    }));
    expect(b.sessions.attendance).toMatchObject({ done: 0, due: 1, cancelled: 1, missed: 0 });
    expect(b.sessions.excused).toBe(1);
    expect(b.sessions.reasons).toEqual([{ reason: "temps", n: 1 }, { reason: "maladie", n: 1 }]);
  });

  it("arrivée en milieu de semaine : rien n'est attendu avant le début", () => {
    const b = computeBilan(input({
      period: period("2026-11-30", "2026-12-06"),
      workouts: [workout("2026-11-30", { ...empty }), workout("2026-12-01"), workout("2026-12-03")],
      wellness: wellness(days(3, 2)),
    }));
    expect(b.sessions.attendance).toMatchObject({ done: 1, due: 1 });
    // Du mercredi 2 au dimanche 6 : 5 jours attendus, 2 remplis.
    expect(b.wellness.days).toEqual({ n: 2, of: 5, pct: 40 });
  });

  it("faite seulement sur la montre : à confirmer dans l'app, mêmes faites et dues que sans la montre", () => {
    const row = energy("2026-12-03", { status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null, activity_type: null, planned_fields: null });
    const seen = computeBilan(input({ energy: [row], watch: new Map([[row.id, { durationS: 3000, distanceM: 10000, running: true }]]) }));
    const blind = computeBilan(input({ energy: [row] }));
    expect(seen.sessions.attendance).toMatchObject({ done: 0, due: 1, toConfirm: 1, missed: 0 });
    expect(blind.sessions.attendance).toMatchObject({ done: 0, due: 1, toConfirm: 0, missed: 1 });
    // Pas confirmée : ses km n'entrent pas dans le réel.
    expect(seen.volume.runKm.real).toBeNull();
  });

  it("en plus, repoussée après la période, tests et compétitions : chacun sa ligne", () => {
    const b = computeBilan(input({
      workouts: [
        workout("2026-12-03", { added_by_athlete: true }),
        workout("2027-01-04", { original_scheduled_date: "2026-12-28" }),
      ],
      tests: [{ id: "t1", date: "2026-12-10", title: "1RM", completed: true }, { id: "t2", date: "2026-12-11", title: "VMA", completed: false }],
      competitions: [{ id: "c1", date: "2026-12-12", name: "Hyrox", filled: true }],
    }));
    expect(b.sessions.attendance).toMatchObject({ done: 0, due: 0, pct: null, extra: 1, postponed: 1, tests: { done: 1, due: 2 }, competitions: { done: 1, due: 1 } });
  });

  it("mêmes nombres que la règle commune", () => {
    const workouts = [workout("2026-12-03"), workout("2026-12-08", { ...empty }), workout("2026-12-10", { did: 2 })];
    const energies = [energy("2026-12-04"), energy("2026-12-05", { status: "skipped", cancel_kind: "athlete", cancel_reason: "fatigue", rpe_score: null })];
    const excuses = { wellness: [{ day: "2026-12-05", pain: 5 }] };
    const ctx = { today: TODAY, coachingStart: START, excused: excuseFinder(excuses) };
    const rule = attendanceOf(judge([...workouts.map((w) => workoutFacts(w)), ...energies.map((e) => energyFacts(e))], ctx), "2026-12-02", "2026-12-29");
    expect(computeBilan(input({ workouts, energy: energies, excuses })).sessions.attendance).toEqual(rule);
  });

  it("critères : oui sur les réponses données, les séances sans réponse signalées", () => {
    const crit = { prescribed: prescribed([squat()], "5 séries propres") };
    const b = computeBilan(input({ workouts: [
      workout("2026-12-03", { ...crit, criterion_met: true }), workout("2026-12-04", { ...crit, criterion_met: false }),
      workout("2026-12-05", crit), workout("2026-12-06"),
    ] }));
    expect(b.sessions.criteria).toEqual({ n: 1, of: 2, pct: 50, sessions: 3 });
    expect(b.missing).toContainEqual({ key: "critere", missing: 1, of: 3 });
  });
});

describe("prévu et réalisé", () => {
  it("endurance : le « prévu, non confirmé » n'est pas une mesure réelle", () => {
    const b = computeBilan(input({ energy: [
      energy("2026-12-03"),                                                               // 48 min, 9,5 km confirmés
      energy("2026-12-05", { actual_duration_min: 50, distance_km: 10, planned_fields: ["duree", "distance"] }),
      energy("2026-12-07", { actual_duration_min: 45, distance_km: 9, planned_fields: null }), // avant la règle
      energy("2026-12-09", { status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null, planned_fields: null }),
    ] }));
    const d = b.volume.enduranceMin;
    expect(d).toMatchObject({ planned: 200, real: 93, measured: { n: 2, of: 3 }, unknownOrigin: 1, unconfirmed: { total: 50, n: 1 } });
    expect(d.compared).toEqual({ planned: 100, real: 93, n: 2 });
    expect(b.volume.runKm).toMatchObject({ planned: 40, real: 18.5, unconfirmed: { total: 10, n: 1 }, compared: { planned: 20, real: 18.5, n: 2 } });
    expect(b.missing).toEqual(expect.arrayContaining([
      { key: "sans_reponse", missing: 1, of: 4 }, { key: "non_confirme", missing: 1, of: 3 }, { key: "origine_inconnue", missing: 1, of: 3 },
      { key: "duree", missing: 1, of: 3 }, { key: "distance", missing: 1, of: 3 },
    ]));
  });

  it("montre rattachée (app) : elle l'emporte sur la saisie, et se dit", () => {
    const row = energy("2026-12-03", { actual_duration_min: 50, distance_km: 10, planned_fields: ["duree", "distance"] });
    const b = computeBilan(input({ energy: [row], watch: new Map([[row.id, { durationS: 2820, distanceM: 9400, running: true }]]) }));
    expect(b.volume.enduranceMin).toMatchObject({ real: 47, fromWatch: 1, unconfirmed: { total: null, n: 0 } });
    expect(b.volume.runKm).toMatchObject({ real: 9.4, fromWatch: 1 });
  });

  it("le prévu figé l'emporte sur la séance modifiée depuis", () => {
    const b = computeBilan(input({ energy: [
      energy("2026-12-03", { prescribed: { v: 1, session: footing() }, energy_sessions: footing({ total_duration_s: 6000, total_distance_m: 20000 }) }),
    ] }));
    expect(b.volume.enduranceMin.planned).toBe(50);
    expect(b.volume.runKm.planned).toBe(10);
  });

  it("muscu : charge et RIR visés contre réels, série par série", () => {
    const b = computeBilan(input({ workouts: [
      workout("2026-12-03", { athlete_modifications: { sessionSets: { e1: sets(5, 5, { kg: 110, rir: 1 }) } } }),
    ] }));
    expect(b.volume.load).toEqual({ targetKg: 100, realKg: 110, deltaPct: 10, sets: 5 });
    expect(b.volume.rir).toEqual({ target: 2, real: 1, delta: -1, sets: 5 });
    expect(b.volume.tonnageKg).toBe(2750);
    // RPE 8 × 60 min.
    expect(b.volume.internalLoad).toEqual({ points: 480, measured: { n: 1, of: 1, pct: 100 } });
  });

  it("charge en % : convertie avec le 1RM d'avant la séance, sinon hors comparaison", () => {
    const pct = { ...kg(80), charge_unit: "%RM" };
    const w = [workout("2026-12-10", { prescribed: prescribed([squat(pct)]) })];
    const known = computeBilan(input({ workouts: w, records: [{ exercise_ref: "Squat", kg: 125, date: "2026-12-01" }, { exercise_ref: "Squat", kg: 200, date: "2026-12-20" }] }));
    expect(known.volume.load).toMatchObject({ targetKg: 100, realKg: 100, deltaPct: 0 });
    const unknown = computeBilan(input({ workouts: w }));
    expect(unknown.volume).toMatchObject({ load: null, loadNoTarget: 5 });
  });

  it("séance sans prévu figé : programme actuel à la bonne occurrence, et signalée", () => {
    const params = { "1": kg(90, 2, 3), "2": kg(95, 2, 4) };
    const a = workout("2026-12-03", { prescribed: null }), c = workout("2026-12-10", { prescribed: null });
    const b = computeBilan(input({
      workouts: [a, c], program: [{ id: "s1", blocs: [{ exercices: [squat(params)] }] }],
      occurrenceLogs: [a, c].map((r) => ({ id: r.id, session_id: "s1", scheduled_date: r.scheduled_date })),
    }));
    expect(b.weeks.slice(0, 2).map((w) => w.volume.sets.planned)).toEqual([3, 4]);
    expect(b.missing).toContainEqual({ key: "prevu", missing: 2, of: 2 });
  });

  it("prévu figé vide (séance hors programme ce jour-là) : programme actuel, au rang gardé", () => {
    const params = { "1": kg(90, 2, 3), "4": kg(95, 2, 4) };
    const b = computeBilan(input({
      workouts: [workout("2026-12-03", { prescribed: { v: 1, occurrence: 4, rank: 4, blocs: null } })],
      program: [{ id: "s1", blocs: [{ exercices: [squat(params)] }] }],
    }));
    expect(b.volume.sets.planned).toBe(4);
  });

  it("séries ajoutées à part, note libre ignorée, séance sans série cochée signalée", () => {
    const b = computeBilan(input({ workouts: [
      workout("2026-12-03", {
        prescribed: prescribed([squat(), { id: "l1", exercise_name: "Mobilité", mode: "libre", params: {} }]),
        athlete_modifications: {
          sessionSets: { e1: sets(5, 5), l1: [{ done: true }], "ajout-1": sets(2, 2) },
          addedExercises: [{ id: "ajout-1", name: "Curl" }],
        },
      }),
      workout("2026-12-04", { did: 0 }),
    ] }));
    expect(b.volume.sets).toMatchObject({ planned: 10, done: 5, added: 2, compared: { planned: 5, done: 5, n: 1 } });
    expect(b.missing).toContainEqual({ key: "series", missing: 1, of: 2 });
    // Nom libre écrit par l'athlète : jamais dans les exercices suivis.
    expect(JSON.stringify(b.progress)).not.toContain("Curl");
  });

  it("RPE visé : écrit pour la séance, ou pour son seul bloc ; jamais celui d'un intervalle", () => {
    const step = (role: string, rpe: string) => ({ type: "interval", id: role, role, duration: { kind: "time", value: 600 }, target: { kind: "text", value: rpe } });
    const b = computeBilan(input({ energy: [
      energy("2026-12-03", { rpe_score: 4, energy_sessions: footing({ notes: "Facile, RPE 2-3" }) }),
      energy("2026-12-04", { rpe_score: 5, energy_sessions: footing({ intervals: [step("warmup", "RPE 2"), step("work", "RPE 5")] }) }),
      energy("2026-12-05", { rpe_score: 8, energy_sessions: footing({ intervals: [{ type: "group", id: "g", role: "work", repeat: 6, children: [step("work", "RPE 9")] }] }) }),
    ] }));
    expect(b.volume.rpe.compared).toEqual({ target: 3.8, real: 4.5, n: 2 });
    expect(b.volume.rpe.avg).toBe(5.7);
  });

  it("par type : musculation et course séparées", () => {
    const b = computeBilan(input({ workouts: [workout("2026-12-03")], energy: [energy("2026-12-04"), energy("2026-12-05", { energy_sessions: footing({ modality: "velo" }), activity_type: "velo", distance_km: null })] }));
    expect(b.byType.map((t) => [t.type, t.attendance.done, t.attendance.due])).toEqual([["muscu", 1, 1], ["course", 1, 1], ["velo", 1, 1]]);
  });
});

describe("sans donnée : « — », jamais 0", () => {
  it("tout est null, rien n'est inventé", () => {
    const b = computeBilan(input());
    expect(b.sessions.attendance.pct).toBeNull();
    expect(b.volume).toMatchObject({
      enduranceMin: { planned: null, real: null, compared: null }, strengthMin: { real: null }, runKm: { planned: null, real: null },
      sets: { planned: null, done: null, compared: null }, load: null, tonnageKg: null, rir: null, rpe: { avg: null }, internalLoad: { points: null },
    });
    expect(Object.values(b.wellness.avg).every((v) => v === null)).toBe(true);
    expect(b.wellness.pain.max).toBeNull();
    expect(b.habits).toBeNull();
    expect(b.nutrition).toBeNull();
    expect(b.progress).toMatchObject({ records: [], exercises: [], tests: [], runKm: { total: null } });
  });
});

describe("wellness", () => {
  it("jours remplis sur attendus ; aujourd'hui attendu seulement une fois rempli", () => {
    const at = (today: string, rows: WellnessRow[]) => computeBilan(input({ today, wellness: wellness(rows) })).wellness.days;
    expect(at("2026-12-05", days(2, 2))).toEqual({ n: 2, of: 3, pct: 67 });
    expect(at("2026-12-05", days(2, 4))).toEqual({ n: 4, of: 4, pct: 100 });
  });

  it("évolution de S1 à S4, et rien sous 3 réponses", () => {
    const b = computeBilan(input({ wellness: wellness([...days(2, 3, { energie: 2 }), ...days(23, 3, { energie: 4, pain: 5, sleep_hours: 7 }), wrow("2026-12-10")]) }));
    expect(b.wellness.change.energie).toEqual({ first: 2, last: 4, delta: 2 });
    expect(b.weeks[1].wellness.avg.energie).toBeNull();
    expect(b.wellness.change.sleepH).toBeNull();
    expect(b.wellness.pain).toEqual({ max: 5, days: 3, answered: 3 });
  });
});

describe("weekly reviews, habitudes, nutrition", () => {
  it("4 dimanches en 4 semaines ; « en partie » compte comme tenu", () => {
    const b = computeBilan(input({
      reviews: [{ weekStart: "2026-11-30", kept: [] }, { weekStart: "2026-12-07", kept: ["kept", "partly", "missed", null] }],
      coachReplies: ["2026-12-07"],
    }));
    expect(b.reviews).toEqual({
      sent: { n: 2, of: 4, pct: 50 }, replies: { n: 1, of: 2, pct: 50 }, commitments: { n: 2, of: 3, pct: 67, partly: 1 },
    });
    expect(b.weeks.map((w) => w.reviews!.sent.n)).toEqual([1, 1, 0, 0]);
  });

  it("encore ouverte : pas attendue ; pas activée : absente", () => {
    // Lundi 7 : la review du dimanche 6 est encore ouverte.
    expect(computeBilan(input({ today: "2026-12-07" })).reviews!.sent.of).toBe(0);
    expect(computeBilan(input({ today: "2026-12-08" })).reviews!.sent.of).toBe(1);
    expect(computeBilan(input({ reviewsEnabled: false })).reviews).toBeNull();
  });

  it("habitudes : depuis leur création ; nutrition : jours saisis et dans l'objectif", () => {
    const b = computeBilan(input({
      today: "2026-12-12",
      habits: {
        enabled: true,
        list: [{ id: "h1", name: "Marcher", byCoach: true, since: "2026-11-01" }, { id: "h2", name: "Secret", byCoach: false, since: "2026-12-10" }],
        logs: [{ habit_id: "h1", date: "2026-12-03" }, { habit_id: "h1", date: "2026-12-04" }, { habit_id: "h2", date: "2026-12-10" }],
      },
      nutrition: {
        strategy: { strategy: "maintenance", can_track_calories: true, tdee_ref: 2500, surplus_deficit_min: 0, surplus_deficit_max: 0 },
        log: { "2026-12-03": { total_calories_consumed: 2500 }, "2026-12-04": { total_calories_consumed: 3500 } }, bmr: null,
      },
    }));
    expect(b.habits!.list.map((h) => h.days)).toEqual([{ n: 2, of: 10, pct: 20 }, { n: 1, of: 2, pct: 50 }]);
    expect(b.nutrition).toEqual({ logged: { n: 2, of: 10, pct: 20 }, onTarget: { n: 1, of: 2, pct: 50 } });
  });
});

describe("progrès", () => {
  it("records battus, tests comparés au précédent, 1RM estimé par semaine, km de course", () => {
    const lift = (day: string, load: number) => workout(day, { athlete_modifications: { sessionSets: { e1: sets(5, 5, { kg: load }) } } });
    const result = (id: string, day: string, value: number) =>
      ({ id, day, test: "5 km", values: [{ key: "time_s", label: "Temps", unit: "s", value, lowerIsBetter: true }] });
    const b = computeBilan(input({
      workouts: [lift("2026-12-03", 90), lift("2026-12-24", 99)],
      energy: [energy("2026-12-04"), energy("2026-12-25", { distance_km: 12 })],
      records: [
        { exercise_ref: "Squat", kg: 110, date: "2026-10-01" }, { exercise_ref: "Squat", kg: 115.5, date: "2026-12-24" },
        { exercise_ref: "Tirage", kg: 60, date: "2026-12-05" }, { exercise_ref: "Rowing", kg: 80, date: "2026-10-01" },
        { exercise_ref: "Rowing", kg: 70, date: "2026-12-05" },
      ],
      testResults: [result("r1", "2026-10-01", 1300), result("r2", "2026-12-20", 1250)],
    }));
    expect(b.progress.records).toEqual([
      { exercise: "Squat", kg: 115.5, previous: 110, gain: 5.5, date: "2026-12-24" },
      { exercise: "Tirage", kg: 60, previous: null, gain: null, date: "2026-12-05" },
    ]);
    expect(b.progress.tests[0]).toMatchObject({ value: 1250, previous: 1300, better: true });
    // Epley : 90 × (1 + 5/30) = 105 ; 99 × 1,1667 = 115,5.
    expect(b.progress.exercises).toEqual([{ name: "Squat", weeks: [105, null, null, 115.5], first: 105, last: 115.5, deltaPct: 10 }]);
    expect(b.progress.runKm).toEqual({ weeks: [9.5, null, null, 12], total: 21.5 });
  });
});

describe("à retenir", () => {
  const six = ["03", "05", "07", "09", "11", "13"].map((d) => `2026-12-${d}`);

  it("3 points forts au plus, dans l'ordre des règles", () => {
    const crit = { prescribed: prescribed([squat()], "Propre"), criterion_met: true };
    const b = computeBilan(input({
      workouts: six.map((d) => workout(d, crit)),
      records: [{ exercise_ref: "Squat", kg: 110, date: "2026-10-01" }, { exercise_ref: "Squat", kg: 120, date: "2026-12-05" }],
      reviews: ["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"].map((weekStart) => ({ weekStart, kept: ["kept"] })),
      wellness: wellness(days(2, 28)),
    }));
    expect(takeaways(b).strengths.map((t) => t.key)).toEqual(["assiduite", "records", "criteres"]);
    expect(takeaways(b).strengths[0].text).toBe("6 séances faites sur 6 (100 %).");
    expect(takeaways(b).levers).toEqual([]);
  });

  it("2 leviers au plus ; sans accord santé, ni douleur ni weekly review", () => {
    const b = computeBilan(input({
      workouts: six.map((d, i) => workout(d, i < 2 ? {} : { ...empty })),
      wellness: wellness(days(2, 3, { pain: 6 })),
    }));
    expect(takeaways(b).levers.map((t) => t.key)).toEqual(["douleur", "assiduite"]);
    expect(takeaways(b, { health: false }).levers.map((t) => t.key)).toEqual(["assiduite", "sans_reponse"]);
    expect(takeaways(b).levers[0].text).toBe("Douleur de 4/10 ou plus pendant 3 jours (maximum 6/10).");
  });

  it("jamais la raison d'une annulation dans un texte", () => {
    const b = computeBilan(input({ workouts: six.map((d) => workout(d, { ...empty, status: "skipped", cancel_kind: "athlete", cancel_reason: "motivation" })) }));
    expect(JSON.stringify(takeaways(b))).not.toMatch(/motivation/i);
  });
});

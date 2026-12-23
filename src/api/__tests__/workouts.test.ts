import { describe, it, expect, afterEach } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { fakeDb, type Row } from "@shared/__tests__/fakeDb";
import { mergeEntries } from "@shared/domain/athleteMods";
import { setDbForTests } from "@/api/client";
import {
  listSessionOccurrenceLogs, listDoneSets,
  deletePlannedWorkouts, listWorkoutLogs, listUnfinishedWorkouts, getPreviousLoggedWorkout,
  listAthleteChoices, completeWorkout, patchWorkoutEntries, setWorkoutRpe,
  setCoachOverride, reopenWorkout, cancelWorkoutEntries, isWorkoutAlreadyDone, removeWorkout, skipWorkout, rescheduleWorkoutByAthlete,
  invalidateWorkouts, workoutKeys, getWorkoutStats, isWorkoutNotFound, getWorkoutLog, planWorkout,
  renameWorkoutLog, renamePlannedWorkouts,
} from "@/api/workouts";

const log = (id: string, o: Record<string, unknown>) => ({
  id, athlete_id: "a", microcycle_id: "m1", scheduled_date: "2026-11-10",
  status: "planned", athlete_modifications: null, rpe_score: null, rescheduled_by_athlete: false, ...o,
});

function seed() {
  return fakeDb({
    microcycles: [{ id: "m1" }],
    workout_logs: [
      log("prevue", {}),
      log("manquee", { status: "missed" }),
      log("faite", { status: "completed" }),
      log("commencee", { athlete_modifications: { sessionSets: {} } }),
      log("notee", { status: "skipped", rpe_score: 6 }),
      log("autre-semaine", { microcycle_id: "m2" }),
    ],
  });
}

afterEach(() => setDbForTests(null));

describe("listDoneSets", () => {
  // La base simulée ignore les alias de `select` : les lignes portent déjà
  // `sets`, `added` et `blocs`.
  it("séries cochées des séances terminées de la période, avec les exercices propres au jour", async () => {
    const done = { done: true, kg: 80, reps: 5 };
    const { db } = fakeDb({
      workout_logs: [
        log("l1", {
          status: "completed",
          sets: { sq: [done, { done: false }, { done: true, skipped: true }], rd: [{ done: false }], ovr: [done], "ajout-1": [done, done], "ajout-2": [done] },
          added: [{ id: "ajout-1", name: "Leg curl", exercise_id: "curl" }, { id: "ajout-2", name: "Nom libre" }],
          blocs: [{ exercices: [{ id: "ovr", exercise_id: "press", mode: "classique", params: {} }, { id: "rd", exercise_id: "rdl" }] }],
        }),
        log("sans-detail", { status: "completed", sets: null, added: null, blocs: null }),
        log("prevue", { sets: { sq: [done] } }),
        log("hors-periode", { status: "completed", scheduled_date: "2026-11-20", sets: { sq: [done] } }),
      ],
    });
    setDbForTests(db);
    expect(await listDoneSets("a", "2026-11-09", "2026-11-15")).toEqual([
      {
        id: "l1",
        sets: { sq: 1, ovr: 1, "ajout-1": 2, "ajout-2": 1 },
        exercises: [{ id: "ovr", exercise_id: "press", mode: "classique" }, { id: "ajout-1", exercise_id: "curl" }],
      },
      { id: "sans-detail", sets: {}, exercises: [] },
    ]);
  });

  it("lève si la lecture échoue", async () => {
    setDbForTests(fakeDb({}, { table: "workout_logs", op: "select" }).db);
    await expect(listDoneSets("a", "2026-11-09", "2026-11-15")).rejects.toThrow("Lecture des séries faites impossible");
  });
});

describe("deletePlannedWorkouts", () => {
  it("garde une séance prévue rattachée à une activité de montre", async () => {
    const { db, tables } = fakeDb(
      { microcycles: [{ id: "m1" }], workout_logs: [log("prevue", {}), log("liee", {})] },
      undefined,
      { linked_planned_ids: (args) => (args.p_ids as string[]).filter((id) => id === "liee") },
    );
    setDbForTests(db);
    await deletePlannedWorkouts({ microcycleIds: ["m1"] });
    expect(tables.workout_logs.map((r) => r.id)).toEqual(["liee"]);
  });

  it("par semaine : ne retire que les séances prévues sans trace de l'athlète", async () => {
    const { db, tables } = seed();
    setDbForTests(db);
    await deletePlannedWorkouts({ microcycleIds: ["m1"] });
    expect(tables.workout_logs.map((r) => r.id).sort()).toEqual(["autre-semaine", "commencee", "faite", "notee"]);
  });

  it("par plage de dates : même règle, bornes (after, until]", async () => {
    const { db, tables } = seed();
    tables.workout_logs.push(log("avant", { scheduled_date: "2026-11-01" }), log("borne", { scheduled_date: "2026-11-05" }));
    setDbForTests(db);
    await deletePlannedWorkouts({ athleteId: "a", after: "2026-11-05", until: "2026-11-30" });
    expect(tables.workout_logs.map((r) => r.id).sort()).toEqual(["avant", "borne", "commencee", "faite", "notee"]);
  });

  it("par séance du programme : seulement les siennes, après la date, même règle", async () => {
    const { db, tables } = fakeDb({
      workout_logs: [
        log("passee", { session_id: "s1", scheduled_date: "2026-11-01" }),
        log("aujourdhui", { session_id: "s1", scheduled_date: "2026-11-05" }),
        log("future", { session_id: "s1", scheduled_date: "2026-11-12" }),
        log("future-commencee", { session_id: "s1", scheduled_date: "2026-11-19", athlete_modifications: { sessionSets: {} } }),
        log("autre-seance", { session_id: "s2", scheduled_date: "2026-11-12" }),
        log("autre-athlete", { session_id: "s1", athlete_id: "b", scheduled_date: "2026-11-12" }),
      ],
    }, undefined, { linked_planned_ids: () => [] });
    setDbForTests(db);
    await deletePlannedWorkouts({ athleteId: "a", sessionId: "s1", after: "2026-11-05" });
    expect(tables.workout_logs.map((r) => r.id).sort()).toEqual(
      ["aujourdhui", "autre-athlete", "autre-seance", "future-commencee", "passee"],
    );
  });

  it("ne fait rien sans semaine", async () => {
    const { db, tables } = seed();
    setDbForTests(db);
    await deletePlannedWorkouts({ microcycleIds: [] });
    expect(tables.workout_logs).toHaveLength(6);
  });

  it("lève une erreur lisible si la base refuse", async () => {
    const { db } = fakeDb({ workout_logs: [log("prevue", {})] }, { table: "workout_logs", op: "delete" });
    setDbForTests(db);
    await expect(deletePlannedWorkouts({ microcycleIds: ["m1"] })).rejects.toThrow(/Suppression des séances prévues impossible/);
  });
});

describe("lectures", () => {
  it("listWorkoutLogs : filtres, tri, saisie parsée, numeric converti", async () => {
    const { db } = fakeDb({
      workout_logs: [
        log("1", { scheduled_date: "2026-11-01", status: "completed", run_distance_km: "5.20", athlete_modifications: { sessionForme: "x", sessionSets: { e: [{ kg: 50, done: true }] } } }),
        log("2", { scheduled_date: "2026-11-03", status: "missed" }),
        log("3", { scheduled_date: "2026-11-05", status: "completed" }),
        log("4", { scheduled_date: "2026-11-05", athlete_id: "b", status: "completed" }),
      ],
    });
    setDbForTests(db);
    const rows = await listWorkoutLogs({ athleteIds: ["a"], from: "2026-11-01", to: "2026-11-04", statuses: ["completed", "missed"], ascending: false });
    expect(rows.map((r) => r.id)).toEqual(["2", "1"]);
    expect(rows[1].run_distance_km).toBe(5.2);
    expect(rows[1].athlete_modifications).toEqual({ sessionSets: { e: [{ kg: 50, done: true }] } });
    expect((await listWorkoutLogs({ athleteIds: ["a", "b"], statuses: ["completed"] })).map((r) => r.id)).toEqual(["1", "3", "4"]);
    expect(await listWorkoutLogs({ athleteIds: [] })).toEqual([]);
  });

  it("une lecture qui échoue lève (jamais de liste vide silencieuse)", async () => {
    const { db } = fakeDb({ workout_logs: [] }, { table: "workout_logs", op: "select" });
    setDbForTests(db);
    await expect(listWorkoutLogs({ athleteIds: ["a"] })).rejects.toThrow(/Lecture des séances impossible/);
    await expect(getWorkoutLog("x")).rejects.toThrow(/Lecture de la séance impossible/);
  });

  it("séances non finies : seulement passées, prévues et saisies (règle du cron)", async () => {
    const { db } = fakeDb({
      workout_logs: [
        log("saisie", { scheduled_date: "2026-11-01", athlete_modifications: { sessionSets: { e: [{ reps: 0 }, { done: true }] } } }),
        log("vide", { scheduled_date: "2026-11-01", athlete_modifications: { sessionSets: { e: [{ done: true }] } } }),
        log("aujourdhui", { scheduled_date: "2026-11-08", athlete_modifications: { sessionSets: { e: [{ kg: 1 }] } } }),
        log("validee", { scheduled_date: "2026-11-01", status: "completed", athlete_modifications: { sessionSets: { e: [{ kg: 1 }] } } }),
      ],
    });
    setDbForTests(db);
    expect(await listUnfinishedWorkouts(["a"], "2026-11-08")).toEqual([
      { id: "saisie", athleteId: "a", sessionName: "", scheduledDate: "2026-11-01", loggedSets: 1 },
    ]);
  });

  it("séance précédente : la plus récente avec une vraie saisie, hors annulées et hors séance en cours", async () => {
    const { db } = fakeDb({
      workout_logs: [
        log("ancienne", { session_id: "s", scheduled_date: "2026-10-01", athlete_modifications: { sessionSets: { e: [{ kg: 60, reps: 5 }] } } }),
        log("vide", { session_id: "s", scheduled_date: "2026-10-08", athlete_modifications: { sessionSets: { e: [{ done: true }] } } }),
        log("annulee", { session_id: "s", scheduled_date: "2026-10-09", status: "skipped", athlete_modifications: { sessionSets: { e: [{ kg: 1 }] } } }),
        log("courante", { session_id: "s", scheduled_date: "2026-10-15", athlete_modifications: { sessionSets: { e: [{ kg: 70 }] } } }),
        log("future", { session_id: "s", scheduled_date: "2026-12-15", athlete_modifications: { sessionSets: { e: [{ kg: 70 }] } } }),
      ],
    });
    setDbForTests(db);
    const prev = await getPreviousLoggedWorkout({ athleteId: "a", sessionId: "s", excludeId: "courante", onOrBefore: "2026-10-15" });
    expect(prev?.id).toBe("ancienne");
  });

  it("choix de l'athlète : déplacements et ajouts seulement, pas la simple saisie", async () => {
    const { db } = fakeDb({
      workout_logs: [
        log("saisie", { scheduled_date: "2026-11-01", athlete_modifications: { sessionComment: "ok", sessionSets: { e: [{ kg: 60 }] } } }),
        log("deplacee", { scheduled_date: "2026-11-03", rescheduled_by_athlete: true, original_scheduled_date: "2026-11-02", updated_at: "2026-11-01T08:00:00Z" }),
        log("deplacee-saisie", { scheduled_date: "2026-11-04", rescheduled_by_athlete: true, athlete_modifications: { sessionForme: 3 } }),
        log("remise", { scheduled_date: "2026-11-06", rescheduled_by_athlete: true, original_scheduled_date: "2026-11-06" }),
        log("bonus", { scheduled_date: "2026-10-01", athlete_modifications: { bonusSets: [{ sets: [{}, {}] }] } }),
        log("override-coach", { scheduled_date: "2026-11-07", athlete_modifications: { coachOverride: { blocs: [] } } }),
        log("rien", { scheduled_date: "2026-11-05" }),
      ],
    });
    setDbForTests(db);
    const rows = await listAthleteChoices("a");
    expect(rows.map((r) => r.id)).toEqual(["deplacee-saisie", "deplacee", "bonus"]);
    expect(rows[1]).toMatchObject({
      originalScheduledDate: "2026-11-02", recordedOriginalDate: "2026-11-02", rescheduledByAthlete: true,
      rescheduleReason: null, updatedAt: "2026-11-01T08:00:00Z",
    });
    expect(rows[0]).toMatchObject({ originalScheduledDate: "2026-11-04", recordedOriginalDate: null });
  });

  it("série et total depuis workout_logs", async () => {
    const { db } = fakeDb({
      workout_logs: [log("1", { scheduled_date: "2026-11-03", status: "completed" }), log("2", { scheduled_date: "2026-11-10", status: "completed" })],
    });
    setDbForTests(db);
    expect(await getWorkoutStats("a", "2026-11-12")).toEqual({ totalDone: 2, streak: 2 });
  });
});

/** RPC simulées : même règle de fusion que le SQL (mergeEntries du domaine). */
function rpcDb(rows: Row[]) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const find = (args: Record<string, unknown>, tables: Record<string, Row[]>) => {
    const r = tables.workout_logs.find((x) => x.id === args.p_log);
    if (!r) throw new Error("Séance introuvable");
    return r;
  };
  const spy = (fn: string, impl: (a: Record<string, unknown>, t: Record<string, Row[]>) => unknown) =>
    (a: Record<string, unknown>, t: Record<string, Row[]>) => { calls.push({ fn, args: structuredClone(a) }); return impl(a, t); };
  const fake = fakeDb({ workout_logs: rows }, undefined, {
    complete_workout: spy("complete_workout", (a, t) => {
      const r = find(a, t);
      Object.assign(r, {
        status: "completed", completed_at: r.completed_at ?? "now",
        athlete_modifications: mergeEntries(r.athlete_modifications, a.p_mods),
        run_distance_km: a.p_run_km ?? r.run_distance_km ?? null, rpe_score: a.p_rpe ?? r.rpe_score ?? null,
      });
      return r;
    }),
    patch_workout_entries: spy("patch_workout_entries", (a, t) => {
      const r = find(a, t);
      r.athlete_modifications = mergeEntries(r.athlete_modifications, a.p_patch);
      return r;
    }),
    set_workout_rpe: spy("set_workout_rpe", (a, t) => Object.assign(find(a, t), { rpe_score: a.p_rpe })),
    reopen_workout: spy("reopen_workout", (a, t) => Object.assign(find(a, t), { status: "planned", completed_at: null, rpe_score: null })),
    // Même règle que la RPC : refus d'une séance validée ou notée.
    cancel_workout_entries: (a, t) => {
      const r = find(a, t);
      if (r.status === "completed" || r.rpe_score != null) throw Object.assign(new Error("Séance déjà réalisée"), { code: "55000" });
      const co = (r.athlete_modifications as { coachOverride?: unknown } | null)?.coachOverride;
      return Object.assign(r, { athlete_modifications: co ? { coachOverride: co } : null, status: "planned", completed_at: null });
    },
    set_coach_override: spy("set_coach_override", (a, t) => {
      const r = find(a, t);
      const mods = { ...((r.athlete_modifications as object) ?? {}) } as Record<string, unknown>;
      if (a.p_override == null) delete mods.coachOverride; else mods.coachOverride = a.p_override;
      r.athlete_modifications = Object.keys(mods).length ? mods : null;
      return r;
    }),
  });
  return { ...fake, calls };
}

describe("écritures atomiques", () => {
  const override = { blocs: ["coach"], createdAt: "2026-11-01" };

  it("saisie : l'adaptation du coach n'est jamais renvoyée ni écrasée (audit P5)", async () => {
    const { db, tables, calls } = rpcDb([log("w", { athlete_modifications: { coachOverride: override } })]);
    setDbForTests(db);
    const out = await patchWorkoutEntries("w", { sessionSets: { e: [{ kg: 80, reps: 5, done: true }] }, coachOverride: { blocs: ["périmé"] } });
    expect(calls[0].args.p_patch).toEqual({ sessionSets: { e: [{ kg: 80, reps: 5, done: true }] } });
    expect(tables.workout_logs[0].athlete_modifications).toEqual({ coachOverride: override, sessionSets: { e: [{ kg: 80, reps: 5, done: true }] } });
    expect(out.athlete_modifications?.coachOverride).toEqual(override);
  });

  it("validation : statut, distance, RPE ; rejouer ne change pas completed_at", async () => {
    const { db, tables } = rpcDb([log("w", { athlete_modifications: { coachOverride: override } })]);
    setDbForTests(db);
    await completeWorkout({ logId: "w", mods: { sessionComment: "bien", coachOverride: null }, runKm: 5.2 });
    tables.workout_logs[0].completed_at = "2026-11-01T10:00:00Z";
    const again = await completeWorkout({ logId: "w", mods: null });
    expect(again).toMatchObject({ status: "completed", completed_at: "2026-11-01T10:00:00Z", run_distance_km: 5.2 });
    expect(again.athlete_modifications).toEqual({ coachOverride: override, sessionComment: "bien" });
  });

  it("RPE : deux notes de suite passent, hors bornes refusé sans appel", async () => {
    const { db, calls } = rpcDb([log("w", {})]);
    setDbForTests(db);
    await setWorkoutRpe("w", 7);
    expect((await setWorkoutRpe("w", 8)).rpe_score).toBe(8);
    await expect(setWorkoutRpe("w", 11)).rejects.toThrow(/RPE/);
    await expect(setWorkoutRpe("w", 6.5)).rejects.toThrow(/RPE/);
    expect(calls).toHaveLength(2);
  });

  it("réouverture et adaptation du coach", async () => {
    const { db, tables } = rpcDb([log("w", { status: "completed", rpe_score: 7, athlete_modifications: { sessionForme: 4 } })]);
    setDbForTests(db);
    expect(await reopenWorkout("w")).toMatchObject({ status: "planned", rpe_score: null });
    await setCoachOverride("w", { blocs: [] });
    expect(tables.workout_logs[0].athlete_modifications).toEqual({ sessionForme: 4, coachOverride: { blocs: [] } });
    await setCoachOverride("w", null);
    expect(tables.workout_logs[0].athlete_modifications).toEqual({ sessionForme: 4 });
  });

  it("annuler une séance commencée : saisie effacée, adaptation du coach gardée, à faire", async () => {
    const { db, tables } = rpcDb([
      log("w", { status: "in_progress", athlete_modifications: { coachOverride: override, sessionSets: { e: [{ kg: 80 }] }, sessionComment: "oups" } }),
      log("v", { athlete_modifications: { sessionSets: { e: [{ kg: 60 }] } } }),
    ]);
    setDbForTests(db);
    expect(await cancelWorkoutEntries("w")).toMatchObject({ status: "planned", athlete_modifications: { coachOverride: override } });
    await cancelWorkoutEntries("v");
    expect(tables.workout_logs[1].athlete_modifications).toBeNull();
  });

  it("annuler une séance réalisée : refus reconnaissable, rien ne change", async () => {
    setDbForTests({ rpc: async () => ({ data: null, error: { message: "Séance déjà réalisée", code: "55000" } }) });
    const err = await cancelWorkoutEntries("w").catch((e) => e);
    expect(isWorkoutAlreadyDone(err)).toBe(true);
    expect(isWorkoutAlreadyDone(new Error("x"))).toBe(false);
  });

  it("séance disparue : erreur reconnaissable (pas de nouvel essai inutile)", async () => {
    setDbForTests({ rpc: async () => ({ data: null, error: { message: "Séance introuvable", code: "P0002" } }) });
    const err = await patchWorkoutEntries("x", { sessionForme: 1 }).catch((e) => e);
    expect(isWorkoutNotFound(err)).toBe(true);
    const { db } = rpcDb([]);
    setDbForTests(db);
    await expect(patchWorkoutEntries("x", { sessionForme: 1 })).rejects.toThrow(/Saisie non enregistrée/);
  });
});

describe("suppression / annulation", () => {
  it("removeWorkout refuse une séance réalisée, sauf demande explicite", async () => {
    const { db, tables } = fakeDb({ workout_logs: [log("faite", { status: "completed" }), log("prevue", {})] });
    setDbForTests(db);
    await expect(removeWorkout("faite")).rejects.toThrow(/réalisée/);
    await removeWorkout("prevue");
    expect(tables.workout_logs.map((r) => r.id)).toEqual(["faite"]);
    await removeWorkout("faite", { allowCompleted: true });
    expect(tables.workout_logs).toHaveLength(0);
    await removeWorkout("absente"); // déjà partie : pas d'erreur
  });

  it("skipWorkout ne transforme jamais une séance réalisée en annulée", async () => {
    const { db, tables } = fakeDb({ workout_logs: [log("faite", { status: "completed" }), log("prevue", {})] });
    setDbForTests(db);
    await expect(skipWorkout("faite")).rejects.toThrow(/réalisée/);
    await skipWorkout("prevue");
    expect(tables.workout_logs.map((r) => r.status)).toEqual(["completed", "skipped"]);
  });

  it("déplacement par l'athlète : date du coach gardée, drapeaux écrits", async () => {
    const { db, tables } = fakeDb({ workout_logs: [log("w", { original_scheduled_date: null, rescheduled_by_athlete: false, coach_alert: false })] });
    setDbForTests(db);
    await rescheduleWorkoutByAthlete({ logId: "w", newDate: "2026-11-12", coachAlert: true });
    expect(tables.workout_logs[0]).toMatchObject({
      scheduled_date: "2026-11-12", original_scheduled_date: "2026-11-10", rescheduled_by_athlete: true, coach_alert: true,
    });
    await rescheduleWorkoutByAthlete({ logId: "w", newDate: "2026-11-13", coachAlert: false });
    expect(tables.workout_logs[0]).toMatchObject({ original_scheduled_date: "2026-11-10", coach_alert: true });
  });

  it("déplacement sur un jour où la même séance a été passée en repos : on la réactive", async () => {
    const { db, tables } = fakeDb({ workout_logs: [
      log("w", { session_id: "S", original_scheduled_date: null, coach_alert: false }),
      log("repos", { session_id: "S", scheduled_date: "2026-11-12", status: "skipped", coach_alert: false }),
    ] });
    setDbForTests(db);
    const moved = await rescheduleWorkoutByAthlete({ logId: "w", newDate: "2026-11-12", coachAlert: false });
    expect(moved.id).toBe("repos");
    expect(tables.workout_logs.find((r) => r.id === "repos")).toMatchObject({
      status: "planned", scheduled_date: "2026-11-12", original_scheduled_date: "2026-11-10", rescheduled_by_athlete: true,
    });
    expect(tables.workout_logs.find((r) => r.id === "w")).toMatchObject({ status: "skipped", scheduled_date: "2026-11-10" });
  });

  it("déplacement sur un jour où la même séance est déjà prévue ou faite : refus clair", async () => {
    const { db, tables } = fakeDb({ workout_logs: [
      log("w", { session_id: "S" }),
      log("faite", { session_id: "S", scheduled_date: "2026-11-12", status: "completed" }),
    ] });
    setDbForTests(db);
    await expect(rescheduleWorkoutByAthlete({ logId: "w", newDate: "2026-11-12", coachAlert: false }))
      .rejects.toMatchObject({ code: "WORKOUT_DAY_TAKEN" });
    expect(tables.workout_logs.find((r) => r.id === "w")).toMatchObject({ status: "planned", scheduled_date: "2026-11-10" });
  });
});

describe("invalidateWorkouts", () => {
  const keys: (readonly unknown[])[] = [
    workoutKeys.log("a", "w"), workoutKeys.unfinished(["a", "b"]), workoutKeys.choices("a"),
    ["workout-log-detail", "w"], ["cal", "a", "range", "2026-11-01", "2026-11-30"], ["workout-logs-week", "a", "2026-11-09"],
    ["activePlan", "a", 0], ["weeklyRetours", "a", "2026-11-09"], ["monthlyRetours", "a", "2026-11"],
    ["micro-stats", "a", "x", "y"], ["meso-load", "meso1", "a"], ["timeline-data", "a", "s", "e"], ["micro-days", "a", "s", "e"],
    ["cycle-sessions", "a", "s", "e"], ["runningVolume", "a", "2026-10-01"], ["unfinished-workouts", ["a"]],
    ["coachDashboard", "today", "coach", "2026-11-08"], ["staff", "logs", "a"], ["session-week-logs", "a", "s"],
    ["historique", "a"], ["coach-override-log", "w"],
  ];
  const untouched: (readonly unknown[])[] = [
    ["cal", "b"], ["workouts", "b", "stats"], ["workout-log-detail", "autre"], ["wellness", "a"], ["habits", "a"],
  ];

  it("couvre tous les lecteurs de l'athlète, et seulement eux", async () => {
    const qc = new QueryClient();
    for (const k of [...keys, ...untouched]) qc.setQueryData(k, 1);
    await invalidateWorkouts(qc, { athleteId: "a", logId: "w" });
    for (const k of keys) expect([k, qc.getQueryState(k)?.isInvalidated]).toEqual([k, true]);
    for (const k of untouched) expect([k, qc.getQueryState(k)?.isInvalidated]).toEqual([k, false]);
  });
});

describe("planWorkout avec id (séance libre rejouable)", () => {
  const input = {
    id: "local-1", athleteId: "a", coachId: null, sessionId: "S1", sessionName: "Haut du corps",
    date: "2026-11-08", byAthlete: true,
  };

  it("crée la séance avec l'id donné ; un rejeu ne crée pas de doublon", async () => {
    const { db, tables } = fakeDb({ workout_logs: [] });
    setDbForTests(db);
    const first = await planWorkout(input);
    const again = await planWorkout(input);
    expect(first.id).toBe("local-1");
    expect(again.id).toBe("local-1");
    expect(tables.workout_logs).toHaveLength(1);
    expect(tables.workout_logs[0]).toMatchObject({ status: "planned", rescheduled_by_athlete: true, original_scheduled_date: "2026-11-08" });
  });

  it("place déjà prise (séance prévue ou annulée ce jour-là) : renvoie celle-là, sans en créer", async () => {
    const { db, tables } = fakeDb({
      workout_logs: [{ id: "du-coach", athlete_id: "a", session_id: "S1", scheduled_date: "2026-11-08", status: "skipped" }],
    });
    setDbForTests(db);
    const got = await planWorkout(input);
    expect(got.id).toBe("du-coach");
    expect(tables.workout_logs).toHaveLength(1);
  });
});

describe("listSessionOccurrenceLogs — une requête pour toutes les séances", () => {
  afterEach(() => setDbForTests(null));

  it("toutes les séances en une lecture, sans les annulées ni l'après", async () => {
    const f = fakeDb({ workout_logs: [
      { id: "1", athlete_id: "a", session_id: "s1", scheduled_date: "2026-11-02", status: "completed" },
      { id: "2", athlete_id: "a", session_id: "s2", scheduled_date: "2026-11-03", status: "planned" },
      { id: "3", athlete_id: "a", session_id: "s2", scheduled_date: "2026-11-04", status: "skipped" },
      { id: "4", athlete_id: "a", session_id: "s1", scheduled_date: "2026-11-20", status: "planned" },
      { id: "5", athlete_id: "b", session_id: "s1", scheduled_date: "2026-11-02", status: "planned" },
      { id: "6", athlete_id: "a", session_id: "s3", scheduled_date: "2026-11-02", status: "planned" },
    ] });
    let selects = 0;
    const from = f.db.from.bind(f.db);
    setDbForTests({ ...f.db, from: (t: string) => { selects++; return from(t); } });
    const rows = await listSessionOccurrenceLogs("a", ["s1", "s2", "s1"], "2026-11-10");
    expect(rows.map((r) => r.id).sort()).toEqual(["1", "2"]);
    expect(selects).toBe(1);
  });

  it("plus de 1000 lignes : lues par pages, rien de tronqué", async () => {
    const logs = Array.from({ length: 1205 }, (_, i) => ({
      id: String(i).padStart(5, "0"), athlete_id: "a", session_id: i % 2 ? "s1" : "s2",
      scheduled_date: "2026-01-01", status: "completed",
    }));
    setDbForTests(fakeDb({ workout_logs: logs }).db);
    const rows = await listSessionOccurrenceLogs("a", ["s1", "s2"], "2026-11-10");
    expect(rows).toHaveLength(1205);
    expect(new Set(rows.map((r) => r.id)).size).toBe(1205);
  });
});

describe("renommer une séance depuis le Planning", () => {
  it("ce jour seulement : seul ce log change de nom ; un nom vide est refusé", async () => {
    const { db, tables } = fakeDb({ workout_logs: [log("j1", { session_id: "s", session_name: "Haut" }), log("j2", { session_id: "s", session_name: "Haut", scheduled_date: "2026-11-17" })] });
    setDbForTests(db);
    await renameWorkoutLog("j1", "  Haut léger ");
    expect(tables.workout_logs.map((r: Row) => r.session_name)).toEqual(["Haut léger", "Haut"]);
    await expect(renameWorkoutLog("j1", "  ")).rejects.toThrow();
  });

  it("toute la séance : seules les séances prévues à partir d'aujourd'hui sont renommées", async () => {
    const { db, tables } = fakeDb({
      workout_logs: [
        log("passee", { session_id: "s", session_name: "Haut", scheduled_date: "2026-11-03" }),
        log("faite", { session_id: "s", session_name: "Haut", status: "completed", scheduled_date: "2026-11-20" }),
        log("avenir", { session_id: "s", session_name: "Haut", scheduled_date: "2026-11-24" }),
        log("autre", { session_id: "t", session_name: "Bas", scheduled_date: "2026-11-24" }),
        log("autre-athlete", { athlete_id: "b", session_id: "s", session_name: "Haut", scheduled_date: "2026-11-24" }),
      ],
    });
    setDbForTests(db);
    await renamePlannedWorkouts({ athleteId: "a", sessionId: "s", name: "Haut force", from: "2026-11-10" });
    expect(Object.fromEntries(tables.workout_logs.map((r: Row) => [r.id, r.session_name]))).toEqual({
      passee: "Haut", faite: "Haut", avenir: "Haut force", autre: "Bas", "autre-athlete": "Haut",
    });
  });
});

describe("planWorkout sans id : séance supprimée puis remise le même jour", () => {
  const input = { athleteId: "a", coachId: "c", sessionId: "S1", sessionName: "Lower A", date: "2026-12-09" };
  // La base simulée ne connaît pas l'index unique (athlète, séance, date) : on le simule.
  const withUnique = (db: ReturnType<typeof fakeDb>["db"], tables: Record<string, Row[]>) => ({
    ...db,
    from(table: string) {
      const q = db.from(table) as unknown as Record<string, (...a: unknown[]) => unknown>;
      if (table !== "workout_logs") return q;
      return new Proxy(q, {
        get(target, prop) {
          if (prop !== "insert") return target[prop as string];
          return (payload: Row) => {
            const clash = tables.workout_logs.some((r) =>
              r.athlete_id === payload.athlete_id && r.session_id === payload.session_id && r.scheduled_date === payload.scheduled_date);
            if (!clash) return target.insert(payload);
            const err = { data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } };
            return { select: () => ({ single: async () => err }) };
          };
        },
      });
    },
  });

  it("remet « prévue » la séance supprimée au lieu d'échouer", async () => {
    const { db, tables } = fakeDb({
      workout_logs: [{ id: "w1", athlete_id: "a", session_id: "S1", scheduled_date: "2026-12-09", status: "skipped" }],
    });
    setDbForTests(withUnique(db, tables) as never);
    const got = await planWorkout(input);
    expect(got.id).toBe("w1");
    expect(tables.workout_logs).toHaveLength(1);
    expect(tables.workout_logs[0].status).toBe("planned");
  });

  it("séance déjà faite ce jour-là : refus, rien n'est modifié", async () => {
    const { db, tables } = fakeDb({
      workout_logs: [{ id: "w1", athlete_id: "a", session_id: "S1", scheduled_date: "2026-12-09", status: "completed" }],
    });
    setDbForTests(withUnique(db, tables) as never);
    await expect(planWorkout(input)).rejects.toThrow(/Ajout de la séance impossible/);
    expect(tables.workout_logs[0].status).toBe("completed");
  });
});

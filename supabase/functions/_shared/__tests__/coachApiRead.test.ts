/**
 * Ce que l'assistant IA d'un coach peut lire.
 *
 * Les cas qui comptent : le texte libre de l'athlète ne sort pas, une valeur
 * absurde devient null plutôt qu'une donnée fausse, et la période est bornée.
 */
import { describe, expect, it } from "vitest";
import { buildSummary, firstName, parsePeriod, readProgram, type SummaryInput } from "../coachApiRead";
import { wellnessRowsToHistory, type WellnessRow } from "../domain/wellness";

/** Ligne de `wellness_entries` : tout à null sauf ce qui est donné. */
function wrow(day: string, over: Partial<WellnessRow> = {}): WellnessRow {
  return {
    athlete_id: "a1", day, fatigue: null, sommeil: null, stress: null, energie: null, doms: null,
    bedtime: null, wake: null, sleep_hours: null, sleep_interrupted: null, sleep_interrupt_note: null,
    doms_zones: [], doms_points: [], injury_note: null, weight_kg: null, archived: false, ...over,
  };
}

function input(over: Partial<SummaryInput> = {}): SummaryInput {
  return {
    athlete: { id: "a1", first_name: "Léa", full_name: "Léa Martin" },
    from: "2026-10-01",
    to: "2026-10-28",
    today: "2026-10-28",
    appData: {
      "asp:goals": { sessionsPerWeek: 4, sleepTarget: 8, sleepBedtime: { h: 22, m: 30 } },
    },
    health: {
      wellness: wellnessRowsToHistory([
        wrow("2026-09-30", { fatigue: 2 }),
        wrow("2026-10-02", {
          fatigue: 3, sommeil: 4, stress: null, sleep_hours: "7.5",
          sleep_interrupt_note: "réveillée par une crise", injury_note: "douleur au genou depuis l'IRM",
        }),
      ]),
      weights: [{ day: "2026-10-02", kg: "62.4" }, { day: "2026-10-03", kg: 600 }],
      targetKg: "60",
    },
    injuries: [
      { kind: "blessure", status: "en_cours", zone: "Genou G", date: "2026-09-20", pain_level: 4, title: "tendinite après l'IRM" },
      { kind: "blessure", status: "gueri", zone: "Épaule", date: "2026-01-01", return_date: "2026-02-01" },
    ],
    prog: [{ id: "s1", name: "A", short: "A", recurrence: "weekly", multi_semaine: false,
      blocs: [{ id: "b1", name: "Force", sort_order: 0, exercices: [
        { id: "e1", exercise_id: "x", exercise_name: "Squat", mode: "classique", sort_order: 0, params: { nb_series: 3 } },
      ] }] }],
    workoutLogs: [{
      scheduled_date: "2026-10-02", session_id: "s1", session_name: "A", status: "completed",
      rpe_score: 8, duration_s: 3600,
      athlete_modifications: {
        sessionForme: 4,
        sessionComment: "j'ai pris mon traitement",
        exerciceComments: { e1: "mal au dos" },
        sessionSets: {
          e1: [{ done: true, kg: 100, reps: 5, rir: 2 }, { done: false, skipped: true }],
          retire: [{ done: true, kg: 50, reps: 10 }],
        },
      },
    }],
    prs: [{ date: "2026-10-02", exercise_ref: "Squat", kg: 110 }],
    activities: [],
    dailies: [],
    ...over,
  };
}

describe("buildSummary : montre", () => {
  it("sources exclues de l'IA nommées, pour qu'une liste vide ne se lise pas « aucune sortie »", () => {
    const s = buildSummary(input({
      excludedSources: ["garmin", "coros"],
      activities: [{ local_date: "2026-10-03", sport: "running", duration_s: 1800, distance_m: 5000, source: "file_import" }],
    }));
    expect(s.montre.activites).toHaveLength(1);
    expect(s.montre.activites[0].source).toBe("file_import");
    expect(s.montre.sources_exclues).toEqual(["coros", "garmin"]);
    expect(s.montre.sources_exclues_note).toMatch(/COROS et Garmin/);
    expect(s.montre.sources_exclues_note).toMatch(/ne veut pas dire/);
  });

  it("rien d'exclu : pas de champ", () => {
    const s = buildSummary(input({ excludedSources: [] }));
    expect(s.montre).not.toHaveProperty("sources_exclues");
  });

  it("records : la date stockée sort telle quelle, sans décalage de fuseau", () => {
    const s = buildSummary(input({ prs: [{ date: "2026-10-01", exercise_ref: "Squat", kg: 110 }] }));
    expect(s.records).toEqual([{ date: "2026-10-01", exercice: "Squat", kg: 110 }]);
  });
});

describe("buildSummary", () => {
  it("n'expose aucun texte libre écrit par l'athlète", () => {
    const json = JSON.stringify(buildSummary(input()));
    for (const secret of ["crise", "IRM", "traitement", "mal au dos"]) {
      expect(json).not.toContain(secret);
    }
  });

  it("ne garde que la période demandée", () => {
    const s = buildSummary(input());
    expect(s.bien_etre.map((w) => w.date)).toEqual(["2026-10-02"]);
  });

  it("remplace une valeur hors échelle par null, pas par un chiffre inventé", () => {
    const s = buildSummary(input());
    expect(s.bien_etre[0]).toMatchObject({ fatigue: 3, stress: null, sommeil_h: 7.5 });
    expect(s.poids).toEqual([{ date: "2026-10-02", kg: 62.4 }]);
  });

  it("lit le wellness et le poids des tables santé", () => {
    const base = input();
    const s = buildSummary({
      ...base,
      health: {
        wellness: wellnessRowsToHistory([wrow("2026-10-02", { fatigue: "4", sommeil: 4, stress: 3, energie: 4, doms: 5, injury_note: "genou" })]),
        weights: [{ day: "2026-10-02", kg: 62.4 }],
        targetKg: 60,
      },
    });
    expect(s.bien_etre).toHaveLength(1);
    expect(s.bien_etre[0]).toMatchObject({ date: "2026-10-02", score: 80, fraicheur_musculaire: 5, blesse_malade: true });
    expect(JSON.stringify(s)).not.toContain("genou");
    expect(s.poids).toEqual([{ date: "2026-10-02", kg: 62.4 }]);
  });

  it("ne donne que le prénom", () => {
    expect(buildSummary(input()).athlete).toEqual({ id: "a1", prenom: "Léa" });
    expect(firstName({ first_name: null, full_name: "Léa Martin" })).toBe("Léa");
  });

  it("garde les blessures qui recouvrent la période, ouvertes comprises", () => {
    expect(buildSummary(input()).blessures.map((b) => b.zone)).toEqual(["Genou G"]);
  });

  it("nomme les séries réalisées par l'exercice du programme, et écarte celles qu'on ne sait plus nommer", () => {
    const seance = buildSummary(input()).seances[0];
    expect(seance).toMatchObject({ rpe: 8, duree_min: 60, forme: 4 });
    expect(seance.exercices).toEqual([{
      exercice_id: "e1",
      exercice: "Squat",
      series: [{ kg: 100, reps: 5, rir: 2, faite: true }, { kg: null, reps: null, rir: null, faite: false }],
    }]);
  });
});

describe("buildSummary : prescrit en face du fait (P45, étape 3)", () => {
  const prescribed = {
    v: 1, occurrence: 2, rank: 2, success_criterion: "5 séries propres",
    blocs: [{ id: "b", name: "Force", exercices: [
      { id: "e1", exercise_name: "Squat", mode: "classique", params: { nb_series: 2, charge_unit: "kg", reps: { mode: "global", value: 5 }, charge: { mode: "par_serie", values: [100, 105] }, rir: { mode: "global", value: 2 } } },
      { id: "e9", exercise_name: "Fentes", mode: "classique", params: { nb_series: 1, charge_unit: "PDC", reps: { mode: "global", value: 10 } } },
    ] }],
  };
  const base = input().workoutLogs[0];

  it("donne le prévu figé, le critère et la réponse, même pour un exercice pas fait", () => {
    const s = buildSummary(input({ workoutLogs: [{ ...base, prescribed, criterion_met: false }] })).seances[0];
    expect(s.critere).toEqual({ texte: "5 séries propres", atteint: false });
    expect(s.prescrit).toEqual([
      { exercice_id: "e1", exercice: "Squat", unite_charge: "kg", series: [{ reps: 5, charge: 100, rir: 2 }, { reps: 5, charge: 105, rir: 2 }] },
      { exercice_id: "e9", exercice: "Fentes", unite_charge: "PDC", series: [{ reps: 10, charge: null, rir: null }] },
    ]);
  });

  it("séance à venir : rien en face, le contenu est dans /program", () => {
    const s = buildSummary(input({ workoutLogs: [{ ...base, scheduled_date: "2026-10-28", status: "planned", rpe_score: null, athlete_modifications: null }] })).seances[0];
    expect(s).not.toHaveProperty("prescrit");
  });

  it("endurance : prévu du jour, blocs cochés, critère, et ce qui manque", () => {
    const step = (id: string) => ({ type: "interval", id, role: "work", duration: { kind: "time", value: 600 }, target: { kind: "none" } });
    const now = { name: "Seuil", session_kind: "seuil", total_duration_s: 6000, total_distance_m: 20000, intervals: [step("a"), step("b")], notes: "Séance validée si : allure tenue" };
    const s = buildSummary(input({
      workoutLogs: [],
      energyLogs: [{
        scheduled_date: "2026-10-06", status: "completed", rpe_score: null, actual_duration_min: 50, distance_km: null, planned_fields: ["duree"],
        block_logs: { a: { done: true }, b: { done: false, note: "mollet" } }, criterion_met: true, energy_sessions: now,
        prescribed: { v: 1, session: { ...now, total_duration_s: 3000 } },
      }],
    }));
    expect(s.seances_energie[0]).toMatchObject({
      statut: "faite_en_partie", duree_prevue_min: 50, blocs: { coches: 1, prevus: 2 }, critere: { texte: "allure tenue", atteint: true }, non_confirme: ["duree_min"],
    });
    expect(s.donnees_manquantes).toEqual(expect.arrayContaining([
      expect.objectContaining({ donnee: "rpe", nombre: 1, sur: 1 }), expect.objectContaining({ donnee: "non_confirme", nombre: 1, sur: 1 }),
    ]));
    expect(JSON.stringify(s)).not.toContain("mollet");
  });
});

describe("buildSummary : assiduité (règle commune)", () => {
  const log = (over: Record<string, unknown>) => ({
    scheduled_date: "2026-10-05", session_id: "s1", session_name: "A", status: "planned",
    rpe_score: null, duration_s: null, athlete_modifications: null, ...over,
  });

  it("compte faites ÷ dues, confond manquée et à confirmer, tait la raison d'une annulation", () => {
    const s = buildSummary(input({
      injuries: [], // la blessure du jeu d'essai excuserait l'annulation
      workoutLogs: [
        log({ status: "completed", rpe_score: 7 }),
        log({ scheduled_date: "2026-10-06" }),                                                   // manquée
        log({ scheduled_date: "2026-10-07", sets_total: 4, sets_done: 1, has_entries: true }),   // à confirmer
        log({ scheduled_date: "2026-10-08", status: "skipped", cancel_kind: "athlete", cancel_reason: "imprevu" }),
        log({ scheduled_date: "2026-10-09", status: "skipped", cancel_kind: "coach" }),          // retirée : pas due
        log({ scheduled_date: "2026-10-28" }),                                                   // aujourd'hui : pas due
      ],
    }));
    expect(s.assiduite).toMatchObject({ faites: 1, dues: 4, pourcentage: 25, sans_reponse: 2, annulees: 1 });
    expect(s.seances.map((x) => x.statut)).toEqual(["faite", "sans_reponse", "sans_reponse", "annulee", "retiree", "a_faire"]);
    expect(JSON.stringify(s)).not.toContain("imprevu");
  });

  it("raison d'une annulation : seulement avec l'accord du 23/12, et rien d'autre ne change", () => {
    const energy = (over: Record<string, unknown>) => ({
      scheduled_date: "2026-10-06", status: "skipped", rpe_score: null, actual_duration_min: null, distance_km: null, energy_sessions: null, ...over,
    });
    const over = {
      injuries: [],
      workoutLogs: [
        log({ status: "completed", rpe_score: 7 }),
        log({ scheduled_date: "2026-10-08", status: "skipped", cancel_kind: "athlete", cancel_reason: "imprevu" }),
        log({ scheduled_date: "2026-10-09", status: "skipped", cancel_kind: "athlete", cancel_reason: null }),
        log({ scheduled_date: "2026-10-10", status: "skipped", cancel_kind: "coach", cancel_reason: "fatigue" }), // retirée par le coach
      ],
      energyLogs: [energy({ cancel_kind: "athlete", cancel_reason: "blessure" })],
    };
    const old = buildSummary(input(over));
    const s = buildSummary(input({ ...over, cancelReasons: true }));
    expect(s.seances.map((x) => x.raison_annulation)).toEqual([undefined, "imprevu", null, undefined]);
    expect(s.seances_energie.map((x) => x.raison_annulation)).toEqual(["blessure"]);
    expect(JSON.stringify(old)).not.toMatch(/raison_annulation|imprevu|blessure"/);
    const strip = JSON.parse(JSON.stringify(s, (k, v) => (k === "raison_annulation" ? undefined : v)));
    expect(strip).toEqual(JSON.parse(JSON.stringify(old)));
  });

  it("notes de bloc : seulement avec l'accord du 28/12, numérotées comme à la saisie, et rien d'autre ne change", () => {
    const work = (id: string, duration: Record<string, unknown>) => ({ type: "interval", id, role: "work", duration, target: { kind: "none" } });
    const over = {
      workoutLogs: [],
      energyLogs: [{
        scheduled_date: "2026-10-06", status: "completed", rpe_score: 8, actual_duration_min: 40, distance_km: null,
        notes: "SECRET-commentaire", athlete_comment: "SECRET-ressenti",
        block_logs: {
          a: { done: true, note: "  12:05\nrégulier ", bpm: 182 },
          b__r0: { done: true, note: "1'32" },
          b__r1: { done: true },
          b__r2: { done: false, note: "x".repeat(500) },
          disparu: { done: true, note: "3:45/km" },
        },
        energy_sessions: {
          name: "Seuil", session_kind: "seuil", total_duration_s: 2400, total_distance_m: null,
          intervals: [
            work("a", { kind: "time", value: 750 }),
            { type: "group", id: "g", role: "work", repeat: 3, children: [
              work("b", { kind: "distance", value: 400 }),
              { type: "interval", id: "r", role: "recovery", duration: { kind: "time", value: 60 }, target: { kind: "none" } },
            ] },
          ],
        },
      }],
    };
    const old = buildSummary(input(over));
    const s = buildSummary(input({ ...over, blockNotes: true }));
    expect(s.seances_energie[0].notes_blocs).toEqual([
      { bloc: 1, demande: "12 min 30 s", note: "12:05 régulier" },
      { bloc: 2, repetition: "1/3", demande: "400 m", note: "1'32" },
      { bloc: 4, repetition: "3/3", demande: "400 m", note: "x".repeat(200) },
      { note: "3:45/km" },
    ]);
    expect(JSON.stringify(old)).not.toMatch(/notes_blocs|régulier|3:45/);
    expect(JSON.stringify(s)).not.toMatch(/SECRET|182/);
    const strip = JSON.parse(JSON.stringify(s, (k, v) => (k === "notes_blocs" ? undefined : v)));
    expect(strip).toEqual(JSON.parse(JSON.stringify(old)));
  });

  it("ne compte rien avant le début du coaching", () => {
    const s = buildSummary(input({
      coachingStart: "2026-10-06",
      workoutLogs: [log({}), log({ scheduled_date: "2026-10-06", status: "completed", rpe_score: 6 })],
    }));
    expect(s.assiduite).toMatchObject({ debut_du_coaching: "2026-10-06", faites: 1, dues: 1 });
  });
});

describe("parsePeriod", () => {
  it("prend les 28 derniers jours par défaut", () => {
    expect(parsePeriod(null, null, "2026-10-28")).toEqual({ ok: true, from: "2026-10-01", to: "2026-10-28" });
  });

  it("refuse plus de 90 jours, une date invalide, ou une période à l'envers", () => {
    expect(parsePeriod("2026-01-01", "2026-10-28", "2026-10-28").ok).toBe(false);
    expect(parsePeriod("2026-13-01", null, "2026-10-28").ok).toBe(false);
    expect(parsePeriod("2026-10-10", "2026-10-01", "2026-10-28").ok).toBe(false);
  });
});

describe("readProgram", () => {
  it("garde les ids et le format des opérations, et donne la prochaine occurrence", () => {
    const p = readProgram(input().prog, new Map([["s1", 5]]));
    expect(p[0]).toMatchObject({ id: "s1", prochaine_occurrence: 5, day_of_week: null });
    expect(p[0].blocs[0].exercices[0]).toMatchObject({ id: "e1", exercise_name: "Squat", dans_bibliotheque: true, params: { nb_series: 3 } });
  });

  it("ne renvoie que les paramètres connus", () => {
    const prog = [{ id: "s1", name: "A", short: "A", recurrence: "weekly", multi_semaine: false, blocs: [{ id: "b1", name: "F", sort_order: 0,
      exercices: [{ id: "e1", exercise_id: "", exercise_name: "X", mode: "classique", sort_order: 0, params: { nb_series: 3, secret: "y" } }] }] }];
    expect(readProgram(prog, new Map())[0].blocs[0].exercices[0].params).toEqual({ nb_series: 3 });
  });
});

describe("buildSummary — semaine prévue et réalisée", () => {
  it("donne les thèmes du jour et les séances énergétiques de la période, sans texte libre", () => {
    const s = buildSummary(input({
      dayThemes: [
        { date: "2026-10-05", label: "Jambes lourdes", intensity: "hard", dominante: "force" },
        { date: "2026-11-05", label: "Hors période", intensity: null, dominante: null },
      ],
      energyLogs: [{
        energy_session_id: "es1", scheduled_date: "2026-10-06", status: "completed", rpe_score: 7, actual_duration_min: 48, distance_km: 9.2,
        energy_sessions: { name: "VMA 6 × 400", session_kind: "vo2", total_duration_s: 2700, total_distance_m: 5400 },
      }],
    }));
    expect(s.themes_du_jour).toEqual([{ date: "2026-10-05", label: "Jambes lourdes", intensite: "hard", dominante: "force" }]);
    expect(s.seances_energie).toEqual([{
      date: "2026-10-06", energy_session_id: "es1", nom: "VMA 6 × 400", type: "vo2", modality: "course", statut: "faite",
      duree_prevue_min: 45, distance_prevue_km: 5.4, rpe: 7, duree_min: 48, distance_km: 9.2,
    }]);
  });

  it("km prévus : blocs en temps convertis avec leur allure, vélo hors course, total de la période", () => {
    const pace = (sPerKm: number) => ({ kind: "pace", min_s_per_unit: sPerKm, max_s_per_unit: sPerKm, unit: "min_per_km" });
    const log = (id: string, day: string, e: Record<string, unknown>) => ({
      energy_session_id: id, scheduled_date: day, status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null,
      energy_sessions: { name: id, session_kind: "footing", total_duration_s: null, total_distance_m: 300, ...e },
    });
    const s = buildSummary(input({
      paceRefs: { VMA: 18 },
      energyLogs: [
        // 45' à 5:00/km + 3 × 100 m : 9 + 0,3 km (la fiche ne stocke que 300 m).
        log("ef", "2026-10-06", { intervals: [
          { type: "interval", role: "work", duration: { kind: "time", value: 2700 }, target: pace(300), equipment: "course" },
          { type: "group", role: "work", repeat: 3, children: [{ type: "interval", role: "work", duration: { kind: "distance", value: 100 } }] },
        ] }),
        // Vélo : pas de km de course, pas de distance saisie.
        log("velo", "2026-10-07", { session_kind: "vo2", modality: "velo", total_distance_m: 0, intervals: [
          { type: "interval", role: "work", duration: { kind: "time", value: 1800 }, target: { kind: "text", value: "250 W" }, equipment: "velo" },
        ] }),
        // Footing en temps sans allure : estimé à l'allure EF de l'athlète, signalé.
        log("libre", "2026-10-08", { total_distance_m: null, intervals: [
          { type: "interval", role: "work", duration: { kind: "time", value: 1800 }, target: { kind: "text", value: "libre" }, equipment: "course" },
        ] }),
      ],
    }));
    const byId = Object.fromEntries(s.seances_energie.map((x) => [x.energy_session_id, x]));
    expect(byId.ef).toMatchObject({ modality: "course", distance_prevue_km: 9.3 });
    expect(byId.velo).toMatchObject({ modality: "velo", distance_prevue_km: null });
    const est = byId.libre.distance_prevue_estimee_km as number;
    expect(est).toBeGreaterThan(4);
    expect(byId.libre.distance_prevue_km).toBe(est);
    expect(s.km_course_prevus).toEqual({ km: Math.round((9.3 + est) * 10) / 10, dont_estimes_km: est, seances: 2, seances_sans_allure: 0 });
  });

  it("tolère une séance énergétique dont la fiche a disparu", () => {
    const s = buildSummary(input({
      energyLogs: [{ scheduled_date: "2026-10-06", status: "planned", rpe_score: null, actual_duration_min: null, distance_km: null, energy_sessions: null }],
    }));
    expect(s.seances_energie[0]).toMatchObject({ nom: null, statut: "sans_reponse", duree_prevue_min: null });
  });
});

describe("buildSummary — événements", () => {
  it("donne compétitions, tests et événements de vie, sans texte libre de l'athlète", () => {
    const s = buildSummary(input({
      competitions: [
        { id: "c1", date: "2026-10-10", name: "Hyrox Paris", type: "competition", priority: "A", location: "Paris" },
        { id: "c2", date: "2026-12-01", name: "Hyrox Lyon", type: "competition", priority: "B", location: null },
      ],
      tests: [{ id: "t1", date: "2026-10-12", title: "Squat 1RM", type: "musculation", completed: true,
        results_structured: { variables: { "1rm": 140, bidon: "x" }, comment: "genou douloureux" } }],
      lifeEvents: [
        { id: "v1", date_start: "2026-10-20", date_end: "2026-10-22", title: "Partiels", kind: "examen", unavailable: true },
        { date_start: "2026-11-20", date_end: "2026-11-22", title: "Hors période" },
      ],
    }));
    expect(s.evenements.competitions).toEqual([{ id: "c1", date: "2026-10-10", nom: "Hyrox Paris", type: "competition", priorite: "A", lieu: "Paris" }]);
    expect(s.evenements.competitions_a_venir).toEqual([{ id: "c2", date: "2026-12-01", nom: "Hyrox Lyon", type: "competition", priorite: "B" }]);
    expect(s.evenements.tests).toEqual([{ id: "t1", date: "2026-10-12", titre: "Squat 1RM", type: "musculation", fait: true, resultats: { "1rm": 140 } }]);
    expect(s.evenements.vie).toEqual([{ id: "v1", du: "2026-10-20", au: "2026-10-22", titre: "Partiels", type: "examen", indisponible: true }]);
    expect(JSON.stringify(s)).not.toContain("genou douloureux");
  });
});


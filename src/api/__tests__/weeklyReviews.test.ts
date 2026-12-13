import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { energyExtra, getWeekPainReports, getWeekSummary, getWeeklyReview, listReviewsForWeek, saveWeeklyReview, toReview } from "@/api/weeklyReviews";
import type { WeekSummary } from "@/lib/weekly-review";

afterEach(() => setDbForTests(null));

const WEEK = "2026-11-23";
const row = (over: Record<string, unknown> = {}) => ({
  id: "r1", athlete_id: "ath", week_start: WEEK, status: "draft", answers: { feel: { note: 3 } }, auto: null,
  light: null, submitted_at: null, updated_at: "2026-11-29T10:00:00Z", ...over,
});

describe("api/weeklyReviews", () => {
  it("lecture : brouillon et champs inconnus tolérés", async () => {
    const { db } = fakeDb({ weekly_reviews: [row(), row({ id: "r2", athlete_id: "autre" })] });
    setDbForTests(db);
    const r = await getWeeklyReview("ath", WEEK);
    expect(r?.status).toBe("draft");
    expect(r?.answers.feel?.note).toBe(3);
    expect(r?.auto).toBeNull();
    expect(await getWeeklyReview("ath", "2026-11-16")).toBeNull();
    expect(toReview(row({ answers: "x", light: "violet", status: "?" })).answers).toEqual({});
    expect(toReview(row({ light: "violet" })).light).toBeNull();
    expect((await listReviewsForWeek(["ath", "autre"], WEEK)).map((x) => x.id).sort()).toEqual(["r1", "r2"]);
    expect(await listReviewsForWeek([], WEEK)).toEqual([]);
  });

  it("brouillon puis envoi : une seule RPC, bilan et feu seulement à l'envoi", async () => {
    const calls: Record<string, unknown>[] = [];
    const { db } = fakeDb({}, undefined, {
      save_weekly_review: (a) => (calls.push(a), row({ status: a.p_submit ? "submitted" : "draft", answers: a.p_answers, auto: a.p_auto ?? null, light: a.p_light ?? null })),
    });
    setDbForTests(db);
    await saveWeeklyReview(WEEK, { worked: "x" });
    const auto = { sessions: { done: 1, planned: 2 } } as unknown as WeekSummary;
    const sent = await saveWeeklyReview(WEEK, { worked: "x" }, { auto, light: "orange" });
    expect(calls[0]).toEqual({ p_week: WEEK, p_answers: { worked: "x" }, p_submit: false });
    expect(calls[1]).toEqual({ p_week: WEEK, p_answers: { worked: "x" }, p_submit: true, p_auto: auto, p_light: "orange" });
    expect(sent.status).toBe("submitted");
    expect(sent.light).toBe("orange");
  });

  it("refus de la base remonté tel quel", async () => {
    const { db } = fakeDb({}, undefined, {
      save_weekly_review: () => { throw Object.assign(new Error("La weekly review se remplit du dimanche au lundi soir"), { code: "22023" }); },
    });
    setDbForTests(db);
    await expect(saveWeeklyReview(WEEK, {})).rejects.toThrow("dimanche au lundi soir");
  });

  it("bilan de la semaine lu depuis le planning, les séances et le wellness", async () => {
    const { db } = fakeDb({
      workout_logs: [{ id: "w1", athlete_id: "ath", session_id: "s", session_name: "Force A", scheduled_date: WEEK, status: "completed", duration_s: 3600, notes: "Dur", rpe_score: 8 }],
      energy_session_assignments: [], provider_activities: [], activity_plan_links: [], activity_streams: [], activity_zone_summaries: [],
      test_sessions: [], app_data: [],
      wellness_entries: [],
    });
    setDbForTests(db);
    const s = await getWeekSummary("ath", WEEK);
    expect(s.sessions).toEqual({ done: 1, planned: 1 });
    expect(s.durationMin).toBe(60);
    expect(s.hardest).toEqual({ date: WEEK, label: "Force A", rpe: 8, comment: "Dur" });
  });

  it("douleurs de la semaine : wellness, suivis de fin de séance et blessures de l'athlète, rien d'un autre ni hors semaine", async () => {
    const { db } = fakeDb({
      app_data: [],
      wellness_entries: [
        { athlete_id: "ath", day: "2026-11-24", fatigue: 3, archived: false, pain: 5, pain_levels: { genou: 5 } },
        { athlete_id: "ath", day: "2026-11-25", fatigue: 2, archived: false, pain: 0, pain_levels: {} },
        { athlete_id: "autre", day: "2026-11-24", fatigue: 3, archived: false, pain: 8, pain_levels: {} },
      ],
      medical_entries: [
        { id: "m1", athlete_id: "ath", title: "Entorse", zone: "Cheville gauche", date: "2026-11-27", status: "en_cours", pain_level: 6, notes: "Tordue en courant", created_at: "2026-11-27T09:00:00Z" },
        { id: "m2", athlete_id: "autre", title: "Dos", zone: null, date: "2026-11-27", status: "en_cours", pain_level: 6, notes: null, created_at: "2026-11-27T09:00:00Z" },
      ],
      injury_followups: [
        { id: "f1", entry_id: "m0", athlete_id: "ath", day: "2026-11-25", pain_level: 6, note: "Au squat", workout_log_id: "w1", energy_assignment_id: null, created_at: "2026-11-25T18:00:00Z" },
        { id: "f2", entry_id: "m3", athlete_id: "ath", day: "2026-11-30", pain_level: 3, note: null, workout_log_id: "w3", energy_assignment_id: null, created_at: "2026-11-30T18:00:00Z" },
        { id: "f3", entry_id: "m2", athlete_id: "autre", day: "2026-11-25", pain_level: 3, note: null, workout_log_id: "w4", energy_assignment_id: null, created_at: "2026-11-25T18:00:00Z" },
      ],
    });
    setDbForTests(db);
    expect(await getWeekPainReports("ath", WEEK)).toEqual([
      { day: "2026-11-24", source: "wellness", text: "Douleur : genou 5/10", comment: null },
      // Base simulée sans jointure : zone et nom par défaut (en base : zone de la blessure, nom de la séance).
      { day: "2026-11-25", source: "seance", sessionName: "Séance", text: "Douleur 6/10", comment: "Au squat" },
      { day: "2026-11-27", source: "blessure", text: "Entorse · Cheville gauche · 6/10", comment: "Tordue en courant" },
    ]);
  });
});

describe("energyExtra : saisie de l'athlète, jamais le prévu", () => {
  it("durée, distance et sport déclarés", () => {
    expect(energyExtra({ actual_duration_min: 45, distance_km: 9.2, activity_type: "velo", energy_sessions: { modality: "course" } }))
      .toEqual({ durationS: 2700, distanceM: 9200, sport: "velo", notes: null });
  });
  it("sans sport déclaré : spécifique, sinon sport de la séance, sinon course", () => {
    expect(energyExtra({ energy_sessions: { session_kind: "specifique", modality: null } }).sport).toBe("specifique");
    expect(energyExtra({ energy_sessions: { session_kind: "vo2", modality: "rameur" } }).sport).toBe("rameur");
    expect(energyExtra({}).sport).toBe("course");
  });
  it("rien de saisi : rien de compté", () => {
    const e = energyExtra({ actual_duration_min: 0, distance_km: null });
    expect(e.durationS).toBeNull();
    expect(e.distanceM).toBeNull();
  });
});

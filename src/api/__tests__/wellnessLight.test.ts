import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "@shared/__tests__/fakeDb";
import { addDays } from "@shared/domain/dates";
import { setDbForTests } from "@/api/client";
import { brandOf, getSavedWellnessLights, getWellnessLight } from "@/api/wellnessLight";

afterEach(() => setDbForTests(null));

const TODAY = "2026-11-13";
const empty = {
  workout_logs: [], provider_activities: [], activity_plan_links: [], app_data: [], hr_zone_models: [],
  performance_logs: [], hyrox_test_analyses: [], activity_streams: [], activity_laps: [], activity_zone_summaries: [],
  energy_session_assignments: [], exercises: [], provider_dailies: [], wellness_entries: [],
};

const entry = (day: string, over: Record<string, unknown> = {}) => ({
  athlete_id: "ath", day, fatigue: 4, sommeil: 4, stress: 4, energie: 4, doms: 4, bedtime: null, wake: null,
  sleep_hours: null, sleep_interrupted: null, sleep_interrupt_note: null, doms_zones: [], doms_points: [],
  injury_note: null, weight_kg: null, archived: false, envie: 4, pain: 0, sick: false, ...over,
});

describe("getWellnessLight", () => {
  it("export Garmin = Garmin", () => {
    expect(brandOf("garmin_export")).toBe("garmin");
    expect(brandOf("coros")).toBe("coros");
  });

  it("sans montre ni charge, wellness du matin « malade » : rouge", async () => {
    const { db } = fakeDb({ ...empty, wellness_entries: [entry(TODAY, { sick: true })] });
    setDbForTests(db);
    const r = await getWellnessLight("ath", TODAY);
    expect(r?.light).toBe("red");
    expect(r?.brand).toBeNull();
  });

  it("VFC de la montre sous la zone plusieurs jours de suite : rouge, phrase VFC", async () => {
    const dailies = Array.from({ length: 35 }, (_, i) => {
      const day = addDays(TODAY, -34 + i);
      const low = i >= 28;
      return { athlete_id: "ath", day, source: "garmin", hrv_ms: Math.exp(low ? 4.0 : i % 2 ? 4.37 : 4.13), resting_hr: 50 };
    });
    const { db } = fakeDb({ ...empty, provider_dailies: dailies, wellness_entries: [entry(TODAY)] });
    setDbForTests(db);
    const r = await getWellnessLight("ath", TODAY);
    expect(r?.brand).toBe("garmin");
    expect(r?.light).toBe("red");
    expect(r?.sentence).toMatch(/^VFC sous ta zone habituelle depuis \d jours/);
  });

  it("douleur 5/10 deux matins de suite (wellness_entries) : rouge", async () => {
    const { db } = fakeDb({ ...empty, wellness_entries: [entry(addDays(TODAY, -1), { pain: 5 }), entry(TODAY, { pain: 5 })] });
    setDbForTests(db);
    const r = await getWellnessLight("ath", TODAY);
    expect(r?.light).toBe("red");
    expect(r?.morning).toEqual([{ key: "pain", text: "Douleur 5/10 depuis 2 jours", days: 2 }]);
  });

  it("douleur 5/10 ce matin seulement : orange", async () => {
    const { db } = fakeDb({ ...empty, wellness_entries: [entry(addDays(TODAY, -1)), entry(TODAY, { pain: 5 })] });
    setDbForTests(db);
    expect((await getWellnessLight("ath", TODAY))?.light).toBe("orange");
  });

  it("saisie d'avant-hier et rien d'autre : pas de feu", async () => {
    const { db } = fakeDb({ ...empty, wellness_entries: [entry(addDays(TODAY, -2))] });
    setDbForTests(db);
    expect(await getWellnessLight("ath", TODAY)).toBeNull();
  });
});

describe("feux enregistrés", () => {
  it("lit les feux du jour de plusieurs athlètes en une requête, ignore une couleur inconnue", async () => {
    const { db } = fakeDb({
      wellness_lights: [
        { athlete_id: "a1", day: "2026-11-29", light: "orange", sentence: "Douleur 4/10.", version: "t" },
        { athlete_id: "a2", day: "2026-11-29", light: "bleu", sentence: "x", version: "t" },
        { athlete_id: "a1", day: "2026-11-28", light: "red", sentence: "hier", version: "t" },
        { athlete_id: "a3", day: "2026-11-29", light: "green", sentence: "autre coach", version: "t" },
      ],
    });
    setDbForTests(db);
    const out = await getSavedWellnessLights(["a1", "a2"], "2026-11-29");
    expect(out).toEqual({ a1: { light: "orange", sentence: "Douleur 4/10." } });
  });

  it("aucun athlète : aucune requête", async () => {
    expect(await getSavedWellnessLights([], "2026-11-29")).toEqual({});
  });
});

import { describe, expect, it } from "vitest";
import { fakeDb, type Row } from "./fakeDb";
import { readSummaryHealth } from "../coachApiHealth";
import { paceRefsFrom } from "../coachApiPaces";
import { sanitizeTrendStats } from "../aiGuard";
import {
  analysesWithoutWatch, everHadWatch, readWatchEfforts, refsWithoutWatch, trendStatsWithoutWatch,
} from "../watchOrigin";

const A = "a1";
const night = (day: string, sleep_source: string | null): Row => ({
  athlete_id: A, day, fatigue: 3, sommeil: 4, stress: 3, energie: 3, doms: 3,
  bedtime: "23:00:00", wake: "06:30:00", sleep_hours: 7.5, sleep_source, archived: false,
});
const nights = [night("2026-12-01", "watch"), night("2026-12-02", "manual"), night("2026-12-03", null)];
const granted = { user_id: A, purpose: "garmin_sync", granted: true };

const hours = async (tables: Record<string, Row[]>) => {
  const { db } = fakeDb({ wellness_entries: nights, ...tables });
  const { wellness } = await readSummaryHealth(db, A, "2026-12-01", "2026-12-31");
  return Object.values(wellness).map((e) => [e.sleep.hours, e.sleep.bedtime, e.items.sommeil]);
};

describe("sommeil du wellness vers l'IA", () => {
  const bed = { h: 23, m: 0 };
  it("sans montre : la nuit d'origine inconnue sort, jamais celle de la montre", async () => {
    expect(await hours({})).toEqual([[null, null, 4], [7.5, bed, 4], [7.5, bed, 4]]);
  });
  it("avec une montre : seule la nuit déclarée sort, la note de 1 à 5 reste", async () => {
    const only = [[null, null, 4], [7.5, bed, 4], [null, null, 4]];
    expect(await hours({ user_consents: [granted] })).toEqual(only);
    expect(await hours({ provider_connections: [{ athlete_id: A, provider: "coros" }] })).toEqual(only);
  });
  it("montre retirée depuis : l'accord passé compte toujours", async () => {
    const { db } = fakeDb({ user_consents: [granted, { ...granted, granted: false }] });
    expect(await everHadWatch(db, A)).toBe(true);
  });
  it("refus seul, autre finalité ou autre athlète : pas de montre", async () => {
    const { db } = fakeDb({
      user_consents: [{ ...granted, granted: false }, { ...granted, purpose: "ai_programming" }, { ...granted, user_id: "a2" }],
      provider_connections: [{ athlete_id: "a2", provider: "garmin" }],
    });
    expect(await everHadWatch(db, A)).toBe(false);
  });
  it("lecture en échec : lève, rien ne sort", async () => {
    const { db } = fakeDb({}, { table: "user_consents", op: "select" });
    await expect(everHadWatch(db, A)).rejects.toThrow();
  });
});

describe("synthèse IA de l'athlète", () => {
  const stats = sanitizeTrendStats({
    periode_jours: 30, fatigue_moy_1a5: 3, sommeil_score_periode_prec: 70,
    sommeil: { score: 74, heures_moy: 7.3, objectif_h: 8, ecart_coucher_min: 20 },
  });
  it("avec une montre, aucun chiffre de sommeil", () => {
    expect(trendStatsWithoutWatch(stats, true)).toEqual({ ...stats, sommeil: null, sommeil_score_periode_prec: null });
  });
  it("sans montre, inchangée", () => expect(trendStatsWithoutWatch(stats, false)).toEqual(stats));
});

describe("vitesse critique tirée d'un effort de montre", () => {
  const refs = [
    { metric_name: "VMA", value: 18, date: "2026-12-01", notes: null },
    { metric_name: "VC", value: 15, date: "2026-12-10", notes: "profil VC" },
    { metric_name: "Vitesse seuil 1", value: 12, date: "2026-12-10", notes: "profil VC" },
  ];
  const detected = { id: "r1", athlete_id: A, notes: "Effort détecté automatiquement dans la séance « Footing », validé par le coach." };
  const read = (tables: Record<string, Row[]>, used: Row[]) =>
    readWatchEfforts(fakeDb(tables, undefined, { _cs_efforts: () => used }).db, A);

  it("effort de montre utilisé : VC et seuil 1 ne sortent pas, la VMA reste", async () => {
    const w = await read({ athlete_test_results: [detected] }, [{ result_id: "r1", used: true }]);
    expect(paceRefsFrom(refsWithoutWatch(refs, w), [], "2026-12-22")).toEqual({ VMA: 18 });
  });
  it("note modifiée par le coach : la décision suffit", async () => {
    const w = await read(
      { athlete_test_results: [{ ...detected, notes: "ok" }], cs_effort_decisions: [{ athlete_id: A, decision: "counted", result_id: "r1" }] },
      [{ result_id: "r1", used: true }],
    );
    expect(w.usedInProfile).toBe(true);
  });
  it("effort de montre écarté du calcul, ou VC saisie par le coach : la VC sort", async () => {
    const unused = await read({ athlete_test_results: [detected] }, [{ result_id: "r1", used: false }, { result_id: "r2", used: true }]);
    expect(refsWithoutWatch(refs, unused)).toHaveLength(3);
    const used = await read({ athlete_test_results: [detected] }, [{ result_id: "r1", used: true }]);
    expect(refsWithoutWatch([{ metric_name: "VC", value: 15, date: "2026-12-10", notes: null }], used)).toHaveLength(1);
  });
  it("analyse de tests appuyée sur un effort de montre : écartée", async () => {
    const w = await read({ athlete_test_results: [detected] }, []);
    expect(analysesWithoutWatch([{ source_result_ids: ["r1", "r3"] }, { source_result_ids: ["r3"] }], w)).toEqual([{ source_result_ids: ["r3"] }]);
  });
});

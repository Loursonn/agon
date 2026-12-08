import { describe, expect, it } from "vitest";
import { buildPlannedVsDone } from "@/lib/plannedVsDone";
import { findPlanned, linkCandidates, planLinkIndex, retoursWatchRun, runMatchOfPlanned, weekOf } from "@/lib/manualPlanLink";
import type { RunMatch } from "@/lib/watchRunMatching";

const act = (id: string, date: string, hour: string, extra: Record<string, unknown> = {}) => ({
  id, date, startedAt: `${date}T${hour}:00Z`, source: "garmin", sport: "running", distanceM: 8000, durationS: 2400,
  deviceName: "Forerunner 265", ...extra,
});

// Semaine du lundi 30/11 au dimanche 6/12.
const week = buildPlannedVsDone({
  from: "2026-11-30",
  to: "2026-12-06",
  planned: [
    { kind: "energy", id: "seuil", date: "2026-12-02", label: "Seuil", status: "planned" },
    { kind: "energy", id: "footing", date: "2026-12-03", label: "Footing", status: "planned" },
    { kind: "workout", id: "muscu", date: "2026-12-04", label: "Muscu A", status: "planned" },
    { kind: "energy", id: "vma", date: "2026-12-05", label: "VMA", status: "planned" },
  ],
  activities: [
    act("lundi", "2026-11-30", "07:00"),
    act("mercredi", "2026-12-02", "18:00"),
    act("jeudi", "2026-12-03", "07:00"),
    act("confirmee", "2026-12-05", "09:00"),
    act("refusee", "2026-12-03", "12:00"),
  ],
  links: [
    { id: "l1", activityId: "jeudi", plannedKind: "energy", plannedId: "footing", status: "auto" },
    { id: "l2", activityId: "confirmee", plannedKind: "energy", plannedId: "vma", status: "confirmed" },
    { id: "l3", activityId: "refusee", plannedKind: "energy", plannedId: "seuil", status: "rejected" },
  ],
  zoneSummaries: [],
});

describe("weekOf", () => {
  it("lundi → dimanche, quel que soit le jour", () => {
    expect(weekOf("2026-12-02")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(weekOf("2026-12-06")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
    expect(weekOf("2026-11-30")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });
});

describe("linkCandidates", () => {
  it("libres + proposées ailleurs, jamais une confirmée ailleurs ; jour de la séance d'abord", () => {
    const c = linkCandidates(week, "energy", "seuil");
    expect(c.map((x) => x.activity.id)).toEqual(["mercredi", "jeudi", "refusee", "lundi"]);
    expect(c.find((x) => x.activity.id === "jeudi")?.proposedFor).toEqual({ kind: "energy", id: "footing", label: "Footing" });
    expect(c.some((x) => x.activity.id === "confirmee")).toBe(false);
  });

  it("la séance elle-même n'apparaît pas comme « proposée pour »", () => {
    const c = linkCandidates(week, "energy", "footing");
    expect(c.some((x) => x.activity.id === "jeudi")).toBe(false);
  });

  it("muscu : mêmes activités proposées", () => {
    expect(linkCandidates(week, "workout", "muscu").length).toBe(4);
  });
});

describe("refus conservés", () => {
  it("la séance garde les activités refusées", () => {
    expect(findPlanned(week, "energy", "seuil")?.rejectedActivityIds).toEqual(["refusee"]);
    expect(findPlanned(week, "energy", "footing")?.rejectedActivityIds).toBeUndefined();
  });
});

describe("retoursWatchRun", () => {
  const index = planLinkIndex(week);
  const client = (plannedId: string, activityId: string): RunMatch => ({
    plannedId, plannedLabel: "", activityId, activitySource: "garmin", activityDevice: null, date: "2026-12-02",
    watchKm: 8, watchDurationS: 2400, countedKm: 8, countedSource: "watch",
  });

  it("le lien en base l'emporte (Garmin + modèle gardés)", () => {
    const r = retoursWatchRun("energy", "vma", null, index);
    expect(r).toMatchObject({ activityId: "confirmee", activitySource: "garmin", activityDevice: "Forerunner 265", watchKm: 8 });
  });

  it("rapprochement du navigateur gardé s'il ne contredit pas la base", () => {
    expect(retoursWatchRun("energy", "seuil", client("seuil", "mercredi"), index)?.activityId).toBe("mercredi");
  });

  it("annulé si le couple est refusé ou si l'activité est liée ailleurs", () => {
    expect(retoursWatchRun("energy", "seuil", client("seuil", "refusee"), index)).toBeNull();
    expect(retoursWatchRun("energy", "seuil", client("seuil", "jeudi"), index)).toBeNull();
  });

  it("sans planning chargé : rien ne change", () => {
    const m = client("seuil", "refusee");
    expect(retoursWatchRun("energy", "seuil", m, null)).toBe(m);
  });

  it("muscu liée = sortie rattachée, sans km d'activité absente", () => {
    expect(retoursWatchRun("workout", "muscu", null, index)).toBeNull();
    const p = findPlanned(week, "energy", "footing")!;
    expect(runMatchOfPlanned({ ...p, activity: { ...p.activity!, distanceM: null } })?.watchKm).toBeNull();
  });
});

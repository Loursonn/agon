import { describe, expect, it } from "vitest";
import {
  attendanceOf,
  attendanceText,
  energyFacts,
  eventFacts,
  excuseFinder,
  judge,
  sessionVerdict,
  setUnits,
  workoutFacts,
  type SessionFacts,
  type StateContext,
  type WorkoutRow,
} from "../domain/sessionState.ts";

/** Mercredi 16/12/2026 ; la période va du lundi 7 au dimanche 20. */
const TODAY = "2026-12-16";
const ctx: StateContext = { today: TODAY };
const FROM = "2026-12-07";
const TO = "2026-12-20";

const row = (scheduled_date: string, extra: Partial<WorkoutRow> = {}): WorkoutRow => ({
  scheduled_date,
  status: "planned",
  sets_done: 0,
  sets_total: 0,
  has_entries: false,
  ...extra,
});
const verdict = (f: SessionFacts, c: StateContext = ctx) => sessionVerdict(f, c);
const count = (facts: SessionFacts[], c: StateContext = ctx) => attendanceOf(judge(facts, c), FROM, TO);

describe("les huit cas du chantier P45", () => {
  it("déplacée puis faite : une seule fois, à la nouvelle date", () => {
    // Le coach déplace : l'ancienne place reste « skipped » avec `moved_to`.
    const facts = [
      workoutFacts(row("2026-12-07", { status: "skipped", cancel_kind: "coach", moved_to: "2026-12-09" })),
      workoutFacts(row("2026-12-09", { status: "completed", original_scheduled_date: "2026-12-07" })),
    ];
    expect(verdict(facts[1])).toMatchObject({ state: "done", moved: true, due: true, done: true });
    expect(verdict(facts[0])).toMatchObject({ state: "removed", counted: false });
    expect(count(facts)).toMatchObject({ done: 1, due: 1, pct: 100 });
  });

  it("déplacée puis manquée", () => {
    const facts = [workoutFacts(row("2026-12-09", { status: "missed", original_scheduled_date: "2026-12-07" }))];
    expect(verdict(facts[0])).toMatchObject({ state: "missed", moved: true, due: true, done: false });
    expect(count(facts)).toMatchObject({ done: 0, due: 1, missed: 1, pct: 0 });
  });

  it("notée sans être validée : faite", () => {
    expect(verdict(workoutFacts(row("2026-12-09", { rpe_score: 7 })))).toMatchObject({ state: "done", due: true, done: true });
    expect(verdict(energyFacts({ scheduled_date: "2026-12-09", status: "planned", rpe_score: 5 }))).toMatchObject({ state: "done" });
    // Aujourd'hui : due dès qu'elle est faite.
    expect(verdict(workoutFacts(row(TODAY, { rpe_score: 6 })))).toMatchObject({ due: true, done: true });
  });

  it("faite en partie : sous 80 % des séries, comptée faite et montrée à part", () => {
    const facts = [workoutFacts(row("2026-12-09", { status: "completed", sets_done: 7, sets_total: 10, has_entries: true }))];
    expect(verdict(facts[0])).toMatchObject({ state: "partial", due: true, done: true });
    expect(count(facts)).toMatchObject({ done: 1, due: 1, partial: 1 });
    expect(verdict(workoutFacts(row("2026-12-09", { status: "completed", sets_done: 8, sets_total: 10 })))).toMatchObject({ state: "done" });
    // Validée sans rien cocher : la part n'est pas mesurable, la séance est faite.
    expect(verdict(workoutFacts(row("2026-12-09", { status: "completed", sets_done: 0, sets_total: 10 })))).toMatchObject({ state: "done" });
  });

  it("retirée par le coach : non due", () => {
    const facts = [
      workoutFacts(row("2026-12-09", { status: "skipped", cancel_kind: "coach" })),
      // Ancienne ligne sans auteur connu : traitée pareil.
      workoutFacts(row("2026-12-10", { status: "skipped" })),
    ];
    for (const f of facts) expect(verdict(f)).toMatchObject({ state: "removed", due: false, counted: false });
    expect(count(facts)).toMatchObject({ done: 0, due: 0, pct: null });
    expect(attendanceText(count(facts))).toBe("—");
  });

  it("annulée pour maladie : non due ; sans excuse : due", () => {
    const cancelled = (date: string, cancel_reason: string | null = null) =>
      workoutFacts(row(date, { status: "skipped", cancel_kind: "athlete", cancel_reason }));
    expect(verdict(cancelled("2026-12-09", "maladie"))).toMatchObject({ state: "cancelled", due: false, excused: true });
    expect(verdict(cancelled("2026-12-09", "imprevu"))).toMatchObject({ state: "cancelled", due: true, excused: false });
    // Aujourd'hui : pas encore due.
    expect(verdict(cancelled(TODAY))).toMatchObject({ due: false });

    const excused = excuseFinder({
      wellness: [{ day: "2026-12-08", sick: true }, { day: "2026-12-09", pain: 3 }, { day: "2026-12-10", pain: 4 }],
      injuries: [{ kind: "blessure", status: "en_cours", date: "2026-12-14" }],
      events: [{ date_start: "2026-12-11", date_end: "2026-12-12", unavailable: true }, { date_start: "2026-12-13", date_end: "2026-12-13", unavailable: false }],
    });
    expect(["08", "09", "10", "11", "13", "15"].map((d) => excused(`2026-12-${d}`))).toEqual([true, false, true, true, false, true]);
    expect(verdict(cancelled("2026-12-10"), { today: TODAY, excused })).toMatchObject({ due: false, excused: true });
    expect(count([cancelled("2026-12-09"), cancelled("2026-12-08")], { today: TODAY, excused }))
      .toMatchObject({ done: 0, due: 1, cancelled: 1 });
  });

  it("arrivée en milieu de semaine : rien avant le début du coaching", () => {
    const facts = [
      workoutFacts(row("2026-12-07", { status: "missed" })),
      workoutFacts(row("2026-12-09", { status: "completed" })),
      workoutFacts(row("2026-12-11", { status: "completed" })),
    ];
    const c = { today: TODAY, coachingStart: "2026-12-09" };
    expect(verdict(facts[0], c)).toMatchObject({ beforeStart: true, counted: false });
    expect(count(facts, c)).toMatchObject({ done: 2, due: 2, pct: 100 });
  });

  it("faite seulement sur la montre : à confirmer en endurance, ignorée en muscu", () => {
    const energy = energyFacts({ scheduled_date: "2026-12-09", status: "missed" }, true);
    expect(verdict(energy)).toMatchObject({ state: "to_confirm", due: true, done: false });
    const muscu = { ...workoutFacts(row("2026-12-09", { status: "missed" })), watch: true };
    expect(verdict(muscu)).toMatchObject({ state: "missed", done: false });
    // La montre ne change aucun compte.
    const blind = energyFacts({ scheduled_date: "2026-12-09", status: "missed" }, false);
    expect(count([energy])).toMatchObject({ done: 0, due: 1, toConfirm: 1 });
    expect(count([blind])).toMatchObject({ done: 0, due: 1, missed: 1 });
  });
});

describe("autres règles", () => {
  it("à faire : aujourd'hui et à venir, jamais dues ; aucune séance passée en « à faire »", () => {
    for (const d of [TODAY, "2026-12-18"]) {
      expect(verdict(workoutFacts(row(d)))).toMatchObject({ state: "todo", due: false });
    }
    // Statut « planned » resté en base (endurance, séance ancienne) : jamais « à faire ».
    expect(verdict(energyFacts({ scheduled_date: "2026-10-01", status: "planned" })).state).toBe("missed");
    expect(verdict(workoutFacts(row("2026-10-01"))).state).toBe("missed");
  });

  it("muscu commencée jamais validée : 80 % et plus faite, sinon à confirmer", () => {
    const started = (sets_done: number) => verdict(workoutFacts(row("2026-12-09", { sets_done, sets_total: 10, has_entries: true })));
    expect(started(8)).toMatchObject({ state: "done", done: true });
    expect(started(5)).toMatchObject({ state: "to_confirm", due: true, done: false });
    // Aujourd'hui, en cours de saisie : pas encore due.
    expect(verdict(workoutFacts(row(TODAY, { sets_done: 9, sets_total: 10 })))).toMatchObject({ state: "todo" });
  });

  it("ancienne clôture automatique d'une séance à peine commencée : à confirmer", () => {
    const auto = (sets_done: number, rpe_score: number | null = null) =>
      verdict(workoutFacts(row("2026-12-09", { status: "completed", validation_source: "auto", sets_done, sets_total: 10, has_entries: true, rpe_score })));
    expect(auto(3)).toMatchObject({ state: "to_confirm", done: false });
    expect(auto(9)).toMatchObject({ state: "done" });
    expect(auto(3, 6)).toMatchObject({ state: "partial", done: true });
  });

  it("séance ajoutée par l'athlète : en plus, hors calcul", () => {
    const facts = [workoutFacts(row("2026-12-09", { status: "completed", added_by_athlete: true }))];
    expect(count(facts)).toMatchObject({ done: 0, due: 0, extra: 1 });
  });

  it("tests et compétitions sur leur propre ligne", () => {
    const a = count([eventFacts("test", "2026-12-09", true), eventFacts("competition", "2026-12-12", false), eventFacts("test", "2026-12-18", false)]);
    expect(a).toMatchObject({ done: 0, due: 0, tests: { done: 1, due: 1 }, competitions: { done: 0, due: 1 } });
  });

  it("repoussée après la période : signalée à part", () => {
    const facts = [workoutFacts(row("2026-12-22", { original_scheduled_date: "2026-12-18" }))];
    expect(count(facts)).toMatchObject({ due: 0, postponed: 1 });
  });

  it("séries lues dans la saisie quand les colonnes manquent", () => {
    const mods = {
      sessionSets: {
        a: [{ done: true, kg: 40 }, { done: false }, { done: true, skipped: true }],
        "ajout-1": [{ done: true, reps: 5 }],
      },
    };
    expect(setUnits(mods)).toEqual({ done: 1, total: 3, started: true });
    expect(workoutFacts({ scheduled_date: "2026-12-09", status: "planned", athlete_modifications: mods }))
      .toMatchObject({ unitsDone: 1, unitsTotal: 3, started: true });
  });

  it("blocs d'endurance : total tiré de la séance, répétitions comprises", () => {
    const energy_sessions = { intervals: [{ type: "group", repeat: 4, children: [{ type: "interval", role: "work", id: "w" }] }] };
    const f = energyFacts({
      scheduled_date: "2026-12-09", status: "completed", energy_sessions,
      block_logs: { "w__r0": { done: true }, "w__r1": { done: true } },
    });
    expect(f).toMatchObject({ unitsDone: 2, unitsTotal: 4 });
    expect(verdict(f).state).toBe("partial");
    // Séance spécifique : identifiants propres, seuls les blocs saisis comptent.
    const specific = energyFacts({ scheduled_date: "2026-12-09", status: "completed", energy_sessions, block_logs: { x: { done: true } } });
    expect(verdict(specific).state).toBe("done");
  });
});

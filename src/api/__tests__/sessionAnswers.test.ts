import { afterEach, describe, expect, it } from "vitest";
import { fakeDb } from "../../../supabase/functions/_shared/__tests__/fakeDb";
import { setDbForTests } from "@/api/client";
import { answerSession, movedMeansDone, weekAnswerOf, withAnswer, type WeekSession } from "@/api/sessionAnswers";
import type { SessionFacts, SessionVerdict } from "@shared/domain/sessionState";

afterEach(() => setDbForTests(null));

const facts = (o: Partial<SessionFacts> = {}) => ({ date: "2026-12-16", rpe: null, validation: null, cancelReason: null, ...o }) as unknown as SessionFacts;
const verdict = (state: string, counted = true) => ({ state, counted }) as unknown as SessionVerdict;
const s: WeekSession = { id: "w1", kind: "workout", specific: false, name: "Force", date: "2026-12-16", answer: null, reason: null };

describe("séances à demander", () => {
  it("manquée ou à confirmer : demandée ; hors du compte : jamais", () => {
    expect(weekAnswerOf(facts(), verdict("missed"))).toEqual({ listed: true, answer: null });
    expect(weekAnswerOf(facts(), verdict("to_confirm"))).toEqual({ listed: true, answer: null });
    expect(weekAnswerOf(facts(), verdict("missed", false)).listed).toBe(false);
  });
  it("déjà répondue ici : reste affichée ; faite et notée par le parcours normal : non", () => {
    expect(weekAnswerOf(facts({ cancelReason: "temps" }), verdict("cancelled"))).toEqual({ listed: true, answer: "missed" });
    expect(weekAnswerOf(facts({ validation: "review" }), verdict("done"))).toEqual({ listed: true, answer: "done" });
    expect(weekAnswerOf(facts({ rpe: 7 }), verdict("done")).listed).toBe(false);
  });
});

describe("réponse affichée", () => {
  it("« Changer » efface tout ; la raison ne reste qu'avec « Pas faite »", () => {
    const missed = withAnswer(s, { answer: "missed", reason: "fatigue" });
    expect(missed).toMatchObject({ answer: "missed", reason: "fatigue", date: "2026-12-16" });
    expect(withAnswer(missed, { answer: "done" })).toMatchObject({ answer: "done", reason: null });
    expect(withAnswer(missed, { answer: "undo" })).toMatchObject({ answer: null, reason: null, movedTo: null });
  });
  it("déplacée : même semaine = faite, lundi suivant = à faire", () => {
    expect(movedMeansDone("2026-12-16", "2026-12-20")).toBe(true);
    expect(movedMeansDone("2026-12-16", "2026-12-21")).toBe(false);
  });
});

describe("answerSession", () => {
  it("un seul appel, tout dedans", async () => {
    const calls: unknown[] = [];
    const { db } = fakeDb({}, undefined, { answer_session: (a) => { calls.push(a); return { id: a.p_id, status: "skipped", date: "2026-12-16" }; } });
    setDbForTests(db);
    expect(await answerSession({ id: "w1", kind: "workout", answer: "missed", from: "2026-12-16", reason: "fatigue" })).toEqual({ id: "w1", status: "skipped", date: "2026-12-16" });
    expect(calls).toEqual([{ p_kind: "workout", p_id: "w1", p_answer: "missed", p_from: "2026-12-16", p_reason: "fatigue", p_date: null }]);
  });
  it("sans réponse du serveur : erreur, pas de faux succès", async () => {
    setDbForTests(fakeDb({}).db);
    await expect(answerSession({ id: "w1", kind: "energy", answer: "done", from: "2026-12-16" })).rejects.toThrow(/Réponse non enregistrée/);
  });
});

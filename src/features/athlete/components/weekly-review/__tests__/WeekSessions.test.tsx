// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { WeekSessions } from "../WeekSessions";
import type { WeekSession } from "@/api/sessionAnswers";

// Semaine du lundi 14 au dimanche 20 décembre 2026, bilan ouvert le dimanche.
const s = (o: Partial<WeekSession> = {}): WeekSession => ({ id: "w1", kind: "workout", specific: false, name: "Force", date: "2026-12-16", answer: null, reason: null, ...o });
const show = (sessions: WeekSession[], answer = vi.fn(), today = "2026-12-20") => {
  render(<WeekSessions week="2026-12-14" today={today} sessions={sessions} unanswered={sessions.filter((x) => !x.answer).length} answer={answer} pendingId={null} />);
  return answer;
};
const day = (label: string, i: number) => within(screen.getByText(label).parentElement!).getAllByRole("button")[i] as HTMLButtonElement;

describe("Ta semaine : séances sans réponse", () => {
  it("rien à demander : rien à l'écran", () => {
    show([]);
    expect(screen.queryByText(/réponse/)).toBeNull();
  });
  it("« Faite » : un seul geste", () => {
    const answer = show([s()]);
    fireEvent.click(screen.getByRole("button", { name: "Faite" }));
    expect(answer).toHaveBeenCalledWith(expect.objectContaining({ id: "w1" }), { answer: "done" });
  });
  it("« Pas faite » : la raison envoie la réponse", () => {
    const answer = show([s()]);
    fireEvent.click(screen.getByRole("button", { name: "Pas faite" }));
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Fatigue" }));
    expect(answer).toHaveBeenCalledWith(expect.anything(), { answer: "missed", reason: "fatigue" });
  });
  it("« Déplacée » : jour passé de la semaine = faite, jour de la suivante = à faire, jour prévu refusé", () => {
    const answer = show([s()]);
    fireEvent.click(screen.getByRole("button", { name: "Déplacée" }));
    expect(day("Cette semaine : je l'ai faite le", 2).disabled).toBe(true);
    fireEvent.click(day("Cette semaine : je l'ai faite le", 4));
    fireEvent.click(screen.getByRole("button", { name: /^Faite le/ }));
    expect(answer).toHaveBeenLastCalledWith(expect.anything(), { answer: "moved", date: "2026-12-18" });
    fireEvent.click(day("Semaine prochaine : je la ferai le", 1));
    fireEvent.click(screen.getByRole("button", { name: /^Déplacer au/ }));
    expect(answer).toHaveBeenLastCalledWith(expect.anything(), { answer: "moved", date: "2026-12-22" });
  });
  it("séance répondue : repliée, « Changer » rouvre", () => {
    const answer = show([s({ answer: "missed", reason: "fatigue" })]);
    expect(screen.getByText("Pas faite · Fatigue")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Changer la réponse : Force" }));
    expect(answer).toHaveBeenCalledWith(expect.anything(), { answer: "undo" });
  });
});

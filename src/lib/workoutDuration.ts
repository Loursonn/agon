/**
 * Durée d'une séance de muscu, proposée à la fin d'après l'heure de départ et
 * corrigée par l'athlète. Une séance reprise plus tard ou laissée ouverte n'a
 * pas de durée proposée : on la demande, jamais une durée absurde en silence.
 */
import { localIsoDay } from "@shared/domain/dates";

/** `activeWorkoutSession` (stockage du téléphone). */
export interface ActiveWorkout {
  id: string;
  name?: string;
  startedAt: number;
  /** Dernière saisie. */
  lastActivityAt?: number;
  /** Reprise après une longue pause. */
  resumed?: boolean;
  /** Démarrée ailleurs ou plus tôt : l'heure de départ n'est pas la vraie. */
  unsureStart?: boolean;
}

/** Clé du téléphone : séance de muscu en cours (minuteur, « Revenir à la séance »). */
export const ACTIVE_WORKOUT_KEY = "activeWorkoutSession";

export function readActiveWorkout(id: string | undefined): ActiveWorkout | null {
  try {
    const a = JSON.parse(localStorage.getItem(ACTIVE_WORKOUT_KEY) ?? "null") as ActiveWorkout | null;
    return a && a.id === id && a.startedAt ? a : null;
  } catch {
    return null;
  }
}

export function writeActiveWorkout(a: ActiveWorkout): void {
  try { localStorage.setItem(ACTIVE_WORKOUT_KEY, JSON.stringify(a)); } catch { /* stockage bloqué : durée demandée à la fin */ }
}

const MIN = 60_000;
/** Sans saisie pendant plus longtemps, la séance est considérée quittée. */
export const GAP_MS = 60 * MIN;
export const LONG_MS = 180 * MIN;
export const SHORT_MS = 5 * MIN;
export const MAX_MINUTES = 720;

export type DurationReason = "ok" | "resumed" | "open" | "long" | "short" | "unknown";
export interface DurationProposal { minutes: number | null; reason: DurationReason; startedAt: number | null; endedAt: number }

/** Note une saisie ; une pause de plus d'une heure marque la séance « reprise ». */
export function touchActive(a: ActiveWorkout, now: number): ActiveWorkout {
  const gap = now - (a.lastActivityAt ?? a.startedAt) > GAP_MS;
  return { ...a, lastActivityAt: now, ...(gap ? { resumed: true } : {}) };
}

export function proposeDuration(a: ActiveWorkout | null, now: number): DurationProposal {
  if (!a || a.unsureStart || !Number.isFinite(a.startedAt)) return { minutes: null, reason: "unknown", startedAt: null, endedAt: now };
  const base = { startedAt: a.startedAt, endedAt: now };
  if (a.resumed) return { ...base, minutes: null, reason: "resumed" };
  if (now - (a.lastActivityAt ?? a.startedAt) > GAP_MS) return { ...base, minutes: null, reason: "open" };
  const ms = now - a.startedAt;
  if (ms > LONG_MS) return { ...base, minutes: null, reason: "long" };
  if (ms < SHORT_MS) return { ...base, minutes: null, reason: "short" };
  return { ...base, minutes: Math.round(ms / MIN), reason: "ok" };
}

const clock = (t: number) => {
  const d = new Date(t);
  return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, "0")}`;
};
function dayWord(t: number, now: number): string {
  const days = Math.round((Date.parse(localIsoDay(new Date(now))) - Date.parse(localIsoDay(new Date(t)))) / 86_400_000);
  if (days <= 0) return "";
  return days === 1 ? "hier " : `il y a ${days} jours `;
}

/** Texte sous la durée : d'où elle vient, ou pourquoi on la demande. */
export function durationHint(p: DurationProposal): string {
  const ask = "Indique la durée si tu la connais, sinon laisse vide.";
  if (p.startedAt == null || p.reason === "unknown") return `Heure de départ inconnue. ${ask}`;
  const from = `${dayWord(p.startedAt, p.endedAt)}à ${clock(p.startedAt)}`;
  switch (p.reason) {
    case "ok": return `De ${clock(p.startedAt)} à ${clock(p.endedAt)}. Corrige si besoin.`;
    case "resumed": return `Séance commencée ${from} et reprise plus tard. ${ask}`;
    case "open":
    case "long": return `Séance ouverte depuis ${from.replace(/^à /, "")}. ${ask}`;
    case "short": return `Séance ouverte il y a moins de 5 min. ${ask}`;
  }
}

/** Minutes saisies → secondes ; vide ou hors bornes → `null` (jamais 0). */
export function durationSeconds(raw: string): number | null {
  const m = raw.trim() === "" ? NaN : Number(raw);
  return Number.isInteger(m) && m >= 1 && m <= MAX_MINUTES ? m * 60 : null;
}

export function stepDuration(raw: string, delta: number): string {
  const cur = Number(raw) || 0;
  return String(Math.min(MAX_MINUTES, Math.max(1, cur + delta)));
}

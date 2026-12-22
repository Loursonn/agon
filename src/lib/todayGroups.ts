/**
 * Accueil coach › « Aujourd'hui » : TOUS les athlètes suivis, chacun une seule
 * fois, rangé dans son groupe le plus urgent. Un athlète qui a plusieurs motifs
 * (feu orange ET séance manquée) les garde tous (`reasons`).
 */
export type TodayGroupKey = "injury" | "alert" | "todo" | "noWellness" | "ok";

export const TODAY_GROUP_LABEL: Record<TodayGroupKey, string> = {
  injury: "Blessé / malade",
  alert: "Alerte wellness",
  todo: "À traiter",
  noWellness: "Wellness non rempli",
  ok: "Rien à signaler",
};

/** Du plus urgent au moins urgent. */
export const TODAY_GROUP_ORDER: readonly TodayGroupKey[] = ["injury", "alert", "todo", "noWellness", "ok"];

export type TodayReason =
  | { kind: "injury"; day: string; note: string }
  | { kind: "alert"; level: "alerte" | "vigilance"; light: "green" | "orange" | "red" | null; text: string }
  | { kind: "missed"; sessionName: string | null; date: string; state?: string }
  | { kind: "unfinished"; id: string; sessionName: string; scheduledDate: string; loggedSets: number };

export interface TodaySignals {
  injuries: ReadonlyArray<{ athleteId: string; day: string; note: string }>;
  alerts: ReadonlyArray<{ athleteId: string; level: "alerte" | "vigilance"; light: "green" | "orange" | "red" | null; text: string }>;
  missed: ReadonlyArray<{ athleteId: string; sessionName: string | null; date: string; state?: string }>;
  unfinished: ReadonlyArray<{ id: string; athleteId: string; sessionName: string; scheduledDate: string; loggedSets: number }>;
}

export interface TodayGroup<T> {
  key: TodayGroupKey;
  rows: Array<{ athlete: T; reasons: TodayReason[] }>;
}

function groupOf(reasons: TodayReason[], hasWellness: boolean): TodayGroupKey {
  const has = (k: TodayReason["kind"]) => reasons.some((r) => r.kind === k);
  if (has("injury")) return "injury";
  if (has("alert")) return "alert";
  if (has("missed") || has("unfinished")) return "todo";
  return hasWellness ? "ok" : "noWellness";
}

/** Groupes non vides, dans l'ordre d'urgence ; alertes rouges avant orange, sinon ordre alphabétique. */
export function groupTodayAthletes<T extends { athleteId: string; athleteName: string | null; hasWellness: boolean }>(
  athletes: readonly T[],
  s: TodaySignals,
): TodayGroup<T>[] {
  const byKey = new Map<TodayGroupKey, TodayGroup<T>["rows"]>();
  for (const athlete of athletes) {
    const mine = <R extends { athleteId: string }>(list: readonly R[]) => list.filter((x) => x.athleteId === athlete.athleteId);
    const reasons: TodayReason[] = [
      ...mine(s.injuries).map((x) => ({ kind: "injury" as const, day: x.day, note: x.note })),
      ...mine(s.alerts).map((x) => ({ kind: "alert" as const, level: x.level, light: x.light, text: x.text })),
      ...mine(s.missed).map((x) => ({ kind: "missed" as const, sessionName: x.sessionName, date: x.date, state: x.state })),
      ...mine(s.unfinished).map((x) => ({ kind: "unfinished" as const, id: x.id, sessionName: x.sessionName, scheduledDate: x.scheduledDate, loggedSets: x.loggedSets })),
    ];
    const key = groupOf(reasons, athlete.hasWellness);
    byKey.set(key, [...(byKey.get(key) ?? []), { athlete, reasons }]);
  }
  const red = (r: { reasons: TodayReason[] }) => (r.reasons.some((x) => x.kind === "alert" && x.level === "alerte") ? 0 : 1);
  return TODAY_GROUP_ORDER.filter((k) => byKey.has(k)).map((key) => ({
    key,
    rows: byKey.get(key)!.sort((a, b) => red(a) - red(b) || (a.athlete.athleteName ?? "").localeCompare(b.athlete.athleteName ?? "", "fr")),
  }));
}

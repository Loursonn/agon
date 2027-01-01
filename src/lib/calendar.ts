import type { ExistingEvent } from "@/api/calendar";

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Athlètes dont le prénom est écrit dans le titre. Une piste pour le coach, jamais un choix fait pour lui. */
export function namesInTitle<T extends { firstName: string }>(title: string, athletes: T[]): T[] {
  const words = new Set(plain(title).split(/[^\p{L}\p{N}-]+/u));
  return athletes.filter((a) => a.firstName.trim() !== "" && words.has(plain(a.firstName.trim())));
}

/** Événements qui ressemblent à un rendez-vous d'athlète, puis les autres. */
export function splitExisting(events: ExistingEvent[], athletes: { firstName: string }[]): { likely: ExistingEvent[]; others: ExistingEvent[] } {
  const likely = events.filter((e) => namesInTitle(e.title, athletes).length > 0);
  return { likely, others: events.filter((e) => !likely.includes(e)) };
}

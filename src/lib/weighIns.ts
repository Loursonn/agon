import { normalizeDayKey } from "@/lib/date";

export interface WeighIn { date: string; kg: number }

/** Pesées du journal, plus récente d'abord (clés « 20261018 » ou « 2026-10-18 » → ISO). */
export function listWeighIns(log: Record<string, unknown> | null | undefined): WeighIn[] {
  return Object.entries(log ?? {})
    .filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0)
    .map(([k, kg]) => ({ date: normalizeDayKey(k), kg }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

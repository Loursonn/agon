import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCycleTree } from "@/api/cycles";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { periodDays, type SantePeriod } from "@/lib/santePeriod";

/** Début d'un cycle dans la période : trait vertical et nom sur les graphiques. */
export interface RangeMark { day: IsoDay; label: string }

/** Période affichée : nombre de jours jusqu'à `end` (aujourd'hui par défaut), libellé, débuts de cycle. */
export interface SanteRange { days: number; label: string; marks: RangeMark[]; end?: IsoDay }

export const SanteRangeContext = createContext<SanteRange | null>(null);

export function useSanteRange(period: SantePeriod): SanteRange {
  const ctx = useContext(SanteRangeContext);
  if (period === "cycle" && ctx) return ctx;
  const days = periodDays(period);
  return { days, label: period === "90" ? "3 mois" : period === "day" ? "jour" : `${days} j`, marks: [] };
}

export type CycleLevel = "macro" | "meso" | "cycle";
export const CYCLE_LEVEL_NAME: Record<CycleLevel, [string, string]> = { macro: ["macrocycle", "macrocycles"], meso: ["mésocycle", "mésocycles"], cycle: ["cycle", "cycles"] };

const dayDiff = (a: IsoDay, b: IsoDay) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/** Un cycle proposé dans le menu « Cycle » de Santé › Chronique. */
export interface CycleChoice { id: string; name: string; start: IsoDay; end: IsoDay; status: "current" | "past" }

const cyclesQuery = (athleteId: string) => ({
  queryKey: ["sante-cycles", athleteId],
  queryFn: () => getCycleTree(athleteId, { withMicrocycles: false }),
  enabled: !!athleteId,
  staleTime: 5 * 60_000,
});

/** Cycles commencés au niveau choisi, du plus récent au plus ancien ; « en cours » = celui qui contient aujourd'hui. */
function choicesOf(tree: Awaited<ReturnType<typeof getCycleTree>>, level: CycleLevel, today: IsoDay): CycleChoice[] {
  const one = CYCLE_LEVEL_NAME[level][0];
  return (level === "macro" ? tree.macrocycles : level === "meso" ? tree.mesocycles : tree.cycles)
    .filter((c) => c.start_date.slice(0, 10) <= today)
    .map((c) => {
      const start = c.start_date.slice(0, 10), end = c.end_date.slice(0, 10);
      return { id: c.id, name: c.name || one, start, end, status: end >= today ? "current" as const : "past" as const };
    })
    .sort((a, b) => b.start.localeCompare(a.start));
}

export function useCycleChoices(athleteId: string, level: CycleLevel) {
  const today = localIsoDay();
  return useQuery({ ...cyclesQuery(athleteId), select: (tree) => choicesOf(tree, level, today) });
}

/**
 * Les cycles choisis (`ids`), sinon le cycle en cours (celui qui contient aujourd'hui,
 * sinon le dernier commencé). Période = début du plus ancien → fin du plus récent
 * (aujourd'hui au plus tard). Plusieurs cycles : un trait au début de chacun.
 * `null` : aucun cycle à ce niveau.
 */
export function useCycleRange(athleteId: string, level: CycleLevel, ids: readonly string[]) {
  const today = localIsoDay();
  return useQuery({
    ...cyclesQuery(athleteId),
    select: (tree): (SanteRange & { count: number }) | null => {
      const all = choicesOf(tree, level, today);
      if (!all.length) return null;
      const chosen = all.filter((c) => ids.includes(c.id));
      const picked = chosen.length ? chosen : [all.find((c) => c.status === "current") ?? all[0]];
      const from = picked.reduce((m, c) => (c.start < m ? c.start : m), picked[0].start);
      const lastEnd = picked.reduce((m, c) => (c.end > m ? c.end : m), picked[0].end);
      const end = lastEnd < today ? lastEnd : today;
      // Tous les cycles de la période sont tracés, même ceux non cochés entre deux choisis.
      const inside = all.filter((c) => c.start >= from && c.start <= end).reverse();
      return {
        days: dayDiff(from, end) + 1,
        label: picked.length <= 2 ? [...picked].sort((x, y) => x.start.localeCompare(y.start)).map((c) => c.name).join(" + ") : `${picked.length} ${CYCLE_LEVEL_NAME[level][1]}`,
        marks: inside.length > 1 ? inside.map((c) => ({ day: c.start, label: c.name })) : [],
        end,
        count: picked.length,
      };
    },
  });
}

import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { getCycleTree } from "@/api/cycles";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { periodDays, type SantePeriod } from "@/lib/santePeriod";

/** Début d'un cycle dans la période : trait vertical et nom sur les graphiques. */
export interface RangeMark { day: IsoDay; label: string }

/** Période affichée : nombre de jours jusqu'à aujourd'hui, libellé, débuts de cycle. */
export interface SanteRange { days: number; label: string; marks: RangeMark[] }

/** Fournie par la page coach quand la période est « Cycle » (macro, méso ou cycle, 1 ou plusieurs). */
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

/**
 * Le cycle en cours (celui qui contient aujourd'hui, sinon le dernier commencé)
 * et les `count - 1` précédents, au niveau choisi. Période = début du plus ancien → aujourd'hui.
 * Un seul cycle : pas de trait. `null` : aucun cycle à ce niveau.
 */
export function useCycleRange(athleteId: string, level: CycleLevel, count: number) {
  const today = localIsoDay();
  return useQuery({
    queryKey: ["sante-cycles", athleteId],
    queryFn: () => getCycleTree(athleteId, { withMicrocycles: false }),
    enabled: !!athleteId,
    staleTime: 5 * 60_000,
    select: (tree): (SanteRange & { count: number }) | null => {
      const list = (level === "macro" ? tree.macrocycles : level === "meso" ? tree.mesocycles : tree.cycles)
        .filter((c) => c.start_date.slice(0, 10) <= today)
        .sort((a, b) => a.start_date.localeCompare(b.start_date));
      if (!list.length) return null;
      const picked = list.slice(Math.max(0, list.length - count));
      const from = picked[0].start_date.slice(0, 10);
      const [one, many] = CYCLE_LEVEL_NAME[level];
      return {
        days: dayDiff(from, today) + 1,
        label: picked.length === 1 ? picked[0].name : `${picked.length} ${many}`,
        marks: picked.length > 1 ? picked.map((c) => ({ day: c.start_date.slice(0, 10), label: c.name || one })) : [],
        count: picked.length,
      };
    },
  });
}

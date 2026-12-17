import { ReferenceArea, ReferenceLine } from "recharts";
import { C, alpha } from "@/lib/theme";
import type { RangeMark } from "@/features/shared/hooks/useSanteRange";

/** Début de chaque cycle sur un graphique recharts (axe des jours) : trait pointillé et nom. À placer dans le graphique : `{cycleLines(marks)}`. */
export function cycleLines(marks: readonly RangeMark[] | undefined, yAxisId?: string, above = false) {
  return (marks ?? []).map((m) => (
    <ReferenceLine key={m.day} x={m.day} {...(yAxisId ? { yAxisId } : {})} stroke={C.tx2} strokeDasharray="4 4" ifOverflow="extendDomain"
      label={above
        // Nom dans la marge du haut, hors de la courbe.
        ? ({ viewBox }: { viewBox?: { x?: number; y?: number } }) => <text x={(viewBox?.x ?? 0) + 4} y={(viewBox?.y ?? 0) - 6} fill={C.tx2} fontSize={10}>{m.label}</text>
        : { value: m.label, position: "insideTopLeft", fill: C.tx2, fontSize: 10 }} />
  ));
}

/** Fond d'un cycle sur deux, du début du cycle au début du suivant (ou à `lastDay`). */
export function cycleBands(marks: readonly RangeMark[] | undefined, lastDay: string, yAxisId?: string) {
  return (marks ?? []).map((m, i, all) => i % 2 === 1 && (
    <ReferenceArea key={`band-${m.day}`} {...(yAxisId ? { yAxisId } : {})} x1={m.day} x2={all[i + 1]?.day ?? lastDay} fill={alpha(C.tx, 0.05)} stroke="none" ifOverflow="extendDomain" />
  ));
}

/** Rang du cycle qui contient `day` (-1 avant le premier). */
export const cycleOf = (marks: readonly RangeMark[] | undefined, day: string) => (marks ?? []).filter((m) => m.day <= day).length - 1;

/** Moyenne de chaque cycle sur une série jour par jour (valeurs absentes ignorées). */
export function cycleMeans(marks: readonly RangeMark[] | undefined, data: ReadonlyArray<{ day: string; v: number | null }>) {
  return (marks ?? []).map((m, i, all) => {
    const end = all[i + 1]?.day;
    const xs = data.filter((d) => d.day >= m.day && (!end || d.day < end) && d.v != null).map((d) => d.v as number);
    return { label: m.label, mean: xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null };
  });
}

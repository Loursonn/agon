import { ReferenceLine } from "recharts";
import { C } from "@/lib/theme";
import type { RangeMark } from "@/features/shared/hooks/useSanteRange";

/** Début de chaque cycle sur un graphique recharts (axe des jours) : trait pointillé et nom. À placer dans le graphique : `{cycleLines(marks)}`. */
export function cycleLines(marks: readonly RangeMark[] | undefined, yAxisId?: string) {
  return (marks ?? []).map((m) => (
    <ReferenceLine key={m.day} x={m.day} {...(yAxisId ? { yAxisId } : {})} stroke={C.tx2} strokeDasharray="4 4" ifOverflow="extendDomain"
      label={{ value: m.label, position: "insideTopLeft", fill: C.tx2, fontSize: 10 }} />
  ));
}

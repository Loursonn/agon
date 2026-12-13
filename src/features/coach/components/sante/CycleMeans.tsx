import type { RangeMark } from "@/features/shared/hooks/useSanteRange";
import { C } from "@/lib/theme";
import { cycleMeans } from "./cycleLines";

/** Ligne « Cycle A 60 · Cycle B 62 » sous un graphique, seulement s'il y a plusieurs cycles. */
export function CycleMeans({ marks, data, fmt }: { marks?: readonly RangeMark[]; data: ReadonlyArray<{ day: string; v: number | null }>; fmt: (x: number) => string }) {
  if ((marks?.length ?? 0) < 2) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: 12, rowGap: 2, fontSize: 12, color: C.tx2 }}>
      {cycleMeans(marks, data).map((c) => (
        <span key={c.label}>{c.label} <span style={{ fontFamily: "var(--agon-font-data)", color: C.tx }}>{c.mean == null ? "—" : fmt(c.mean)}</span></span>
      ))}
    </div>
  );
}

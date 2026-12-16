import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { addDays, localIsoDay } from "@shared/domain/dates";
import { wellnessScore, type WellnessEntry } from "@shared/domain/wellness";
import { useWellnessHistory } from "@/features/shared/hooks/useWellness";
import { useHealthWindow } from "@/features/athlete/hooks/useHealthWindow";
import type { HealthDay } from "@/api/health";
import { dailyValues } from "@/lib/healthView";
import { lastDays, mean, type SantePeriod } from "@/lib/santePeriod";
import { C } from "@/lib/theme";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import { frDate } from "@/features/shared/components/ordi/ordiStyles";
import { SANTE_WELLNESS_DAYS } from "./DeclaredWellness";
import { SanteKicker } from "./SanteParts";
import { cycleBands, cycleLines } from "./cycleLines";
import { CycleMeans } from "./CycleMeans";
import { useSanteRange } from "@/features/shared/hooks/useSanteRange";

/** Un item qu'on peut suivre : note déclarée (1-5 ou /100) et, s'il y en a une, la mesure de la montre qui va avec. */
interface Item {
  key: string;
  label: string;
  felt?: (e: WellnessEntry) => number | null;
  /** Échelle de la note déclarée. */
  max?: 5 | 100;
  measured?: { label: string; unit: string; pick: (d: HealthDay) => number | null };
}

const ITEMS: Item[] = [
  { key: "score", label: "Score wellness", felt: (e) => wellnessScore(e), max: 100 },
  { key: "fatigue", label: "Récupération", felt: (e) => e.items.fatigue, max: 5 },
  { key: "sommeil", label: "Sommeil", felt: (e) => e.items.sommeil, max: 5, measured: { label: "Score de sommeil montre", unit: "/100", pick: (d) => d.sleepScore } },
  { key: "energie", label: "Énergie", felt: (e) => e.items.energie, max: 5, measured: { label: "Body Battery montre", unit: "/100", pick: (d) => d.bodyBatteryMax } },
  { key: "stress", label: "Sérénité", felt: (e) => e.items.stress, max: 5, measured: { label: "Stress montre (haut = stressé)", unit: "/100", pick: (d) => d.stressAvg } },
  { key: "doms", label: "Fraîcheur musc.", felt: (e) => e.items.doms, max: 5 },
  { key: "envie", label: "Envie", felt: (e) => e.envie, max: 5 },
];

const avgOfList = (xs: Array<number | null>) => mean(xs.filter((x): x is number => x != null));
const fmt1 = (v: number | null) => (v == null ? "—" : v.toLocaleString("fr-FR", { maximumFractionDigits: 1 }));

/**
 * « Wellness » de l'onglet Santé (coach) : on choisit un item, sa note en
 * courbe jour par jour sur la période, avec la mesure de la montre qui va
 * avec quand il y en a une (Body Battery, stress, score de sommeil : affichés
 * tels quels, sans calcul).
 */
export function WellnessTrend({ athleteId, firstName, n, period }: { athleteId: string; firstName: string; n: number; period: SantePeriod }) {
  const range = useSanteRange(period);
  const day = range.end ?? localIsoDay();
  const len = period === "day" ? 7 : range.days;
  const { data: wh = {} } = useWellnessHistory(athleteId, { from: addDays(day, -Math.max(SANTE_WELLNESS_DAYS, len)), includeArchived: false });
  const { data: health = [] } = useHealthWindow(athleteId, day, Math.max(118, len + 28));
  const days = useMemo(() => lastDays(day, len), [day, len]);
  // Items de la montre seulement si elle a fourni la mesure sur la période.
  const items = useMemo(() => ITEMS.filter((it) => it.felt || days.some((d) => dailyValues(health, it.measured!.pick).has(d))), [health, days]);
  const [key, setKey] = useState("score");
  const item = items.find((it) => it.key === key) ?? items[0];

  const series = useMemo(() => {
    const measured = item.measured ? dailyValues(health, item.measured.pick) : null;
    return days.map((d) => {
      const e = wh[d] ?? null;
      return { day: d, felt: e && item.felt ? item.felt(e) : null, measured: measured?.get(d)?.v ?? null };
    });
  }, [days, wh, health, item]);
  const avgOf = (it: Item) => {
    if (it.felt) return avgOfList(days.map((d) => (wh[d] ? it.felt!(wh[d]) : null)));
    const m = dailyValues(health, it.measured!.pick);
    return avgOfList(days.map((d) => m.get(d)?.v ?? null));
  };
  const hasMeasured = series.some((p) => p.measured != null);
  const hasFelt = series.some((p) => p.felt != null);
  const filled = days.filter((d) => wh[d]).length;
  const feltName = item.felt ? `${item.label} déclaré${item.max === 5 ? " (/5)" : " (/100)"}` : "";
  const measuredName = item.measured ? `${item.measured.label} (${item.measured.unit})` : "";
  // Note seule : axe à gauche. Mesure seule (VFC, FC) : axe à gauche aussi, échelle libre.
  const feltAxis = item.felt ? (item.max === 5 ? [0.7, 5.3] : [0, 105]) : null;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
      <SanteKicker n={n}>Wellness · {len} jours</SanteKicker>
      <div style={{ borderRadius: 14, background: C.s1, border: `1px solid ${C.brd}`, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div role="tablist" aria-label="Item suivi" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {items.map((it) => {
            const on = it.key === item.key;
            const avg = avgOf(it);
            return (
              <button
                key={it.key} type="button" role="tab" aria-selected={on} onClick={() => setKey(it.key)}
                style={{ display: "inline-flex", alignItems: "baseline", gap: 6, padding: "6px 11px", borderRadius: 999, cursor: "pointer", font: "inherit", fontSize: 12.5, border: `1px solid ${on ? C.ac : C.brd}`, background: on ? C.acS : "transparent", color: on ? C.tx : C.tx2 }}
              >
                {it.label}
                <span style={{ ...MONO, fontSize: 11.5, color: on ? C.ac : C.tx3 }}>{it.felt ? fmt1(avg == null ? null : it.max === 100 ? Math.round(avg) : avg) : avg == null ? "—" : Math.round(avg)}</span>
              </button>
            );
          })}
        </div>
        <div style={{ fontSize: 12, color: C.tx3 }}>
          {item.felt ? `${filled}/${len} jours remplis par ${firstName} · moyenne affichée sur chaque item` : `Mesuré par la montre · moyenne ${len} j affichée sur chaque item`}
        </div>
        {!hasFelt && !hasMeasured ? (
          <div style={{ fontSize: 13, color: C.tx3, padding: "24px 0" }}>Rien de saisi sur les {len} derniers jours.</div>
        ) : (
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: range.marks.length > 1 ? 20 : 8, right: 4, bottom: 0, left: -14 }}>
                {range.marks.length > 1 && cycleBands(range.marks, series[series.length - 1]?.day ?? "", feltAxis ? "felt" : "measured")}
                <CartesianGrid stroke={C.brd} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d: string) => `${d.slice(8)}/${d.slice(5, 7)}`} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={18} />
                {feltAxis ? (
                  <YAxis yAxisId="felt" domain={feltAxis} ticks={item.max === 5 ? [1, 2, 3, 4, 5] : [0, 25, 50, 75, 100]} allowDecimals={false} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                ) : (
                  <YAxis yAxisId="measured" domain={["auto", "auto"]} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
                )}
                {feltAxis && item.measured && (
                  <YAxis yAxisId="measured" orientation="right" domain={[0, 100]} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} width={34} hide={!hasMeasured} />
                )}
                <Tooltip
                  contentStyle={{ background: C.s2, border: `1px solid ${C.brdL}`, borderRadius: 8, fontSize: 12 }}
                  labelFormatter={(d) => frDate(String(d), false)}
                  formatter={(v, name) => [v == null ? "—" : fmt1(Number(v)), String(name)]}
                />
                {cycleLines(range.marks, feltAxis ? "felt" : "measured", true)}
                {item.felt && <Line yAxisId="felt" type="monotone" dataKey="felt" name={feltName} stroke={C.ac} strokeWidth={2.5} dot={{ r: 3, fill: C.ac }} connectNulls isAnimationActive={false} />}
                {item.measured && hasMeasured && <Line yAxisId="measured" type="monotone" dataKey="measured" name={measuredName} stroke={C.b} strokeWidth={2} strokeDasharray={item.felt ? "5 4" : undefined} dot={{ r: 2.5, fill: C.b }} connectNulls isAnimationActive={false} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <CycleMeans marks={range.marks} data={series.map((p) => ({ day: p.day, v: item.felt ? p.felt : p.measured }))} fmt={(x) => fmt1(item.max === 100 || !item.felt ? Math.round(x) : x)} />
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 11.5, color: C.tx3 }}>
          {item.felt && <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden style={{ width: 14, height: 2.5, background: C.ac }} />{feltName}</span>}
          {item.measured && hasMeasured && <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden style={{ width: 14, height: 0, borderTop: `2px ${item.felt ? "dashed" : "solid"} ${C.b}` }} />{measuredName}{item.felt ? " · axe de droite" : ""}</span>}
        </div>
      </div>
    </section>
  );
}

import { Bar, BarChart, CartesianGrid, Cell, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { localIsoDay } from "@shared/domain/dates";
import { evaluateLoggedDay, nutritionAdherence, type NutritionDailyLog, type NutritionDayEval } from "@shared/domain/nutrition";
import { useNutritionLog, useNutritionStrategy } from "@/features/shared/hooks/useNutrition";
import { lastDays, periodMean, type SantePeriod } from "@/lib/santePeriod";
import { C } from "@/lib/theme";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import { frDate } from "@/features/shared/components/ordi/ordiStyles";
import { SanteKicker } from "./SanteParts";
import { cycleBands, cycleLines } from "./cycleLines";
import { CycleMeans } from "./CycleMeans";
import { useSanteRange } from "@/features/shared/hooks/useSanteRange";

const kcal = (v: number | null | undefined) => (v == null ? "—" : Math.round(v).toLocaleString("fr-FR"));
const STATUS: Record<"ok" | "close" | "off", { label: string; color: string }> = {
  ok: { label: "Dans l’objectif", color: C.g },
  close: { label: "Proche", color: C.ac },
  off: { label: "Hors objectif", color: C.o },
};

function Tile({ label, value, unit, sub, color }: { label: string; value: string; unit?: string; sub?: string; color?: string }) {
  return (
    <div style={{ borderRadius: 10, background: C.s2, padding: "10px 12px", minWidth: 0 }}>
      <div style={{ fontSize: 11.5, color: C.tx2 }}>{label}</div>
      <div style={{ ...MONO, fontSize: 22, marginTop: 3, color: color ?? C.tx, whiteSpace: "nowrap" }}>
        {value}{unit && <span style={{ fontSize: 11, color: C.tx3 }}> {unit}</span>}
      </div>
      {sub && <div style={{ fontSize: 11, color: C.tx3, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

/**
 * « Alimentation » de l'onglet Santé (coach) : calories et macros saisies
 * (du jour, ou en moyenne sur 7 / 28 jours) face au plan nutrition, et les
 * calories jour par jour avec la zone visée par le plan.
 */
export function NutritionPeriod({ athleteId, firstName, n, period, bmr }: { athleteId: string; firstName: string; n: number; period: SantePeriod; bmr: number | null }) {
  const { data: log = {} } = useNutritionLog(athleteId);
  const { data: strategy = null } = useNutritionStrategy(athleteId);
  const isDay = period === "day";
  const range = useSanteRange(period);
  const day = range.end ?? localIsoDay();
  const len = isDay ? 7 : range.days;
  const days = lastDays(day, len);
  const get = (d: string): NutritionDailyLog | null => log[d] ?? null;
  const has = (l: NutritionDailyLog | null) => (l?.total_calories_consumed ?? 0) > 0;
  const logged = days.filter((d) => has(get(d)));
  const evalOf = (d: string): NutritionDayEval | null => (strategy && has(get(d)) ? evaluateLoggedDay(strategy, bmr, get(d)) : null);
  const avg = (k: keyof NutritionDailyLog) => periodMean(get, (l) => ((l[k] ?? 0) > 0 ? l[k] : null), days).mean;
  const val = (k: keyof NutritionDailyLog) => (isDay ? get(day)?.[k] ?? null : avg(k));
  const todayEval = evalOf(day);
  const adherence = nutritionAdherence(strategy, bmr, logged.map((d) => get(d)!));
  // Zone visée : celle du jour évalué le plus récent (elle bouge avec les kcal actives saisies).
  const ref = [...days].reverse().map(evalOf).find((e) => e) ?? null;
  const target = (t: number | null | undefined) => (t ? `objectif ${kcal(t)} g` : undefined);

  const chart = days.map((d) => {
    const l = get(d);
    return { day: d, kcal: has(l) ? l!.total_calories_consumed! : null, p: l?.proteines_consumed ?? null, g: l?.glucides_consumed ?? null, l: l?.lipides_consumed ?? null, status: evalOf(d)?.status ?? null };
  });
  const yMax = Math.max(ref?.targetMax ?? 0, ...chart.map((c) => c.kcal ?? 0)) * 1.12 || 3000;

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
      <SanteKicker n={n}>Alimentation · {isDay ? "aujourd’hui" : `${len} jours`}</SanteKicker>
      <div style={{ borderRadius: 14, background: C.s1, border: `1px solid ${C.brd}`, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
        {!logged.length ? (
          <div style={{ fontSize: 13, color: C.tx3, padding: "12px 0" }}>{firstName} n’a saisi aucune journée d’alimentation sur les {len} derniers jours.</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", fontSize: 12.5, color: C.tx3 }}>
              <span>{isDay ? (has(get(day)) ? `Saisi par ${firstName} aujourd’hui` : `${firstName} n’a pas encore saisi aujourd’hui`) : `Moyenne des jours saisis · ${logged.length}/${len} jours`}</span>
              {!strategy && <span>Pas de plan nutrition : pas d’objectif à comparer.</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
              <Tile
                label={isDay ? "Calories" : "Calories / jour"} value={kcal(val("total_calories_consumed"))} unit="kcal"
                sub={ref ? `objectif ${ref.isRange ? `${kcal(ref.targetMin)}-${kcal(ref.targetMax)}` : kcal(ref.target)}` : undefined}
                color={isDay && todayEval ? STATUS[todayEval.status].color : undefined}
              />
              <Tile label="Protéines" value={kcal(val("proteines_consumed"))} unit="g" sub={target(strategy?.macros_proteines)} />
              <Tile label="Glucides" value={kcal(val("glucides_consumed"))} unit="g" sub={target(strategy?.macros_glucides)} />
              <Tile label="Lipides" value={kcal(val("lipides_consumed"))} unit="g" sub={target(strategy?.macros_lipides)} />
              {isDay ? (
                <Tile label="Statut du jour" value={todayEval ? STATUS[todayEval.status].label : "—"} color={todayEval ? STATUS[todayEval.status].color : C.tx3} sub={todayEval ? `${todayEval.actualPct > 0 ? "+" : ""}${Math.round(todayEval.actualPct)} % vs dépense` : undefined} />
              ) : (
                <Tile label="Jours dans l’objectif" value={adherence.pctOk == null ? "—" : `${adherence.pctOk} %`} sub={adherence.pctOk == null ? undefined : `${adherence.ok} ok · ${adherence.close} proches`} />
              )}
            </div>
          </>
        )}
        <div>
          <div style={{ fontSize: 11.5, color: C.tx3, marginBottom: 6 }}>Calories par jour · {len} jours{ref ? (ref.isRange ? " · bande verte = zone visée par le plan" : " · pointillés = objectif du plan") : ""}</div>
          <div style={{ height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ top: range.marks.length > 1 ? 20 : 6, right: 4, bottom: 0, left: -6 }}>
                {range.marks.length > 1 && cycleBands(range.marks, chart[chart.length - 1]?.day ?? "")}
                <CartesianGrid stroke={C.brd} strokeDasharray="2 4" vertical={false} />
                <XAxis dataKey="day" tickFormatter={(d: string) => `${d.slice(8)}/${d.slice(5, 7)}`} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={14} />
                <YAxis domain={[0, Math.ceil(yMax / 500) * 500]} tick={{ fill: C.tx3, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                {ref && (ref.isRange
                  ? <ReferenceArea y1={ref.targetMin} y2={ref.targetMax} fill={C.g} fillOpacity={0.14} stroke="none" />
                  : <ReferenceLine y={ref.target} stroke={C.g} strokeDasharray="5 4" />)}
                {cycleLines(range.marks, undefined, true)}
                <Tooltip
                  cursor={{ fill: C.s2 }}
                  contentStyle={{ background: C.s2, border: `1px solid ${C.brdL}`, borderRadius: 8, fontSize: 12 }}
                  labelFormatter={(d) => frDate(String(d), false)}
                  formatter={(v, _name, item) => {
                    const p = (item as { payload?: (typeof chart)[number] }).payload;
                    const macros = p && (p.p || p.g || p.l) ? ` · P ${kcal(p.p)} g · G ${kcal(p.g)} g · L ${kcal(p.l)} g` : "";
                    return [v == null ? "—" : `${kcal(Number(v))} kcal${macros}`, p?.status ? STATUS[p.status].label : "Calories"];
                  }}
                />
                <Bar dataKey="kcal" radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                  {chart.map((c) => <Cell key={c.day} fill={c.status ? STATUS[c.status].color : C.g} fillOpacity={c.day === day ? 1 : 0.75} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div style={{ marginTop: 6 }}><CycleMeans marks={range.marks} data={chart.map((c) => ({ day: c.day, v: c.kcal }))} fmt={(x) => `${kcal(x)} kcal`} /></div>
          {strategy && (
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11.5, color: C.tx3, marginTop: 6 }}>
              {(["ok", "close", "off"] as const).map((s) => (
                <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><span aria-hidden style={{ width: 9, height: 9, borderRadius: 2, background: STATUS[s].color }} />{STATUS[s].label}</span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

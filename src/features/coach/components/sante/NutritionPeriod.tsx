import { localIsoDay } from "@shared/domain/dates";
import { evaluateLoggedDay, nutritionAdherence, type NutritionDailyLog } from "@shared/domain/nutrition";
import { useNutritionLog, useNutritionStrategy } from "@/features/shared/hooks/useNutrition";
import { lastDays, periodDays, periodMean, type SantePeriod } from "@/lib/santePeriod";
import { C } from "@/lib/theme";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import { DayBars, SanteKicker } from "./SanteParts";

const kcal = (v: number | null) => (v == null ? "—" : Math.round(v).toLocaleString("fr-FR"));
const STATUS: Record<"ok" | "close" | "off", { label: string; color: string }> = {
  ok: { label: "Dans l’objectif", color: C.g },
  close: { label: "Proche de l’objectif", color: C.ac },
  off: { label: "Hors objectif", color: C.o },
};

/**
 * « Alimentation » de l'onglet Santé (coach) : la journée saisie par l'athlète,
 * ou les moyennes et les calories par jour sur 7 / 28 jours, face à l'objectif
 * du plan nutrition quand il y en a un.
 */
export function NutritionPeriod({ athleteId, firstName, n, period, bmr }: { athleteId: string; firstName: string; n: number; period: SantePeriod; bmr: number | null }) {
  const day = localIsoDay();
  const { data: log = {} } = useNutritionLog(athleteId);
  const { data: strategy = null } = useNutritionStrategy(athleteId);
  const days = lastDays(day, periodDays(period));
  const get = (d: string): NutritionDailyLog | null => log[d] ?? null;
  const has = (l: NutritionDailyLog | null) => (l?.total_calories_consumed ?? 0) > 0;
  const logged = days.filter((d) => has(get(d)));
  const avg = (k: keyof NutritionDailyLog) => periodMean(get, (l) => ((l[k] ?? 0) > 0 ? l[k] : null), days).mean;
  const isDay = period === "day";
  const todayEval = isDay && strategy ? evaluateLoggedDay(strategy, bmr, get(day)) : null;
  const adherence = !isDay ? nutritionAdherence(strategy, bmr, logged.map((d) => get(d)!)) : null;
  const target = strategy ? (logged.map((d) => evaluateLoggedDay(strategy, bmr, get(d))).find((e) => e)?.target ?? todayEval?.target ?? null) : null;
  const kcalSeries = lastDays(day, isDay ? 7 : days.length).map((d) => ({ day: d, v: has(get(d)) ? get(d)!.total_calories_consumed! : null }));
  const maxKcal = Math.max(target ?? 0, ...kcalSeries.map((p) => p.v ?? 0), 1);
  const macros: Array<[string, keyof NutritionDailyLog]> = [["Protéines", "proteines_consumed"], ["Glucides", "glucides_consumed"], ["Lipides", "lipides_consumed"]];
  const cur = get(day);

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
      <SanteKicker n={n}>Alimentation{isDay ? " · aujourd’hui" : ` · ${days.length} jours`}</SanteKicker>
      <div style={{ borderRadius: 14, background: C.s1, border: `1px solid ${C.brd}`, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        {isDay && !has(cur) ? (
          <div style={{ fontSize: 13, color: C.tx3 }}>{firstName} n’a pas encore saisi son alimentation aujourd’hui.</div>
        ) : !isDay && !logged.length ? (
          <div style={{ fontSize: 13, color: C.tx3 }}>Aucune journée d’alimentation saisie sur les {days.length} derniers jours.</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 12.5, color: C.tx3 }}>{isDay ? `Saisi par ${firstName} aujourd’hui` : `${logged.length}/${days.length} jours saisis`}</span>
              {todayEval && <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", color: STATUS[todayEval.status].color }}>{STATUS[todayEval.status].label}</span>}
              {adherence?.pctOk != null && <span style={{ ...MONO, fontSize: 11, color: C.tx2 }}>{adherence.pctOk} % des jours dans l’objectif</span>}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              <span style={{ ...MONO, fontSize: 30, lineHeight: 1 }}>{kcal(isDay ? cur?.total_calories_consumed ?? null : avg("total_calories_consumed"))}</span>
              <span style={{ ...MONO, fontSize: 12, color: C.tx3 }}>kcal{isDay ? "" : " / jour en moy."}</span>
              {target != null && <span style={{ fontSize: 12, color: C.tx3 }}>objectif ≈ {kcal(target)}</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(100px, 1fr))", gap: 8 }}>
              {macros.map(([label, k]) => (
                <div key={k} style={{ borderRadius: 10, background: C.s2, padding: "8px 10px" }}>
                  <div style={{ fontSize: 11.5, color: C.tx2 }}>{label}</div>
                  <div style={{ ...MONO, fontSize: 17, marginTop: 2 }}>{kcal(isDay ? (cur?.[k] ?? null) : avg(k))}<span style={{ fontSize: 11, color: C.tx3 }}> g</span></div>
                </div>
              ))}
              <div style={{ borderRadius: 10, background: C.s2, padding: "8px 10px" }}>
                <div style={{ fontSize: 11.5, color: C.tx2 }}>Kcal actives</div>
                <div style={{ ...MONO, fontSize: 17, marginTop: 2 }}>{kcal(isDay ? (cur?.active_calories ?? null) : avg("active_calories"))}</div>
              </div>
            </div>
          </>
        )}
        <div>
          <div style={{ fontSize: 11.5, color: C.tx3, marginBottom: 6 }}>Calories consommées · {kcalSeries.length} j</div>
          <DayBars pts={kcalSeries} color={C.g} h={36} max={maxKcal} fmt={(v) => (v >= 1000 ? `${(v / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}k` : String(Math.round(v)))} />
        </div>
      </div>
    </section>
  );
}

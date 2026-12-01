import { useState, type ReactNode } from "react";
import { Bar, ComposedChart, Line, ResponsiveContainer, YAxis } from "recharts";
import { C } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { getWellnessChartData } from "@/lib/calculations";
import { SleepTunnel } from "@/components/athlete/StatsCharts";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import type { TrendSummary } from "@/lib/athleteTrends";

const CARD_LABEL = "text-[12px] font-semibold uppercase tracking-[0.5px] text-agon-tx3";
const ZOOM_CARD = "rounded-[14px] border border-agon-brd bg-agon-s1 p-4";
const PERIOD_BTN = "cursor-pointer font-[inherit] rounded-[6px] border-none px-2.5 py-1.5 text-[11px] font-semibold";
const WELLNESS_PERIODS = [{ k: "week", l: "7 j" }, { k: "month", l: "30 j" }, { k: "year", l: "12 m" }];

/** Détail d'une carte de tendance, en plein écran. */
export function TrendDetail({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div role="dialog" aria-label={title} className="fixed inset-0 z-[103] flex flex-col overflow-y-auto bg-agon-bg">
      <div className="sticky top-0 z-[2] flex w-full items-center gap-3 border-b border-agon-brd bg-agon-bg px-4 py-3 lg:mx-auto lg:max-w-[720px]">
        <button type="button" onClick={onClose} aria-label="Retour" className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-agon-brd-l bg-transparent font-[inherit] text-[18px] text-agon-tx2">←</button>
        <div className="text-[15px] font-semibold text-agon-tx">{title}</div>
      </div>
      <div className="w-full p-4 lg:mx-auto lg:max-w-[720px]">{children}</div>
    </div>
  );
}

export function SleepZoomContent({ summary, goals, wellnessHistory }: { summary: TrendSummary; goals: { sleepTarget?: number; sleepBedtime?: { h: number; m: number } }; wellnessHistory: Record<string, unknown> }) {
  const s = summary.sleep;
  const hm = (t?: { h: number; m: number }) => t ? `${String(t.h).padStart(2, "0")}:${String(t.m).padStart(2, "0")}` : "non défini";
  return (
    <div className="flex flex-col gap-3.5">
      <div className={ZOOM_CARD}>
        <div className="mb-3 text-[12px] font-semibold uppercase text-agon-tx3">Score de sommeil · {summary.days} j</div>
        {s ? (<>
          <div className="mb-3.5 flex items-baseline gap-1"><span className="text-[40px] font-black tracking-[-1px] text-agon-info">{s.score}</span><span className="text-[14px] text-agon-tx3">/ 100</span></div>
          {[
            { l: "Régularité du coucher", v: s.regularity, d: `écart moyen ±${s.bedtimeDeviationMin} min · cible ${hm(goals.sleepBedtime)}` },
            { l: "Quantité", v: s.quantity, d: `${s.avgHours} h en moyenne · objectif ${s.targetHours} h` },
          ].map(r => (
            <div key={r.l} className="mb-3">
              <div className="mb-1 flex justify-between text-[12px] text-agon-tx"><span>{r.l}</span><span className="font-bold">{r.v}/50</span></div>
              <div className="h-1.5 overflow-hidden rounded-[3px] bg-agon-s2"><div className="h-full rounded-[3px] bg-agon-info" style={{ width: (r.v / 50) * 100 + "%" }} /></div>
              <div className="mt-1 text-[10px] text-agon-tx3">{r.d}</div>
            </div>
          ))}
        </>) : <div className="py-5 text-center text-[12px] text-agon-tx3">Renseigne tes heures de coucher et de réveil dans ton bilan du jour.</div>}
      </div>
      <div className={ZOOM_CARD}>
        <div className={cn(CARD_LABEL, "mb-3")}>Tunnel de sommeil</div>
        <SleepTunnel wellnessHistory={wellnessHistory} C={C} />
      </div>
    </div>
  );
}

function WellnessChart({ wellnessHistory, period }: { wellnessHistory: Record<string, unknown>; period: string }) {
  const wData = getWellnessChartData(wellnessHistory, period);
  const hasSomeData = wData.some((d: { score: number | null }) => d.score !== null);
  if (!hasSomeData) return <div className="py-2 text-center text-[11px] text-agon-tx3">Aucune donnée</div>;
  return (
      <ResponsiveContainer width="100%" height={130}>
        <ComposedChart data={wData} margin={{ top: 2, right: 2, bottom: 0, left: -28 }}>
          <YAxis yAxisId="score" domain={[0, 100]} hide /><YAxis yAxisId="sleep" orientation="right" domain={[0, 12]} hide />
          <Bar yAxisId="sleep" dataKey="sleep" fill={C.b} opacity={0.3} radius={[2, 2, 0, 0]} maxBarSize={10} />
          <Line yAxisId="score" dataKey="score" stroke={C.g} strokeWidth={2} dot={false} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
  );
}

export function WellnessZoomContent() {
  const { wellness, wScore, wReco, wellnessHistory } = useAthleteContext();
  const [wellnessPeriod, setWellnessPeriod] = useState("month");
  return (
    <div className="flex flex-col gap-3.5">
      <div className={ZOOM_CARD}>
        <div className="mb-3 text-[12px] font-semibold uppercase text-agon-tx3">Forme du jour</div>
        {wellness ? (
          <div className="flex items-center gap-3.5">
            <div className="relative h-[72px] w-[72px] shrink-0">
              <svg viewBox="0 0 64 64" className="h-[72px] w-[72px] -rotate-90"><circle cx="32" cy="32" r="26" fill="none" stroke={C.s2} strokeWidth="5" /><circle cx="32" cy="32" r="26" fill="none" stroke={C.tx2} strokeWidth="5" strokeDasharray={String(2 * Math.PI * 26)} strokeDashoffset={String(2 * Math.PI * 26 * (1 - wScore / 100))} strokeLinecap="round" /></svg>
              <div className="absolute inset-0 flex items-center justify-center text-[18px] font-extrabold" style={{ color: C.tx }}>{wScore}</div>
            </div>
            <div><div className="text-[16px] font-bold text-agon-tx">{wReco.label}</div><div className="mt-1 text-[12px] text-agon-tx2">{wReco.desc}</div></div>
          </div>
        ) : <div className="py-5 text-center text-[12px] text-agon-tx3">Aucune donnée de forme aujourd'hui</div>}
      </div>
      <div className={ZOOM_CARD}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-[12px] font-semibold uppercase text-agon-tx3">Forme du jour · historique</div>
          <div className="flex gap-[3px]">{WELLNESS_PERIODS.map(t => (<button key={t.k} onClick={() => setWellnessPeriod(t.k)} className={cn(PERIOD_BTN, wellnessPeriod === t.k ? "bg-agon-accent-doux text-agon-accent" : "bg-transparent text-agon-tx3")}>{t.l}</button>))}</div>
        </div>
        <WellnessChart wellnessHistory={wellnessHistory} period={wellnessPeriod} />
      </div>
      <div className={ZOOM_CARD}>
        <div className={cn(CARD_LABEL, "mb-3")}>Tunnel de sommeil — 14 jours</div>
        <SleepTunnel wellnessHistory={wellnessHistory} C={C} />
      </div>
    </div>
  );
}

import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { C } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { runningWeeksRange } from "@/lib/runningVolume";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useAthleteInsights, useAthleteTrends } from "@/features/shared/hooks/useAthleteTrends";
import { usePlannedRunKm } from "@/features/shared/hooks/usePlannedRunKm";
import { useRunningVolume } from "@/features/shared/hooks/useRunningVolume";
import { RunningVolumeCard } from "@/features/shared/components/RunningVolumeCard";
import PerformanceProfile from "@/components/athlete/PerformanceProfile";
import { TrendCard } from "@/features/athlete/components/profile/TrendCard";
import { FormeCurve } from "./FormeCurve";
import { Segment } from "./Segment";
import { SleepZoomContent, TrendDetail, WellnessZoomContent } from "./TrendDetails";
import { WeightSheet } from "./WeightSheet";
import { fmtDay as fmtDayFr } from "@shared/domain/dates";

const PERIODS = [{ key: 7, label: "7 j" }, { key: 30, label: "30 j" }, { key: 90, label: "3 mois" }] as const;

const fmt = (v: number | null, digits = 0) => (v === null ? "—" : v.toFixed(digits).replace(".", ","));
const fmtDay = (iso: string) => fmtDayFr(iso);
const CARD = "rounded-[14px] border border-agon-brd bg-agon-s1";

function Title({ children }: { children: ReactNode }) {
  return <h2 className="m-0 mb-3 text-[15px] font-semibold text-agon-tx">{children}</h2>;
}

function PageLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className={cn(CARD, "flex min-h-12 items-center justify-between px-4 text-[14px] text-agon-tx no-underline")}>
      {children}<span aria-hidden className="text-agon-tx3">›</span>
    </Link>
  );
}

type Detail = "sleep" | "wellness" | "weight" | null;

/** Progrès › Tendances : forme, cartes par période, records, volume de course, références. */
export function TendancesView() {
  const { athleteId, viewOnly, freeSessions, goals, wellnessHistory, nutritionStrategy, streak } = useAthleteContext();
  const [days, setDays] = useState<number>(30);
  const [detail, setDetail] = useState<Detail>(null);
  const [refsOpen, setRefsOpen] = useState(false);

  const { summary: t, ready } = useAthleteTrends(days);
  // Aperçu du coach : les phrases viennent des règles, l'IA n'est pas appelée à la place de l'athlète.
  const { insights, source, loading: insightsLoading } = useAthleteInsights(t, ready && !viewOnly);

  const { volume, outings, others, isLoading: volumeLoading } = useRunningVolume(athleteId ?? undefined, freeSessions);
  const runRange = runningWeeksRange();
  const { runs: runPlanned } = usePlannedRunKm(athleteId, runRange.from, runRange.to);

  const weightToTarget = t.weight.value !== null && t.weightTarget ? Math.round((t.weightTarget - t.weight.value) * 10) / 10 : null;
  const weightGoodWhenUp = t.weightTarget && t.weight.prev !== null ? t.weightTarget > t.weight.prev : null;
  const attendanceSub = `${t.attendance.planned > 0 ? `${t.attendance.done} sur ${t.attendance.planned} séances` : "—"}${streak > 1 ? ` · série de ${streak}` : ""}`;

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-x-8">
      <div className="flex min-w-0 flex-col gap-7">
        <section>
          <Segment<number> label="Période" items={PERIODS} value={days} onChange={setDays} className="mb-3" />
          <button type="button" onClick={() => setDetail("wellness")} className={cn(CARD, "mb-2 block w-full cursor-pointer p-4 text-left font-[inherit]")}>
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] text-agon-tx2">Ressenti, moyenne</span>
              <span className="agon-mono text-[22px] leading-none text-agon-tx">
                {fmt(t.health.value)}<span className="text-[11px] text-agon-tx3"> /100</span>
              </span>
            </span>
            <span className="mt-3 block"><FormeCurve scores={t.health.series.map((p) => p.value)} color={C.g} /></span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <TrendCard
              label="Sommeil" value={t.sleep ? String(t.sleep.score) : "—"} unit="/100"
              delta={t.sleep && t.prevSleep ? t.sleep.score - t.prevSleep.score : null} color={C.b}
              sub={t.sleep ? `${fmt(t.sleep.avgHours, 1)} h / ${t.sleep.targetHours} h` : "aucune donnée"}
              progress={t.sleep?.score ?? null} onClick={() => setDetail("sleep")}
            />
            <TrendCard
              label="Assiduité" value={t.attendance.pct === null ? "—" : String(t.attendance.pct)} unit="%"
              delta={t.attendance.pct !== null && t.prevAttendance.pct !== null ? t.attendance.pct - t.prevAttendance.pct : null} deltaUnit=" pts"
              color={C.o} progress={t.attendance.pct} sub={attendanceSub}
            />
            <TrendCard
              label="Fatigue" value={fmt(t.fatigue.value, 1)} unit="/5" delta={t.fatigue.delta} color={C.y}
              series={t.fatigue.series} sub="5 = très en forme" onClick={() => setDetail("wellness")}
            />
            <TrendCard
              label="Stress" value={fmt(t.stress.value, 1)} unit="/5" delta={t.stress.delta} color={C.coach}
              series={t.stress.series} sub="5 = très détendu" onClick={() => setDetail("wellness")}
            />
            {/* Avec une stratégie nutrition, le poids vit dans l'onglet Nutrition : un seul endroit. */}
            {!nutritionStrategy && (
              <TrendCard
                label="Poids" value={fmt(t.weight.value, 1)} unit="kg" delta={t.weight.delta} deltaUnit=" kg" goodWhenUp={weightGoodWhenUp}
                color={C.ac} series={t.weight.series}
                sub={weightToTarget === null ? "pas d'objectif" : Math.abs(weightToTarget) < 0.3 ? "objectif atteint" : `${weightToTarget > 0 ? "+" : ""}${fmt(weightToTarget, 1)} kg vs objectif`}
                onClick={() => setDetail("weight")}
              />
            )}
          </div>
        </section>

        {insights.length > 0 && (
          <section className="rounded-[14px] border border-agon-accent/[0.19] bg-agon-s1 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="m-0 text-[15px] font-semibold text-agon-tx">Ce qu'on retient</h2>
              {insightsLoading ? <span className="text-[11px] text-agon-tx3">analyse…</span> : source === "ai" && <span className="text-[11px] text-agon-tx3">IA</span>}
            </div>
            <div className="flex flex-col gap-2">
              {insights.map((txt, i) => (
                <div key={i} className="flex gap-2 text-[13px] leading-[1.5] text-agon-tx2">
                  <span className="shrink-0 text-agon-accent">•</span><span>{txt}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section>
          <Title>Derniers records</Title>
          {t.progress.length ? (
            <div className={cn(CARD, "overflow-hidden")}>
              {t.progress.slice(0, 5).map((p, i) => (
                <div key={p.exercise} className={cn("flex items-center gap-3 px-4 py-3", i > 0 && "border-t border-agon-brd")}>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] text-agon-tx">{p.exercise}</div>
                    <div className="text-[11px] text-agon-tx3">{fmtDay(p.date)}{p.prevKg !== null ? `, avant ${fmt(p.prevKg, p.prevKg % 1 ? 1 : 0)} kg` : ", premier record"}</div>
                  </div>
                  <div className="text-right">
                    <div className="agon-mono text-[15px] text-agon-accent">{fmt(p.kg, p.kg % 1 ? 1 : 0)} kg</div>
                    {p.gain !== null && <div className="agon-mono text-[11px] text-agon-succes">+{fmt(p.gain, p.gain % 1 ? 1 : 0)} kg</div>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={cn(CARD, "p-4 text-[13px] text-agon-tx3")}>Pas de nouveau record sur la période.</div>
          )}
        </section>
      </div>

      <div className="mt-7 flex min-w-0 flex-col gap-7 lg:mt-0">
        <section>
          <Title>Volume de course</Title>
          <RunningVolumeCard
            volume={volume}
            outings={outings}
            others={others}
            isLoading={volumeLoading}
            planned={runPlanned}
            activityHref={(id) => (viewOnly ? `/coach/athletes/${athleteId}/seance/${id}` : `/athlete/program/activity/${id}`)}
          />
        </section>

        <section>
          <Title>Mes références</Title>
          <div className="flex flex-col gap-2">
            {!viewOnly && <PageLink to="/athlete/zones">Mes seuils et zones cardiaques</PageLink>}
            <div className={cn(CARD, "overflow-hidden")}>
              <button type="button" aria-expanded={refsOpen} onClick={() => setRefsOpen((o) => !o)} className="flex min-h-12 w-full cursor-pointer items-center justify-between border-none bg-transparent px-4 text-left font-[inherit] text-[14px] text-agon-tx">
                VMA, FC max et autres mesures
                <span aria-hidden className={cn("text-agon-tx3 transition-transform", refsOpen && "rotate-180")}>∨</span>
              </button>
              {refsOpen && <div className="border-t border-agon-brd pb-2"><PerformanceProfile athleteId={athleteId} viewOnly={viewOnly} /></div>}
            </div>
            {!viewOnly && <PageLink to="/athlete/sante">Ma santé (montre)</PageLink>}
          </div>
        </section>
      </div>

      {detail === "sleep" && <TrendDetail title="Sommeil" onClose={() => setDetail(null)}><SleepZoomContent summary={t} goals={goals} wellnessHistory={wellnessHistory} /></TrendDetail>}
      {detail === "wellness" && <TrendDetail title="Ressenti" onClose={() => setDetail(null)}><WellnessZoomContent /></TrendDetail>}
      {detail === "weight" && <WeightSheet onClose={() => setDetail(null)} />}
    </div>
  );
}

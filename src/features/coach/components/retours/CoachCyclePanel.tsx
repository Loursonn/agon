/**
 * Retours (coach) : suivi de la femme. Frise des 90 derniers jours (règles,
 * symptômes), longueurs de cycle, alertes « à orienter » avec « C'est fait ».
 * Rien si le suivi n'est pas activé. Aucune phase du cycle affichée.
 */
import { useMemo } from "react";
import { toast } from "sonner";
import { addDays, localIsoDay } from "@shared/domain/dates";
import {
  ALERT_LEVEL_LABEL, BLEEDING_LABEL, CYCLE_TAG_LABEL, cycleDayNumber, cycleLengths, lastPeriodStart, periodEpisodes,
  type FemaleAlert, type FemaleAlertLevel,
} from "@shared/domain/cycle";
import { cn } from "@/lib/utils";
import {
  useAckFemaleAlert, useCycleDays, useFemaleAlerts, useFemaleIntake, useFemaleTracking,
} from "@/features/shared/hooks/useFemaleHealth";

const CARD = "rounded-[14px] border border-agon-brd bg-agon-s1";
const KICK = "agon-mono text-[11px] uppercase tracking-[0.14em] text-agon-tx3";
const CYCLE_C = "var(--agon-terracotta-vif)";
const SYMPT_C = "var(--agon-ocre-vif)";

const LEVEL_C: Record<FemaleAlertLevel, string> = { medecin: "var(--agon-rouge)", vigilance: "var(--agon-ocre-vif)", kine: "var(--agon-ardoise-vif)" };

const frDay = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Alertes « à orienter », chacune avec « C'est fait ». Rien sans alerte. */
export function FemaleAlertsCard({ athleteId, title = "À orienter" }: { athleteId: string; title?: string }) {
  const { alerts } = useFemaleAlerts(athleteId);
  const ack = useAckFemaleAlert(athleteId);
  if (alerts.length === 0) return null;
  const done = (a: FemaleAlert) => ack.mutate(a, { onError: () => toast.error("Non enregistré : réessaie dans un instant.") });
  return (
    <div className={cn(CARD, "flex flex-col gap-2.5 px-4 py-3.5")}>
      <span className="text-[14px] font-semibold text-agon-tx">{title}</span>
      {alerts.map((a) => {
        const c = LEVEL_C[a.level];
        return (
          <div key={`${a.key}:${a.ref}`} className="flex items-start gap-3 rounded-[10px] border px-3 py-2.5" style={{ borderColor: `color-mix(in srgb, ${c} 40%, transparent)`, background: `color-mix(in srgb, ${c} 10%, transparent)` }}>
            <span className="agon-mono flex-none rounded-full px-2 py-[3px] text-[11px] font-medium uppercase tracking-[0.1em] text-agon-bg" style={{ background: c }}>
              {ALERT_LEVEL_LABEL[a.level]}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-[13px] leading-[1.45]">
              <span className="font-medium text-agon-tx">{a.title}</span>
              <span className="text-agon-tx2">{a.text}</span>
            </div>
            <button
              type="button" disabled={ack.isPending} onClick={() => done(a)}
              className="flex-none cursor-pointer border-0 bg-transparent p-0 font-[inherit] text-[12px] font-semibold text-agon-accent"
            >C'est fait</button>
          </div>
        );
      })}
      <span className="text-[11px] text-agon-tx3">Repères FIGO 2018 et consensus du CIO 2023. Tu observes, adaptes et orientes : le diagnostic revient au médecin.</span>
    </div>
  );
}

/** Frise, cycles et alertes (onglet Wellness des Retours). */
export function CoachCyclePanel({ athleteId, firstName }: { athleteId: string; firstName: string }) {
  const today = localIsoDay();
  const { data: on } = useFemaleTracking(athleteId);
  const { data: days = [] } = useCycleDays(athleteId, { enabled: on === true });
  const { data: intake = null } = useFemaleIntake(athleteId, { enabled: on === true });

  const view = useMemo(() => {
    const byDay = new Map(days.map((d) => [d.day, d]));
    const strip = Array.from({ length: 90 }, (_, i) => {
      const day = addDays(today, i - 89);
      return { day, d: byDay.get(day) ?? null };
    });
    const eps = periodEpisodes(days);
    const start = lastPeriodStart(eps, intake);
    const lens = cycleLengths(eps).slice(-3).map((c) => c.days);
    const periodMean = eps.length ? eps.reduce((a, e) => a + e.days, 0) / eps.length : null;
    const tags = new Map<string, number>();
    for (const d of days) if (d.day > addDays(today, -28)) for (const t of d.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
    return { strip, start, dayN: cycleDayNumber(today, start), lens, periodMean, tags: [...tags].sort((a, b) => b[1] - a[1]) };
  }, [days, intake, today]);

  if (on !== true) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className={cn(CARD, "flex flex-col gap-3 px-4 py-3.5")}>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[14px] font-semibold text-agon-tx">Cycle · 90 derniers jours</span>
          <span className="text-[12px] text-agon-tx2">
            {view.dayN != null && view.start ? `J${view.dayN} · dernières règles le ${frDay(view.start)}` : "Dernières règles : —"}
          </span>
        </div>
        {days.length === 0 ? (
          <div className="text-[13px] text-agon-tx3">{firstName} n'a encore rien noté sur son cycle.</div>
        ) : (
          <>
            <div className="flex h-10 items-end gap-[2px]" role="img" aria-label="Règles et symptômes des 90 derniers jours">
              {view.strip.map(({ day, d }) => {
                const b = d?.bleeding ?? 0;
                const sym = d?.symptoms != null && d.symptoms <= 2;
                const label = d ? `${frDay(day)} · règles ${BLEEDING_LABEL[d.bleeding ?? 0].toLowerCase()}${d.symptoms != null ? ` · symptômes ${d.symptoms}/5` : ""}` : frDay(day);
                return (
                  <span
                    key={day} title={label}
                    className="min-w-0 flex-1 rounded-[2px]"
                    style={b >= 1
                      ? { height: 6 + b * 8, background: CYCLE_C, boxShadow: sym ? `inset 0 3px 0 ${SYMPT_C}` : undefined, opacity: b === 1 ? 0.5 : 1 }
                      : { height: sym ? 8 : 4, background: sym ? SYMPT_C : "var(--agon-brd-l)" }}
                  />
                );
              })}
            </div>
            <div className="agon-mono flex justify-between text-[11px] text-agon-tx3">
              <span>{frDay(addDays(today, -89))}</span><span>{frDay(addDays(today, -59))}</span><span>{frDay(addDays(today, -29))}</span><span>{frDay(today)}</span>
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] text-agon-tx3">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px]" style={{ background: CYCLE_C }} />Règles (hauteur = volume)</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px]" style={{ background: SYMPT_C }} />Symptômes gênants (≤ 2/5)</span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2">
              <div className="flex flex-col gap-1 rounded-[10px] bg-agon-s2 px-3 py-2">
                <span className={KICK}>Cycles notés</span>
                <span className="agon-mono text-[16px] text-agon-tx">{view.lens.length ? view.lens.join(" · ") : "—"}{view.lens.length > 0 && <span className="text-[12px] text-agon-tx3"> j</span>}</span>
              </div>
              <div className="flex flex-col gap-1 rounded-[10px] bg-agon-s2 px-3 py-2">
                <span className={KICK}>Règles</span>
                <span className="agon-mono text-[16px] text-agon-tx">{view.periodMean != null ? view.periodMean.toFixed(1).replace(".", ",").replace(",0", "") : "—"}{view.periodMean != null && <span className="text-[12px] text-agon-tx3"> j en moyenne</span>}</span>
              </div>
              <div className="flex flex-col gap-1 rounded-[10px] bg-agon-s2 px-3 py-2">
                <span className={KICK}>Symptômes · 28 j</span>
                <span className="text-[13px] text-agon-tx">{view.tags.length ? view.tags.slice(0, 3).map(([t, n]) => `${CYCLE_TAG_LABEL[t as keyof typeof CYCLE_TAG_LABEL]} ${n}`).join(" · ") : "—"}</span>
              </div>
            </div>
            {intake?.hormonal && <span className="text-[11px] text-agon-tx3">Contraception hormonale : les règles et la longueur des cycles ne se lisent pas comme un cycle naturel (pas d'alerte sur leur absence).</span>}
          </>
        )}
      </div>
      <FemaleAlertsCard athleteId={athleteId} />
    </div>
  );
}

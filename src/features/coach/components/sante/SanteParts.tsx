import type { CSSProperties, ReactNode } from "react";
import { ReferenceLine } from "recharts";
import type { RangeMark } from "@/features/shared/hooks/useSanteRange";
import { C, alpha } from "@/lib/theme";
import { cycleOf } from "./cycleLines";
import { CycleMeans } from "./CycleMeans";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import type { IsoDay } from "@shared/domain/dates";
import { cn } from "@/lib/utils";
import { fmtMinutes } from "@/lib/healthView";
import { nightToClock, type Night, type SantePeriod } from "@/lib/santePeriod";

/** Trait pointillé à gauche d'une colonne qui ouvre un cycle (barres, tunnel du sommeil). */
function MarkLine({ gap, label }: { gap: number; label?: string }) {
  return (
    <div aria-hidden style={{ position: "absolute", top: 0, bottom: 0, left: -gap / 2 - 0.5, borderLeft: `1px dashed ${C.tx2}`, pointerEvents: "none" }}>
      {label && <span style={{ position: "absolute", top: -15, left: 4, fontSize: 10, color: C.tx2, whiteSpace: "nowrap" }}>{label}</span>}
    </div>
  );
}

/** Fond teinté d'une colonne d'un cycle sur deux (couvre aussi l'écart entre colonnes). */
function Band({ gap, on }: { gap: number; on: boolean }) {
  return on ? <div aria-hidden style={{ position: "absolute", top: 0, bottom: 0, left: -gap / 2, right: -gap / 2, background: alpha(C.tx, 0.05), pointerEvents: "none" }} /> : null;
}

/** Titre numéroté des sections de l'onglet Santé (« 03 — Wellness déclaré »). */
export function SanteKicker({ n, children, style }: { n: number; children: ReactNode; style?: CSSProperties }) {
  return (
    <div style={{ fontFamily: "var(--agon-font-data)", fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx2, ...style }}>
      <span style={{ color: C.ac }}>{String(n).padStart(2, "0")} —</span> {children}
    </div>
  );
}

const weekday = (d: IsoDay) => new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short" });

/** Libellé sous une barre : jour de la semaine (≤ 10 barres), sinon le n° du jour une barre sur 7. */
const barLabel = (d: IsoDay, i: number, n: number) => (n <= 10 ? weekday(d) : (n - 1 - i) % 7 === 0 ? d.slice(8) : "");

/**
 * Barres d'une valeur par jour, valeur au-dessus et jour en dessous ; jour sans
 * valeur = « — ». Au-delà de 10 barres (28 j) : valeurs masquées, sauf la dernière.
 */
export function DayBars({ pts, color = C.b, h = 44, max = 100, fmt, bare = false, marks }: { pts: Array<{ day: IsoDay; v: number | null }>; color?: string; h?: number; max?: number; fmt?: (v: number) => string; bare?: boolean; marks?: readonly RangeMark[] }) {
  const many = bare || pts.length > 10;
  const markDays = new Set((marks ?? []).map((m) => m.day));
  const show = (v: number) => (fmt ? fmt(v) : String(Math.round(v)));
  const cycles = (marks?.length ?? 0) > 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${pts.length}, minmax(0, 1fr))`, gap: many ? 2 : 6, alignItems: "end" }}>
      {pts.map((p, i) => {
        const last = i === pts.length - 1;
        return (
          <div key={p.day} title={p.v == null ? undefined : `${p.day.slice(8)}/${p.day.slice(5, 7)} : ${show(p.v)}`} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}>
            {cycles && <Band gap={many ? 2 : 6} on={cycleOf(marks, p.day) % 2 === 1} />}
            {markDays.has(p.day) && i > 0 && <MarkLine gap={many ? 2 : 6} />}
            {!bare && <span style={{ ...MONO, fontSize: 11, color: last ? C.tx : C.tx3, whiteSpace: "nowrap", visibility: many && !last ? "hidden" : "visible" }}>{p.v == null ? "—" : show(p.v)}</span>}
            <div style={{ height: h, width: "100%", display: "flex", alignItems: "flex-end" }}>
              <div style={{ width: "100%", height: p.v == null ? 2 : Math.max(2, (Math.min(p.v, max) / max) * h), borderRadius: many ? 2 : 3, background: p.v == null ? C.brd : color, opacity: last ? 1 : 0.55 }} />
            </div>
            {!bare && <span style={{ fontSize: 11, color: C.tx3, whiteSpace: "nowrap", minHeight: 14 }}>{barLabel(p.day, i, pts.length)}</span>}
          </div>
        );
      })}
    </div>
    <CycleMeans marks={marks} data={pts} fmt={show} />
    </div>
  );
}

/** Choix de la période « Jour · 7 j · 28 j ». */
const PERIOD_OPTIONS: ReadonlyArray<readonly [SantePeriod, string]> = [["day", "Jour"], ["7", "7 j"], ["28", "28 j"]];
export function PeriodTabs({ value, onChange, options = PERIOD_OPTIONS }: { value: SantePeriod; onChange: (p: SantePeriod) => void; options?: ReadonlyArray<readonly [SantePeriod, string]> }) {
  return (
    <div className="flex rounded-[11px] bg-agon-s2 p-[3px] text-[12px]" role="tablist">
      {options.map(([k, l]) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)}
          className={cn("h-[30px] flex-1 cursor-pointer rounded-[8px] border font-[inherit] text-[12px]", value === k ? "border-agon-brd-l bg-agon-s1 text-agon-tx" : "border-transparent bg-transparent text-agon-tx3")}
        >{l}</button>
      ))}
    </div>
  );
}

/**
 * « Tunnel » du sommeil : une barre par nuit du coucher au lever, heures en
 * ordonnée (soir en haut), coucher et lever moyens en pointillés.
 */
export function SleepTunnel({ nights, color = C.b, h = 150, avgBed, avgWake, marks }: { nights: readonly Night[]; color?: string; h?: number; avgBed?: number | null; avgWake?: number | null; marks?: readonly RangeMark[] }) {
  const ts = nights.flatMap((n) => [n.bed, n.wake]).filter((t): t is number => t != null);
  if (!ts.length) return <div style={{ fontSize: 12.5, color: C.tx3 }}>Pas d’heure de coucher ni de lever sur la période.</div>;
  const lo = Math.floor((Math.min(...ts) - 30) / 60) * 60;
  const hi = Math.ceil((Math.max(...ts) + 30) / 60) * 60;
  const y = (t: number) => ((t - lo) / (hi - lo)) * 100;
  const step = hi - lo > 10 * 60 ? 180 : 120;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  const many = nights.length > 10;
  const cycles = (marks?.length ?? 0) > 1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, paddingTop: cycles ? 16 : 0 }}>
      <div style={{ display: "flex", gap: 6 }}>
        <div style={{ position: "relative", width: 34, height: h, flex: "none" }}>
          {ticks.map((t) => (
            <span key={t} style={{ ...MONO, position: "absolute", right: 0, top: `${y(t)}%`, transform: "translateY(-50%)", fontSize: 10, color: C.tx3 }}>{nightToClock(t).replace(":00", " h")}</span>
          ))}
        </div>
        <div style={{ position: "relative", flex: 1, height: h, minWidth: 0 }}>
          {ticks.map((t) => <div key={t} aria-hidden style={{ position: "absolute", left: 0, right: 0, top: `${y(t)}%`, borderTop: `1px solid ${C.brd}` }} />)}
          {[avgBed, avgWake].map((t, i) => t != null && <div key={i} aria-hidden style={{ position: "absolute", left: 0, right: 0, top: `${y(t)}%`, borderTop: `1px dashed ${C.tx3}` }} />)}
          <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: `repeat(${nights.length}, minmax(0, 1fr))`, gap: many ? 2 : 6 }}>
            {nights.map((n, i) => {
              const last = i === nights.length - 1;
              const ok = n.bed != null && n.wake != null && n.wake > n.bed;
              return (
                <div key={n.day} style={{ position: "relative" }} title={ok ? `${n.day.slice(8)}/${n.day.slice(5, 7)} : ${nightToClock(n.bed!)} → ${nightToClock(n.wake!)}${n.durMin != null ? ` · ${fmtMinutes(n.durMin)}` : ""}${n.quality != null ? ` · qualité ${n.quality}/5` : ""}` : undefined}>
                  {cycles && <Band gap={many ? 2 : 6} on={cycleOf(marks, n.day) % 2 === 1} />}
                  {ok && <div style={{ position: "absolute", left: 0, right: 0, top: `${y(n.bed!)}%`, height: `${y(n.wake!) - y(n.bed!)}%`, borderRadius: many ? 2 : 4, background: color, opacity: last ? 1 : 0.6 }} />}
                  {(() => { const m = marks?.find((x) => x.day === n.day); return m ? <MarkLine gap={many ? 2 : 6} label={m.label} /> : null; })()}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <div style={{ width: 34, flex: "none" }} />
        <div style={{ flex: 1, display: "grid", gridTemplateColumns: `repeat(${nights.length}, minmax(0, 1fr))`, gap: many ? 2 : 6 }}>
          {nights.map((n, i) => <span key={n.day} style={{ fontSize: 11, color: C.tx3, textAlign: "center", whiteSpace: "nowrap" }}>{barLabel(n.day, i, nights.length)}</span>)}
        </div>
      </div>
      <CycleMeans marks={marks} data={nights.map((n) => ({ day: n.day, v: n.durMin ?? null }))} fmt={(m) => fmtMinutes(Math.round(m))} />
    </div>
  );
}

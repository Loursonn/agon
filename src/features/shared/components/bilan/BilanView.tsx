/**
 * Bilan de période en lecture : le même rendu chez le coach, chez l'athlète et
 * dans le PDF. Uniquement des classes `agon-*` (variables CSS) : le PDF les
 * repasse en encre sur blanc (`.agon-print` dans index.css).
 */
import type { ReactNode } from "react";
import { ArrowRight, Check } from "lucide-react";
import { fmtDayRange } from "@shared/domain/dates";
import type { BilanWeekResult } from "@shared/domain/bilan";
import { usesWatch, type BilanSnapshot } from "@/lib/bilanShare";

const CARD = "rounded-xl border border-agon-brd bg-agon-s1 px-4 py-3.5 break-inside-avoid";
const nf = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const hours = (h: number | null | undefined) => {
  if (h == null) return "—";
  const min = Math.round(h * 60);
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
};
const withUnit = (v: string, unit: string) => (v === "—" ? v : `${v} ${unit}`);

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={CARD}>
      <h2 className="m-0 mb-2 text-[14px] font-medium text-agon-tx">{title}</h2>
      {children}
    </section>
  );
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className={CARD}>
      <div className="text-[12px] text-agon-tx2">{label}</div>
      <div className="agon-mono mt-1 whitespace-nowrap text-[22px] leading-[1.1] text-agon-tx">{value}</div>
      <div className="mt-1 text-[12px] text-agon-tx2">{note}</div>
    </div>
  );
}

const ROWS: { label: string; cell: (w: BilanWeekResult) => string; show?: (w: BilanWeekResult) => boolean }[] = [
  { label: "Séances", cell: (w) => (w.sessions.attendance.due ? `${w.sessions.attendance.done} / ${w.sessions.attendance.due}` : "—") },
  { label: "Course", cell: (w) => withUnit(nf(w.volume.runKm.real, 1), "km"), show: (w) => w.volume.runKm.real != null },
  { label: "Séries", cell: (w) => nf(w.volume.sets.done), show: (w) => w.volume.sets.done != null },
  { label: "RPE moyen", cell: (w) => nf(w.volume.rpe.avg, 1), show: (w) => w.volume.rpe.avg != null },
  { label: "Wellness", cell: (w) => nf(w.wellness.avg.score), show: (w) => w.wellness.avg.score != null },
  { label: "Sommeil", cell: (w) => hours(w.wellness.avg.sleepH), show: (w) => w.wellness.avg.sleepH != null },
  {
    label: "Bilan de la semaine",
    cell: (w) => (w.reviews && w.reviews.sent.of > 0 ? (w.reviews.sent.n >= w.reviews.sent.of ? "envoyé" : "non") : "—"),
    show: (w) => (w.reviews?.sent.of ?? 0) > 0,
  },
];

export function BilanView({ snapshot }: { snapshot: BilanSnapshot }) {
  const { bilan: b, strengths, levers } = snapshot;
  const a = b.sessions.attendance;
  const { runKm, sets } = b.volume;
  const rows = ROWS.filter((r) => !r.show || b.weeks.some(r.show));
  const { records, tests } = b.progress;
  return (
    <div className="flex flex-col gap-3">
      <Card title="À retenir">
        {strengths.length + levers.length === 0 ? (
          <p className="m-0 text-[13px] text-agon-tx2">Pas encore assez de réponses pour en tirer un point.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13.5px] leading-normal text-agon-tx">
            {strengths.map((t) => (
              <li key={`s-${t.key}`} className="flex gap-2"><Check size={16} aria-label="Point fort" className="mt-0.5 flex-none text-agon-succes" />{t.text}</li>
            ))}
            {levers.map((t) => (
              <li key={`l-${t.key}`} className="flex gap-2"><ArrowRight size={16} aria-label="À améliorer" className="mt-0.5 flex-none text-agon-alerte" />{t.text}</li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 print:grid-cols-4">
        <Metric label="Assiduité" value={a.pct == null ? "—" : `${a.pct} %`} note={a.due ? `${a.done} sur ${a.due} séances` : "aucune séance prévue"} />
        <Metric label="Course" value={withUnit(nf(runKm.real, 1), "km")} note={runKm.planned == null ? "rien de prévu" : `prévu ${nf(runKm.planned, 1)} km`} />
        <Metric label="Séries" value={nf(sets.done)} note={sets.planned == null ? "rien de prévu" : `prévu ${nf(sets.planned)}`} />
        <Metric label="Wellness" value={b.wellness.avg.score == null ? "—" : `${nf(b.wellness.avg.score)} / 100`} note={`rempli ${b.wellness.days.n} j sur ${b.wellness.days.of}`} />
      </div>

      <Card title="Semaine par semaine">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12.5px]">
            <thead>
              <tr>
                <td />
                {b.weeks.map((w) => (
                  <th key={w.week.n} scope="col" title={fmtDayRange(w.week.from, w.week.to)} className="px-1.5 py-1.5 text-right font-medium text-agon-tx2">S{w.week.n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-agon-brd">
                  <th scope="row" className="py-2 pr-1.5 text-left font-normal text-agon-tx2">{r.label}</th>
                  {b.weeks.map((w) => <td key={w.week.n} className="agon-mono whitespace-nowrap px-1.5 py-2 text-right text-agon-tx">{r.cell(w)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {usesWatch(b) && <p className="m-0 mt-2 text-[12px] text-agon-tx2">Une partie des durées et des km vient de la montre.</p>}
      </Card>

      {(records.length > 0 || tests.length > 0) && (
        <Card title="Records et tests">
          <ul className="m-0 flex list-none flex-col p-0 text-[13px] text-agon-tx">
            {records.map((r) => (
              <li key={`r-${r.exercise}`} className="flex justify-between gap-3 border-t border-agon-brd py-2 first:border-t-0">
                <span>{r.exercise}</span>
                <span className="agon-mono whitespace-nowrap">{nf(r.kg, 1)} kg{r.gain != null && <span className="text-agon-succes"> +{nf(r.gain, 1)}</span>}</span>
              </li>
            ))}
            {tests.map((t) => (
              <li key={`t-${t.test}-${t.label}`} className="flex justify-between gap-3 border-t border-agon-brd py-2 first:border-t-0">
                <span>{t.test}{t.label !== t.test && <span className="text-agon-tx2"> · {t.label}</span>}</span>
                <span className="agon-mono whitespace-nowrap">
                  {nf(t.value, 2)}{t.unit ? ` ${t.unit}` : ""}{t.previous != null && <span className="text-agon-tx2"> (avant {nf(t.previous, 2)})</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

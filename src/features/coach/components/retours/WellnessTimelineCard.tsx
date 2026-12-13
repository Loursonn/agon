/**
 * Frise wellness (Retours › Wellness › Détails) : un seul axe de dates pour
 * ressenti, douleur, courbatures, malade et alertes, piloté par 7 j / 28 j /
 * 3 mois (3 mois : une colonne par semaine). Un clic sur un jour (ou une
 * semaine) ouvre son détail sous la frise ; par défaut, le dernier jour saisi.
 */
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { C, alpha, token } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { DOMS_LEVEL_COLOR, DOMS_LEVEL_LABEL } from "@/lib/bodyZones";
import { GRID_ITEMS, type GridItem } from "@/lib/coachWellness";
import { PAIN_SIGNAL, type Timeline, type TimelineColumn, type Tone } from "@/lib/wellnessTimeline";
import { WELLNESS_ITEM_LABEL } from "@shared/domain/wellness";
import { frDate } from "@/features/shared/components/ordi/ordiStyles";
import type { RangeMark } from "@/features/shared/hooks/useSanteRange";

const ITEM_NAME: Record<GridItem, string> = { ...WELLNESS_ITEM_LABEL, envie: "Envie" };
/** Note 1 → 5 : rouge → vert. */
const NOTE_COLOR = ["", C.r, C.o, C.ac, token("--agon-zone5-2"), C.g];
const TONE: Record<Tone, string> = { green: C.g, orange: C.o, red: C.r };
const PAIN_H = 64;
const WEEKDAY = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

const noteColor = (v: number | null) => (v == null ? null : NOTE_COLOR[Math.min(5, Math.max(1, Math.round(v)))]);
const scoreColor = (s: number | null) => (s == null ? null : noteColor(s / 20 + 0.5));
const fr1 = (x: number) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const painY = (v: number) => 6 + (1 - v / 10) * (PAIN_H - 12);

function colLabel(c: TimelineColumn, mode: Timeline["mode"], n: number): string {
  const d = new Date(c.from + "T12:00:00");
  if (mode === "week") return `${d.getDate()}/${d.getMonth() + 1}`;
  return n <= 7 ? `${WEEKDAY[d.getDay()]} ${d.getDate()}` : String(d.getDate());
}

function colTitle(c: TimelineColumn, mode: Timeline["mode"]): string {
  return mode === "week" ? `Semaine du ${frDate(c.from, false)} au ${frDate(c.to, false)}` : frDate(c.from, false);
}

function hasData(c: TimelineColumn): boolean {
  return c.entries > 0 || c.pain != null || c.domsLevel != null || c.sickDays > 0;
}

function RowLabel({ children, onClick, open }: { children: ReactNode; onClick?: () => void; open?: boolean }) {
  if (!onClick) return <span className="truncate text-[12px] text-agon-tx2">{children}</span>;
  return (
    <button type="button" onClick={onClick} aria-expanded={open}
      className="flex cursor-pointer items-center gap-1 truncate border-0 bg-transparent p-0 text-left text-[12px] text-agon-tx2">
      {children}<span className="text-[10px] text-agon-tx3">{open ? "▾" : "▸"}</span>
    </button>
  );
}

/** Ligne du panneau de détail : libellé à gauche, contenu à droite. */
function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] items-baseline gap-3 border-t border-agon-brd py-2 first:border-t-0">
      <span className="text-[11.5px] text-agon-tx3">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-agon-tx">{children}</div>
    </div>
  );
}

function Chip({ color, children }: { color?: string | null; children: ReactNode }) {
  return (
    <span className="agon-mono rounded-[6px] px-2 py-[2px] text-[11.5px]"
      style={color ? { background: alpha(color, 0.14), color, border: `1px solid ${alpha(color, 0.35)}` } : { background: C.s2, color: C.tx2 }}>
      {children}
    </span>
  );
}

function DayDetail({ c, mode }: { c: TimelineColumn; mode: Timeline["mode"] }) {
  const week = mode === "week";
  return (
    <div className="mt-3 rounded-[12px] border border-agon-brd bg-agon-bg px-3.5 py-2">
      <div className="flex items-baseline justify-between gap-2 pb-1">
        <span className="text-[13.5px] font-medium text-agon-tx">{colTitle(c, mode)}</span>
        {week && <span className="text-[11.5px] text-agon-tx3">{c.entries} saisie{c.entries > 1 ? "s" : ""} sur 7 jours</span>}
      </div>
      {!hasData(c) ? (
        <div className="py-2 text-[12.5px] text-agon-tx3">Pas de wellness rempli{week ? " cette semaine" : " ce jour-là"}.</div>
      ) : (
        <>
          <DetailRow label={week ? "Ressenti moyen" : "Ressenti"}>
            {c.score == null ? <span className="text-agon-tx3">—</span> : <Chip color={scoreColor(c.score)}>{Math.round(c.score)}/100</Chip>}
            {GRID_ITEMS.map((it) => c.items[it] != null && (
              <span key={it} className="text-[12px] text-agon-tx2">
                {ITEM_NAME[it]} <span className="agon-mono" style={{ color: noteColor(c.items[it]) ?? undefined }}>{fr1(c.items[it]!)}/5</span>
              </span>
            ))}
          </DetailRow>
          <DetailRow label={week ? "Douleur max" : "Douleur"}>
            {c.pain == null ? <span className="text-agon-tx3">—</span> : <Chip color={c.painTone ? TONE[c.painTone] : null}>{c.pain}/10</Chip>}
            {c.painZones.length > 0 ? c.painZones.map((z) => <span key={z} className="text-[12px] text-agon-tx2">{z}</span>)
              : c.pain === 0 ? <span className="text-[12px] text-agon-tx3">aucune douleur</span> : null}
            {c.painTone === "red" && <span className="text-[12px] text-agon-erreur">4 ou plus deux jours de suite</span>}
          </DetailRow>
          <DetailRow label="Courbatures">
            {c.domsLevel == null ? <span className="text-[12px] text-agon-tx3">aucune</span> : (
              <>
                <Chip color={DOMS_LEVEL_COLOR[c.domsLevel]}>{DOMS_LEVEL_LABEL[c.domsLevel]}{week ? ` · ${c.domsDays} j` : ""}</Chip>
                <span className="text-[12px] text-agon-tx2">{c.domsZones.join(", ")}</span>
                {c.domsWorkouts.length > 0 && <span className="text-[12px] text-agon-tx3">après {c.domsWorkouts.map((w) => `« ${w} »`).join(", ")}</span>}
              </>
            )}
          </DetailRow>
          {c.sickDays > 0 && (
            <DetailRow label="Malade"><Chip color={C.r}>{week ? `${c.sickDays} jour${c.sickDays > 1 ? "s" : ""}` : "oui"}</Chip></DetailRow>
          )}
          {c.alert && (
            <DetailRow label="Sous l’habitude">
              {c.alertTexts.map((t) => <Chip key={t} color={c.alert === "red" ? C.r : C.o}>{t}</Chip>)}
            </DetailRow>
          )}
        </>
      )}
    </div>
  );
}

/** `domsDetail` : contenu du menu dépliant « Courbatures », affiché seulement si le jour (ou la semaine) cliqué en a. */
export function WellnessTimelineCard({ timeline, domsDetail, marks = [] }: { timeline: Timeline; domsDetail?: (c: TimelineColumn) => ReactNode; marks?: readonly RangeMark[] }) {
  const [openItems, setOpenItems] = useState(false);
  const { columns: cols, mode } = timeline;
  const n = cols.length;
  const small = n <= 7;
  const week = mode === "week";
  const lastWithData = (() => { for (let i = n - 1; i >= 0; i--) if (hasData(cols[i])) return i; return n - 1; })();
  const [sel, setSel] = useState<number>(lastWithData);
  // Changement de période : on revient sur le dernier jour (ou la dernière semaine) saisi.
  useEffect(() => setSel(lastWithData), [mode, n, lastWithData]);
  const selected = cols[Math.min(sel, n - 1)];

  const tpl = { gridTemplateColumns: `128px repeat(${n}, minmax(0, 1fr))` };
  const segs: string[] = [];
  cols.forEach((c, i) => {
    const p = cols[i - 1];
    if (c.pain != null && p?.pain != null) segs.push(`M${50 + (i - 1) * 100},${painY(p.pain)} L${50 + i * 100},${painY(c.pain)}`);
  });
  const area = cols.every((c) => c.pain == null) ? null : segs.join(" ");

  const pick = (i: number) => () => setSel(i);
  const ring = (i: number): CSSProperties => (i === sel ? { boxShadow: `0 0 0 1.5px ${C.tx}` } : {});
  const cellBase = "flex cursor-pointer items-center justify-center rounded-[4px] border-0 p-0";
  // Début de chaque cycle : colonne qui le contient, trait pointillé et nom au-dessus.
  const cycleCols = marks
    .map((m) => ({ ...m, i: cols.findIndex((c) => c.from <= m.day && m.day <= c.to) }))
    .filter((m) => m.i >= 0);

  return (
    <div className="rounded-[14px] border border-agon-brd bg-agon-s1 px-4 py-3.5">
      <div className="relative grid items-center gap-x-[3px] gap-y-[5px]" style={tpl}>
        {cycleCols.length > 0 && (<>
          <div aria-hidden className="pointer-events-none absolute inset-0 grid gap-x-[3px]" style={tpl}>
            {cycleCols.map((m, k) => k % 2 === 1 && <div key={`b${m.day}`} className="-mx-[1.5px]" style={{ gridColumn: `${m.i + 2} / ${(cycleCols[k + 1]?.i ?? n) + 2}`, gridRow: 1, background: alpha(C.tx, 0.05) }} />)}
            {cycleCols.map((m) => m.i > 0 && <div key={m.day} className="-ml-[2px] border-l border-dashed" style={{ gridColumn: m.i + 2, gridRow: 1, borderColor: C.tx2 }} />)}
          </div>
          <span />
          {cycleCols.map((m, k) => (
            <span key={m.day} className="truncate pl-1 text-[10.5px] text-agon-tx2" style={{ gridColumn: `${m.i + 2} / ${(cycleCols[k + 1]?.i ?? n) + 2}` }}>
              {m.label}
              {cycleCols.length > 1 && (() => {
                // Moyennes du cycle : ressenti et douleur sur ses colonnes.
                const part = cols.slice(m.i, cycleCols[k + 1]?.i ?? n);
                const avg = (xs: Array<number | null>) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, x) => a + x, 0) / v.length : null; };
                const sc = avg(part.map((c) => c.score)); const pn = avg(part.map((c) => c.pain));
                return <span className="text-agon-tx3"> · ressenti <span className="agon-mono text-agon-tx">{sc == null ? "—" : Math.round(sc)}</span> · douleur <span className="agon-mono text-agon-tx">{pn == null ? "—" : pn.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</span></span>;
              })()}
            </span>
          ))}
        </>)}
        {/* Ressenti /100 et, dépliées, les 6 questions /5 */}
        <RowLabel onClick={() => setOpenItems((o) => !o)} open={openItems}>Ressenti</RowLabel>
        {cols.map((c, i) => (
          <button key={c.from} type="button" onClick={pick(i)} aria-label={`${colTitle(c, mode)}, ressenti ${c.score == null ? "non rempli" : Math.round(c.score)}`}
            className={cn(cellBase, "agon-mono h-[18px] text-[10px] text-agon-bg")}
            style={{ background: c.score != null ? alpha(scoreColor(c.score)!, 0.8) : C.s2, ...ring(i) }}>
            {small && c.score != null ? Math.round(c.score) : null}
          </button>
        ))}
        {openItems && GRID_ITEMS.map((it) => (
          <Fragment key={it}>
            <span className="truncate pl-2.5 text-[11px] text-agon-tx3">{ITEM_NAME[it]}</span>
            {cols.map((c, i) => {
              const v = c.items[it];
              return (
                <button key={c.from} type="button" onClick={pick(i)} aria-label={`${colTitle(c, mode)}, ${ITEM_NAME[it]} ${v == null ? "—" : fr1(v)}`}
                  className={cn(cellBase, "h-[12px]")} style={{ background: v != null ? alpha(noteColor(v)!, 0.8) : C.s2, ...ring(i) }} />
              );
            })}
          </Fragment>
        ))}

        {/* Douleur : courbe 0-10 avec la valeur sur chaque point */}
        <div className="flex flex-col gap-0.5">
          <RowLabel>Douleur</RowLabel>
          <span className="agon-mono text-[9.5px] text-agon-tx3">0 → 10{week ? " · max sem." : ""}</span>
        </div>
        <div className="relative" style={{ gridColumn: `2 / span ${n}`, height: PAIN_H }}>
          <svg viewBox={`0 0 ${n * 100} ${PAIN_H}`} preserveAspectRatio="none" className="absolute inset-0 block size-full" aria-hidden>
            {[0, 5, 10].map((v) => (
              <line key={v} x1={0} x2={n * 100} y1={painY(v)} y2={painY(v)} stroke={alpha(C.tx3, 0.18)} vectorEffect="non-scaling-stroke" />
            ))}
            <rect x={0} width={n * 100} y={painY(10)} height={painY(PAIN_SIGNAL) - painY(10)} fill={alpha(C.o, 0.06)} />
            <line x1={0} x2={n * 100} y1={painY(PAIN_SIGNAL)} y2={painY(PAIN_SIGNAL)} stroke={alpha(C.o, 0.45)} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            {area && <path d={area} fill="none" stroke={C.tx2} strokeWidth={1.75} vectorEffect="non-scaling-stroke" />}
          </svg>
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {cols.map((c, i) => (
              <button key={c.from} type="button" onClick={pick(i)}
                aria-label={`${colTitle(c, mode)}, douleur ${c.pain == null ? "non renseignée" : `${c.pain} sur 10`}`}
                className={cn("relative cursor-pointer border-0 bg-transparent p-0", i === sel && "rounded-[4px]")}
                style={i === sel ? { background: alpha(C.tx, 0.06) } : undefined}>
                {c.pain != null && (
                  <>
                    <span className="agon-mono absolute left-1/2 -translate-x-1/2 text-[10px] leading-none"
                      style={{ top: Math.max(0, painY(c.pain) - 15), color: c.painTone ? TONE[c.painTone] : C.tx3 }}>
                      {c.pain}
                    </span>
                    <span className="absolute left-1/2 size-[8px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{ top: painY(c.pain), background: c.painTone ? TONE[c.painTone] : C.tx3, boxShadow: `0 0 0 2px ${C.s1}` }} />
                  </>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Courbatures : niveau max (jours concernés en vue semaine) */}
        <RowLabel>Courbatures</RowLabel>
        {cols.map((c, i) => (
          <button key={c.from} type="button" onClick={pick(i)}
            aria-label={`${colTitle(c, mode)}, courbatures ${c.domsLevel ? DOMS_LEVEL_LABEL[c.domsLevel].toLowerCase() : "aucune"}`}
            className={cn(cellBase, "agon-mono h-[18px] text-[10px] text-agon-bg")}
            style={{ background: c.domsLevel ? alpha(DOMS_LEVEL_COLOR[c.domsLevel], 0.85) : C.s2, ...ring(i) }}>
            {c.domsLevel ? (week ? c.domsDays : c.domsLevel) : null}
          </button>
        ))}

        {/* Malade et alertes : un repère seulement quand il y a quelque chose */}
        <RowLabel>Malade</RowLabel>
        {cols.map((c, i) => (
          <button key={c.from} type="button" onClick={pick(i)} aria-label={`${colTitle(c, mode)}, ${c.sickDays ? "malade" : "pas malade"}`}
            className="flex h-[14px] cursor-pointer items-center justify-center border-0 bg-transparent p-0">
            {c.sickDays > 0 && <span className="size-[8px] rounded-full" style={{ background: C.r }} />}
          </button>
        ))}
        <RowLabel>Alertes</RowLabel>
        {cols.map((c, i) => (
          <button key={c.from} type="button" onClick={pick(i)} aria-label={`${colTitle(c, mode)}, ${c.alert ? "ressenti sous l’habitude" : "pas d’alerte"}`}
            className="flex h-[14px] cursor-pointer items-center justify-center border-0 bg-transparent p-0">
            {c.alert && <span className="size-[8px] rotate-45 rounded-[1px]" style={{ background: c.alert === "red" ? C.r : C.o }} />}
          </button>
        ))}

        {/* Axe des dates */}
        <span />
        {cols.map((c, i) => (
          <button key={c.from} type="button" onClick={pick(i)}
            className={cn("agon-mono cursor-pointer truncate border-0 bg-transparent p-0 text-center text-[9.5px]", i === sel ? "font-bold text-agon-tx" : "text-agon-tx3")}>
            {week && i % 2 === 1 && i !== sel ? "" : colLabel(c, mode, n)}
          </button>
        ))}
      </div>

      {selected && <DayDetail c={selected} mode={mode} />}
      {selected && selected.domsLevel != null && domsDetail && (
        <details className="mt-2 rounded-[12px] border border-agon-brd bg-agon-bg px-3.5 py-2.5">
          <summary className="cursor-pointer text-[12.5px] text-agon-tx">Courbatures · {colTitle(selected, mode)} : après la séance et par zone</summary>
          <div className="mt-3">{domsDetail(selected)}</div>
        </details>
      )}

      <div className="mt-2.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-agon-tx3">
        <span>Cliquez sur un jour pour son détail.</span>
        <span className="inline-flex items-center gap-1"><span className="h-0 w-3 border-t border-dashed" style={{ borderColor: C.o }} />douleur 4 = signal du feu</span>
        <span className="inline-flex items-center gap-1">courbatures :
          {([1, 2, 3] as const).map((l) => <span key={l} className="inline-flex items-center gap-0.5"><span className="size-2.5 rounded-[3px]" style={{ background: DOMS_LEVEL_COLOR[l] }} />{DOMS_LEVEL_LABEL[l].toLowerCase()}</span>)}
        </span>
        <span className="inline-flex items-center gap-1"><span className="size-2 rotate-45 rounded-[1px]" style={{ background: C.o }} />ressenti sous l’habitude</span>
        {week && <span>3 mois : une colonne par semaine.</span>}
      </div>
    </div>
  );
}

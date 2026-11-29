/**
 * Frise wellness (Retours › Wellness › Détails) : un seul axe de dates pour
 * ressenti, douleur, courbatures, malade et alertes, piloté par 7 j / 28 j /
 * 3 mois (3 mois : une colonne par semaine). Le détail de chaque case est au
 * survol, pour garder la frise légère.
 */
import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { C, alpha, token } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { DOMS_LEVEL_COLOR, DOMS_LEVEL_LABEL } from "@/lib/bodyZones";
import { GRID_ITEMS, type GridItem } from "@/lib/coachWellness";
import { PAIN_SIGNAL, type Timeline, type TimelineColumn, type Tone } from "@/lib/wellnessTimeline";
import { WELLNESS_ITEM_LABEL } from "@shared/domain/wellness";
import { frDate } from "@/features/shared/components/ordi/ordiStyles";

const ITEM_NAME: Record<GridItem, string> = { ...WELLNESS_ITEM_LABEL, envie: "Envie" };
/** Note 1 → 5 : rouge → vert. */
const NOTE_COLOR = ["", C.r, C.o, C.ac, token("--agon-zone5-2"), C.g];
const TONE: Record<Tone, string> = { green: C.g, orange: C.o, red: C.r };
const PAIN_H = 40;
const WEEKDAY = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

const noteColor = (v: number | null) => (v == null ? null : NOTE_COLOR[Math.min(5, Math.max(1, Math.round(v)))]);
const scoreColor = (s: number | null) => (s == null ? null : noteColor(s / 20 + 0.5));
const fr1 = (x: number) => x.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

function colLabel(c: TimelineColumn, mode: Timeline["mode"], n: number): string {
  const d = new Date(c.from + "T12:00:00");
  if (mode === "week") return `${d.getDate()}/${d.getMonth() + 1}`;
  return n <= 7 ? `${WEEKDAY[d.getDay()]} ${d.getDate()}` : String(d.getDate());
}

function colTitle(c: TimelineColumn, mode: Timeline["mode"]): string {
  return mode === "week" ? `Semaine du ${frDate(c.from, false)} · ${c.entries} saisie${c.entries > 1 ? "s" : ""}` : frDate(c.from, false);
}

function Cell({ color, title, children, style }: { color: string | null; title: string; children?: ReactNode; style?: CSSProperties }) {
  return (
    <span title={title} className="agon-mono flex h-[18px] items-center justify-center rounded-[4px] text-[10px] text-agon-bg"
      style={{ background: color ? alpha(color, 0.8) : C.s2, ...style }}>
      {children}
    </span>
  );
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

export function WellnessTimelineCard({ timeline }: { timeline: Timeline }) {
  const [openItems, setOpenItems] = useState(false);
  const { columns: cols, mode } = timeline;
  const n = cols.length;
  const small = n <= 7;
  const week = mode === "week";
  const tpl = { gridTemplateColumns: `128px repeat(${n}, minmax(0, 1fr))` };
  const yOf = (v: number) => 5 + (1 - v / 10) * (PAIN_H - 10);
  const segs: string[] = [];
  cols.forEach((c, i) => {
    const p = cols[i - 1];
    if (c.pain != null && p?.pain != null) segs.push(`M${50 + (i - 1) * 100},${yOf(p.pain)} L${50 + i * 100},${yOf(c.pain)}`);
  });

  return (
    <div className="rounded-[14px] border border-agon-brd bg-agon-s1 px-4 py-3.5">
      <div className="grid items-center gap-x-[3px] gap-y-[5px]" style={tpl}>
        {/* Ressenti /100 et, dépliées, les 6 questions /5 */}
        <RowLabel onClick={() => setOpenItems((o) => !o)} open={openItems}>Ressenti</RowLabel>
        {cols.map((c) => (
          <Cell key={c.from} color={scoreColor(c.score)} title={`${colTitle(c, mode)} · ${c.score == null ? "pas de saisie" : `${Math.round(c.score)}/100`}`}>
            {small && c.score != null ? Math.round(c.score) : null}
          </Cell>
        ))}
        {openItems && GRID_ITEMS.map((it) => (
          <Fragment key={it}>
            <span className="truncate pl-2.5 text-[11px] text-agon-tx3">{ITEM_NAME[it]}</span>
            {cols.map((c) => {
              const v = c.items[it];
              return (
                <Cell key={c.from} color={noteColor(v)} title={`${colTitle(c, mode)} · ${ITEM_NAME[it]} ${v == null ? "—" : `${fr1(v)}/5`}`} style={{ height: 12 }}>
                  {null}
                </Cell>
              );
            })}
          </Fragment>
        ))}

        {/* Douleur : courbe 0-10, points à la couleur du feu */}
        <RowLabel>Douleur</RowLabel>
        <div className="relative" style={{ gridColumn: `2 / span ${n}`, height: PAIN_H }}>
          <svg viewBox={`0 0 ${n * 100} ${PAIN_H}`} preserveAspectRatio="none" className="absolute inset-0 block size-full" aria-hidden>
            <line x1={0} x2={n * 100} y1={yOf(PAIN_SIGNAL)} y2={yOf(PAIN_SIGNAL)} stroke={alpha(C.o, 0.35)} strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
            {segs.map((d) => <path key={d} d={d} fill="none" stroke={C.tx2} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />)}
          </svg>
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {cols.map((c) => (
              <span key={c.from} className="relative" title={`${colTitle(c, mode)} · douleur ${c.pain == null ? "—" : `${c.pain}/10`}${c.painZones.length ? ` · ${c.painZones.join(", ")}` : ""}`}>
                {c.pain != null && (
                  <span className="absolute left-1/2 size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{ top: yOf(c.pain), background: c.painTone ? TONE[c.painTone] : C.tx3 }} />
                )}
              </span>
            ))}
          </div>
        </div>
        {small && (
          <>
            <span />
            {cols.map((c) => (
              <span key={c.from} className="agon-mono -mt-1 text-center text-[10.5px]" style={{ color: c.painTone ? TONE[c.painTone] : C.tx3 }}>
                {c.pain == null ? "—" : c.pain}
              </span>
            ))}
          </>
        )}

        {/* Courbatures : niveau max (jours concernés en vue semaine) */}
        <RowLabel>Courbatures</RowLabel>
        {cols.map((c) => (
          <Cell key={c.from} color={c.domsLevel ? DOMS_LEVEL_COLOR[c.domsLevel] : null}
            title={`${colTitle(c, mode)} · ${c.domsLevel ? `${DOMS_LEVEL_LABEL[c.domsLevel].toLowerCase()}${week ? ` · ${c.domsDays} j` : ""} · ${c.domsZones.join(", ")}` : "aucune"}`}>
            {week && c.domsDays ? c.domsDays : null}
          </Cell>
        ))}

        {/* Malade et alertes : un repère seulement quand il y a quelque chose */}
        <RowLabel>Malade</RowLabel>
        {cols.map((c) => (
          <span key={c.from} className="flex h-[12px] items-center justify-center" title={c.sickDays ? `${colTitle(c, mode)} · malade${week ? ` ${c.sickDays} j` : ""}` : undefined}>
            {c.sickDays > 0 && <span className="size-[7px] rounded-full" style={{ background: C.r }} />}
          </span>
        ))}
        <RowLabel>Alertes</RowLabel>
        {cols.map((c) => (
          <span key={c.from} className="flex h-[12px] items-center justify-center" title={c.alert ? `${colTitle(c, mode)} · ${c.alertTexts.join(" · ")}` : undefined}>
            {c.alert && <span className="size-[7px] rotate-45 rounded-[1px]" style={{ background: c.alert === "red" ? C.r : C.o }} />}
          </span>
        ))}

        {/* Axe des dates */}
        <span />
        {cols.map((c, i) => (
          <span key={c.from} className="agon-mono truncate text-center text-[9.5px] text-agon-tx3">
            {week && i % 2 === 1 ? "" : colLabel(c, mode, n)}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-agon-tx3">
        <span>Survolez une case pour le détail.</span>
        <span className={cn("inline-flex items-center gap-1")}><span className="h-0 w-3 border-t border-dashed" style={{ borderColor: C.o }} />douleur 4 = signal du feu</span>
        <span className="inline-flex items-center gap-1"><span className="size-2 rotate-45 rounded-[1px]" style={{ background: C.o }} />ressenti sous l’habitude</span>
        <span className="inline-flex items-center gap-1"><span className="size-2.5 rounded-[3px]" style={{ background: C.s2 }} />pas de saisie</span>
        {week && <span>3 mois : une colonne par semaine (douleur la plus forte, jours de courbatures).</span>}
      </div>
    </div>
  );
}

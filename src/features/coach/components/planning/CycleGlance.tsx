/**
 * Le cycle en un coup d'œil, au-dessus de la frise (appel du 22/12) : une
 * colonne par semaine, une accolade par bloc, le type de semaine, les séances
 * jalon, puis l'intensité et les volumes prévus. Clic sur une semaine : son
 * détail. Clic sur une accolade : décaler le bloc. Lecture du prévu seul.
 */
import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FlaskConical, Star, Trophy } from "lucide-react";
import { addMonths, format, parseISO, startOfMonth } from "date-fns";
import { fr } from "date-fns/locale";
import { addDays, localIsoDay } from "@shared/domain/dates";
import type { PlannedKmSummary } from "@shared/domain/plannedRunKm";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePlannedLoadWeeks } from "@/features/shared/hooks/useLoadWeeks";
import { usePlannedRunKm } from "@/features/shared/hooks/usePlannedRunKm";
import {
  glancePlan, glanceRange, glanceWeeks,
  type GlanceEvent, type GlancePlan, type GlanceScope, type GlanceWeek, type WeekKind,
} from "@/lib/cycleGlance";
import { DASH, zoneColor } from "@/lib/seance";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/Button";
import { useTimelineData } from "./hooks/useTimelineData";
import { BlockShiftPopover } from "./BlockShiftPopover";
import { PeriodDrawer, type DrawerState } from "./drawers/PeriodDrawer";

const KIND: Record<WeekKind, { label: string; short: string; cls: string }> = {
  start:  { label: "Mise en route", short: "Route", cls: "border-agon-patine/60 bg-agon-patine/15 text-agon-patine" },
  load:   { label: "Charge", short: "Charge", cls: "border-agon-accent/50 bg-agon-accent-doux text-agon-accent" },
  deload: { label: "Décharge", short: "Déch.", cls: "border-agon-info/60 bg-agon-info-doux text-agon-info" },
  test:   { label: "Tests", short: "Tests", cls: "border-agon-type-test/60 bg-agon-type-test/15 text-agon-type-test" },
  race:   { label: "Course", short: "Course", cls: "border-agon-type-competition/60 bg-agon-type-competition/15 text-agon-type-competition" },
};
const KINDS = Object.keys(KIND) as WeekKind[];

const VOLUME = [
  { key: "endurance", label: "Course et ergos", cls: "bg-agon-type-energie" },
  { key: "mixed", label: "Mixte et HYROX", cls: "bg-agon-type-hyrox" },
  { key: "strength", label: "Musculation", cls: "bg-agon-type-muscu" },
] as const;

const BAR_H = 72;
/** Largeur minimale d'une semaine (px) : en dessous, les semaines défilent. */
const MIN_COL = 56;
const dayMonth = (d: string) => format(parseISO(d), "d/MM");
const points = (v: number | null) => (v === null ? DASH : Math.round(v).toLocaleString("fr-FR"));

/** « ≈ » : une partie des km est estimée depuis une durée. */
const kmText = (s: PlannedKmSummary) => (s.km === null ? null : `${s.estimatedKm > 0 ? "≈ " : ""}${Math.round(s.km)} km`);

function Section({ title, legend, children }: { title: string; legend?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-agon-sm">
      {/* Titre calé à gauche même quand les semaines défilent. */}
      <div className="sticky left-0 flex w-fit max-w-full flex-wrap items-center gap-x-agon-md gap-y-agon-xs">
        <h3 className="text-agon-sm font-semibold text-agon-tx">{title}</h3>
        {legend}
      </div>
      {children}
    </section>
  );
}

function Dot({ className, color, children }: { className?: string; color?: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-agon-xs text-agon-xs text-agon-tx2">
      <span className={cn("h-2.5 w-2.5 rounded-sm", className)} style={color ? { background: color } : undefined} />
      {children}
    </span>
  );
}

export function CycleGlance({ athleteId }: { athleteId: string }) {
  const isMobile = useIsMobile();
  const today = localIsoDay();
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<GlanceScope | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<DrawerState | null>(null);
  // Téléphone : le cycle tient dans l'écran ; ordinateur : toute la préparation.
  const scope: GlanceScope = chosen ?? (isMobile ? "cycle" : "prep");

  // 1. Quelle période ? (même lecture que la frise de l'ordinateur) 2. Ses tests et compétitions.
  const month = startOfMonth(new Date());
  const tree = useTimelineData(open ? athleteId : "", { start: month, end: addMonths(month, 18) });
  const range = useMemo(() => (tree.data ? glanceRange(tree.data, today, scope) : null), [tree.data, today, scope]);
  const full = useTimelineData(range ? athleteId : "", {
    start: parseISO(range?.from ?? today), end: parseISO(range?.to ?? today),
  });
  const load = usePlannedLoadWeeks(range ? athleteId : null, range ? addDays(range.to, -6) : null, range?.weeks ?? 0);
  const km = usePlannedRunKm(range ? athleteId : null, range?.from ?? today, range?.to ?? today);

  const grid = useMemo(() => {
    if (!range || !tree.data) return null;
    const events: GlanceEvent[] = [
      ...(full.data?.tests ?? []).map((t) => ({ id: t.id, label: t.title || "Test", day: t.date, kind: "test" as const })),
      ...(full.data?.competitions ?? []).map((c) => ({ id: c.id, label: c.name, day: c.date, kind: "competition" as const })),
    ];
    return glanceWeeks(tree.data, range, events, today);
  }, [range, tree.data, full.data, today]);
  const plans = useMemo(() => {
    const by = new Map((load.data?.weeks ?? []).map((w) => [w.from, glancePlan(w.sessions)]));
    return (monday: string): GlancePlan | null => by.get(monday) ?? null;
  }, [load.data]);

  const failed = tree.isError || full.isError;
  const maxPoints = Math.max(1, ...(grid?.weeks ?? []).map((w) => plans(w.monday)?.points ?? 0));
  const cols = { gridTemplateColumns: `repeat(${range?.weeks ?? 1}, minmax(0, 1fr))` };
  const week = grid?.weeks.find((w) => w.monday === selected) ?? null;

  return (
    <div className="mb-agon-lg rounded-lg border border-agon-brd bg-agon-s1 font-ui text-agon-tx">
      <div className="flex flex-wrap items-center justify-between gap-agon-md px-agon-md py-agon-md md:px-5">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-10 items-center gap-agon-sm text-left">
          {open ? <ChevronDown size={16} className="text-agon-tx3" /> : <ChevronRight size={16} className="text-agon-tx3" />}
          <span>
            <span className="block text-agon-base font-bold">Le cycle en un coup d'œil</span>
            {open && range && (
              <span className="block text-agon-xs text-agon-tx3">
                {range.label} · {format(parseISO(range.from), "d MMM", { locale: fr })} au {format(parseISO(range.to), "d MMM yyyy", { locale: fr })}
              </span>
            )}
          </span>
        </button>
        {open && range && !range.fallback && (
          <div role="group" aria-label="Période affichée" className="flex rounded-md border border-agon-brd-l p-0.5">
            {([["prep", "Préparation"], ["cycle", "Cycle"]] as const).map(([k, label]) => (
              <button
                key={k} type="button" aria-pressed={scope === k}
                onClick={() => { setChosen(k); setSelected(null); }}
                className={cn("min-h-8 rounded px-agon-md text-agon-xs font-semibold", scope === k ? "bg-agon-accent-doux text-agon-accent" : "text-agon-tx2 hover:text-agon-tx")}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {open && failed && (
        <div className="flex flex-wrap items-center gap-agon-md px-agon-md pb-agon-md text-agon-sm text-agon-tx2 md:px-5">
          Le cycle n'a pas pu être chargé.
          <Button size="sm" variant="secondary" onClick={() => { void tree.refetch(); void full.refetch(); }}>Réessayer</Button>
        </div>
      )}
      {open && !failed && !grid && <div className="mx-agon-md mb-agon-md h-40 animate-pulse rounded-md bg-agon-s2 md:mx-5" />}

      {open && !failed && grid && range && (
        <div className="overflow-x-auto px-agon-md pb-agon-md md:px-5">
          <div className="flex flex-col gap-agon-lg" style={{ minWidth: range.weeks * MIN_COL }}>
            <div className="flex flex-col gap-agon-xs">
              {/* Accolades : un bloc, ses semaines. */}
              <div className="grid gap-x-1" style={cols}>
                {grid.blocks.map((b) => (
                  <div key={`${b.id ?? "vide"}-${b.at}`} style={{ gridColumn: `${b.at + 1} / span ${b.span}` }} className="min-w-0">
                    {b.id && (
                      <BlockShiftPopover block={b} tree={tree.data!} athleteId={athleteId} today={today} onOpen={() => setDrawer({ type: b.level!, id: b.id! })} />
                    )}
                  </div>
                ))}
              </div>
              {/* Semaines */}
              <div className="grid gap-x-1" style={cols}>
                {grid.weeks.map((w) => (
                  <WeekCell key={w.monday} week={w} selected={selected === w.monday} onClick={() => setSelected((s) => (s === w.monday ? null : w.monday))} />
                ))}
              </div>
              <div className="sticky left-0 flex w-fit max-w-full flex-wrap gap-x-agon-md gap-y-agon-xs pt-agon-xs">
                {KINDS.map((k) => (
                  <span key={k} className="flex items-center gap-agon-xs text-agon-xs text-agon-tx2">
                    <span className={cn("h-2.5 w-2.5 rounded-sm border", KIND[k].cls)} />{KIND[k].label}
                  </span>
                ))}
              </div>
            </div>

            <Section title="Séances jalon" legend={<span className="text-agon-xs text-agon-tx3">Tests, compétitions et séance la plus exigeante de la semaine</span>}>
              <div className="grid gap-x-1" style={cols}>
                {grid.weeks.map((w) => <Milestones key={w.monday} week={w} plan={plans(w.monday)} />)}
              </div>
            </Section>

            {load.isError ? (
              <div className="sticky left-0 flex w-fit items-center gap-agon-md text-agon-sm text-agon-tx2">
                Intensité et volumes : lecture impossible.
                <Button size="sm" variant="secondary" onClick={() => void load.refetch()}>Réessayer</Button>
              </div>
            ) : load.isLoading ? (
              <div className="h-32 animate-pulse rounded-md bg-agon-s2" />
            ) : (
              <>
                <Section title="Intensité prévue" legend={<>{[1, 2, 3].map((z) => <Dot key={z} color={zoneColor(z, 3)}>Zone {z}</Dot>)}<span className="text-agon-xs text-agon-tx3">Chiffre : part du temps en Zones 2 et 3 (course, ergos, séances mixtes)</span></>}>
                  <div className="grid gap-x-1" style={cols}>
                    {grid.weeks.map((w) => <IntensityBar key={w.monday} minutes={plans(w.monday)?.minutes ?? null} />)}
                  </div>
                </Section>
                <Section title="Volumes prévus" legend={<>{VOLUME.map((v) => <Dot key={v.key} className={v.cls}>{v.label}</Dot>)}<span className="text-agon-xs text-agon-tx3">Points YOXX, puis km de course</span></>}>
                  <div className="grid gap-x-1" style={cols}>
                    {grid.weeks.map((w) => (
                      <VolumeBar key={w.monday} plan={plans(w.monday)} max={maxPoints} km={kmText(km.between(w.monday, w.sunday))} />
                    ))}
                  </div>
                </Section>
              </>
            )}
          </div>
        </div>
      )}

      {open && week && (
        <WeekDetail
          week={week}
          plan={plans(week.monday)}
          sessions={load.data?.weeks.find((w) => w.from === week.monday)?.sessions ?? []}
          onOpen={week.microId ? () => setDrawer({ type: "microcycle", id: week.microId! }) : undefined}
        />
      )}

      {drawer && tree.data && (
        <PeriodDrawer
          state={drawer}
          onClose={() => setDrawer(null)}
          data={tree.data}
          athleteId={athleteId}
          rangeStart={format(month, "yyyy-MM-dd")}
          rangeEnd={format(addMonths(month, 18), "yyyy-MM-dd")}
        />
      )}
    </div>
  );
}

function WeekCell({ week, selected, onClick }: { week: GlanceWeek; selected: boolean; onClick: () => void }) {
  const main = week.kinds[0];
  const names = week.kinds.map((k) => KIND[k].label).join(", ");
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Semaine du ${dayMonth(week.monday)}${names ? ` : ${names}` : ""}${week.isCurrent ? ", en cours" : ""}`}
      title={names || undefined}
      onClick={onClick}
      className={cn(
        "flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-md border px-0.5 py-agon-xs text-center transition-colors hover:brightness-110",
        main ? KIND[main].cls : "border-dashed border-agon-brd-l text-agon-tx3",
        (selected || week.isCurrent) && "ring-2 ring-inset",
        selected ? "ring-agon-tx" : week.isCurrent && "ring-agon-accent",
      )}
    >
      <span className="text-agon-sm font-bold">{week.rank ? `S${week.rank}` : DASH}</span>
      <span className="font-data text-[11px] text-agon-tx2">{dayMonth(week.monday)}</span>
      {week.kinds.map((k) => <span key={k} className="max-w-full truncate text-[11px] font-medium leading-tight">{KIND[k].short}</span>)}
    </button>
  );
}

function Milestones({ week, plan }: { week: GlanceWeek; plan: GlancePlan | null }) {
  const row = "flex min-w-0 items-start gap-1 text-[11px] leading-tight";
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {week.events.map((e) => (
        <span key={e.id} title={`${e.label} · ${dayMonth(e.day)}`} className={cn(row, "font-semibold", e.kind === "test" ? "text-agon-type-test" : "text-agon-type-competition")}>
          {e.kind === "test" ? <FlaskConical size={11} className="mt-px shrink-0" /> : <Trophy size={11} className="mt-px shrink-0" />}
          <span className="line-clamp-2 min-w-0 break-words">{e.label}</span>
        </span>
      ))}
      {plan?.key && (
        <span title={`${plan.key.label} · ${dayMonth(plan.key.day)}`} className={cn(row, "text-agon-tx2")}>
          <Star size={11} className="mt-px shrink-0 text-agon-accent" />
          <span className="line-clamp-2 min-w-0 break-words">{plan.key.label}</span>
        </span>
      )}
      {week.events.length === 0 && !plan?.key && <span className="text-center text-[11px] text-agon-tx3">{DASH}</span>}
    </div>
  );
}

function IntensityBar({ minutes }: { minutes: GlancePlan["minutes"] }) {
  if (!minutes) return <div className="flex items-end justify-center text-[11px] text-agon-tx3" style={{ height: BAR_H + 18 }}>{DASH}</div>;
  const total = minutes[0] + minutes[1] + minutes[2];
  const share = minutes.map((m) => Math.round((m / total) * 100));
  const text = share.map((s, i) => `Zone ${i + 1} : ${s} %`).join(", ");
  return (
    <div role="img" aria-label={text} title={text} className="flex flex-col items-center gap-1">
      <div className="flex w-full max-w-10 flex-col-reverse gap-0.5 overflow-hidden rounded-sm" style={{ height: BAR_H }}>
        {minutes.map((m, i) => m > 0 && <span key={i} style={{ flex: m, background: zoneColor(i + 1, 3) }} />)}
      </div>
      {/* Le chiffre utile d'une semaine à l'autre : la part au-dessus de la Zone 1. */}
      <span className="font-data text-[11px] text-agon-tx2">{100 - share[0]} %</span>
    </div>
  );
}

function VolumeBar({ plan, max, km }: { plan: GlancePlan | null; max: number; km: string | null }) {
  const total = plan?.points ?? null;
  const text = total === null || !plan ? "Rien de prévu" : VOLUME.map((v) => `${v.label} : ${points(plan.volume[v.key])}`).join(", ");
  return (
    <div role="img" aria-label={`${text}${km ? `, ${km}` : ""}`} title={text} className="flex min-w-0 flex-col items-center gap-1">
      <div className="flex w-full max-w-10 flex-col justify-end" style={{ height: BAR_H }}>
        {plan && total !== null && total > 0 && (
          <div className="flex flex-col-reverse gap-0.5 overflow-hidden rounded-sm" style={{ height: Math.max(3, (total / max) * BAR_H) }}>
            {VOLUME.map((v) => plan.volume[v.key] > 0 && <span key={v.key} className={v.cls} style={{ flex: plan.volume[v.key] }} />)}
          </div>
        )}
      </div>
      <span className="font-data text-[11px] text-agon-tx">{points(total)}</span>
      <span className="max-w-full truncate font-data text-[11px] text-agon-tx3">{km ?? DASH}</span>
    </div>
  );
}

function WeekDetail({ week, plan, sessions, onOpen }: {
  week: GlanceWeek;
  plan: GlancePlan | null;
  sessions: Array<{ id: string; day: string; label: string; planned: number | null }>;
  onOpen?: () => void;
}) {
  const sorted = [...sessions].sort((a, b) => a.day.localeCompare(b.day));
  return (
    <div className="border-t border-agon-brd px-agon-md py-agon-md md:px-5">
      <div className="mb-agon-sm flex flex-wrap items-center justify-between gap-agon-sm">
        <div className="text-agon-sm font-semibold">
          Semaine du {format(parseISO(week.monday), "d MMMM", { locale: fr })}
          <span className="font-normal text-agon-tx2"> · {week.kinds.map((k) => KIND[k].label).join(", ") || "hors bloc"} · {points(plan?.points ?? null)} points prévus</span>
        </div>
        {onOpen && <Button size="sm" variant="secondary" onClick={onOpen}>Ouvrir la semaine</Button>}
      </div>
      {sorted.length === 0 ? (
        <p className="text-agon-sm text-agon-tx3">Aucune séance posée cette semaine.</p>
      ) : (
        <ul className="grid gap-x-agon-lg gap-y-agon-xs md:grid-cols-2">
          {sorted.map((s) => (
            <li key={s.id} className="flex min-w-0 items-baseline gap-agon-sm text-agon-sm">
              <span className="w-16 shrink-0 text-agon-xs capitalize text-agon-tx3">{format(parseISO(s.day), "EEE d", { locale: fr })}</span>
              <span className="min-w-0 flex-1 truncate">{s.label}</span>
              <span className="shrink-0 font-data text-agon-xs text-agon-tx2">{s.planned === null ? DASH : `${points(s.planned)} pts`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

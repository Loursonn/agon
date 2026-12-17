import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Segmented } from "@/features/shared/components/ordi/OrdiUi";
import { CYCLE_LEVEL_NAME, useCycleChoices, type CycleChoice, type CycleLevel } from "@/features/shared/hooks/useSanteRange";
import { fmtDay } from "@shared/domain/dates";
import { cn } from "@/lib/utils";

const LEVELS: { value: CycleLevel; label: string }[] = [{ value: "macro", label: "Macro" }, { value: "meso", label: "Méso" }, { value: "cycle", label: "Cycle" }];
const dayDiff = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;

/**
 * Santé › Chronique, période « Cycle » : menu des cycles par leur nom,
 * le cycle en cours en haut puis les terminés. On en coche un ou plusieurs,
 * « Afficher » applique le choix (rien de coché = le cycle en cours, sinon le plus récent).
 */
export function CyclePicker({ athleteId, level, ids, label, open, onOpenChange, onApply }: {
  athleteId: string;
  level: CycleLevel;
  ids: readonly string[];
  label: string | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onApply: (level: CycleLevel, ids: string[]) => void;
}) {
  const [draftLevel, setDraftLevel] = useState(level);
  const [draft, setDraft] = useState<string[]>([...ids]);
  const { data: choices = [], isLoading } = useCycleChoices(athleteId, draftLevel);
  const current = choices.filter((c) => c.status === "current");
  const past = choices.filter((c) => c.status === "past");

  const openChange = (o: boolean) => {
    if (o) { setDraftLevel(level); setDraft([...ids]); }
    onOpenChange(o);
  };
  const toggle = (id: string) => setDraft((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
  const [, many] = CYCLE_LEVEL_NAME[draftLevel];

  const row = (c: CycleChoice) => {
    const on = draft.includes(c.id);
    return (
      <button key={c.id} type="button" role="checkbox" aria-checked={on} onClick={() => toggle(c.id)}
        className={cn("flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] border px-2.5 py-2 text-left font-[inherit]",
          on ? "border-agon-accent/50 bg-agon-accent-doux" : "border-transparent bg-transparent hover:bg-agon-s2")}>
        <span className={cn("flex h-4 w-4 flex-none items-center justify-center rounded-[4px] border text-[10px]",
          on ? "border-agon-accent bg-agon-accent text-agon-ink" : "border-agon-brd-l")}>{on ? "✓" : ""}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] text-agon-tx">{c.name}</span>
          <span className="agon-mono block text-[11px] text-agon-tx3">{fmtDay(c.start)} → {fmtDay(c.end)} · {dayDiff(c.start, c.end)} j</span>
        </span>
        {c.status === "current" && <span className="flex-none rounded-full bg-agon-accent-doux px-2 py-0.5 text-[10.5px] font-medium text-agon-accent">En cours</span>}
      </button>
    );
  };

  return (
    <Popover open={open} onOpenChange={openChange}>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-[36px] cursor-pointer items-center gap-2 rounded-[10px] border border-agon-brd-l bg-agon-s1 px-3 font-[inherit] text-[12.5px] text-agon-tx">
          <span className="max-w-[260px] truncate">{label ?? "Choisir les cycles"}</span>
          <ChevronDown size={14} className="text-agon-tx3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-[360px] flex-col gap-3 border-agon-brd-l bg-agon-s1 p-3 text-agon-tx">
        <Segmented<CycleLevel> value={draftLevel} options={LEVELS} onChange={(v) => { setDraftLevel(v); setDraft([]); }} width={64} ariaLabel="Niveau du cycle" />
        <div className="flex max-h-[360px] flex-col gap-1 overflow-y-auto">
          {isLoading && <div className="py-3 text-[12.5px] text-agon-tx3">Chargement…</div>}
          {!isLoading && !choices.length && <div className="py-3 text-[12.5px] text-agon-tx3">Aucun {CYCLE_LEVEL_NAME[draftLevel][0]} commencé : à créer dans Planning.</div>}
          {current.length > 0 && <div className="px-1 pt-1 text-[11px] uppercase tracking-wide text-agon-tx3">En cours</div>}
          {current.map(row)}
          {past.length > 0 && <div className="px-1 pt-2 text-[11px] uppercase tracking-wide text-agon-tx3">Terminés · du plus récent au plus ancien</div>}
          {past.map(row)}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-agon-brd pt-2.5">
          <span className="text-[11.5px] text-agon-tx3">{draft.length ? `${draft.length} ${draft.length > 1 ? many : CYCLE_LEVEL_NAME[draftLevel][0]} choisi${draft.length > 1 ? "s" : ""}` : `Rien de coché : le ${current.length ? "cycle en cours" : "plus récent"}`}</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => openChange(false)} className="cursor-pointer rounded-[8px] border border-agon-brd-l bg-transparent px-3 py-1.5 font-[inherit] text-[12.5px] text-agon-tx2">Annuler</button>
            <button type="button" onClick={() => { onApply(draftLevel, draft); onOpenChange(false); }} className="cursor-pointer rounded-[8px] border-none bg-agon-accent px-3 py-1.5 font-[inherit] text-[12.5px] font-medium text-agon-ink">Afficher</button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

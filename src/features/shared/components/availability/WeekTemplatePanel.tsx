import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useSaveWeekDay, useWeekDays } from "@/features/shared/hooks/useWeekDays";
import { cn } from "@/lib/utils";
import { DURATIONS, durationLabel, MOMENTS, WEEK_DAYS, weekDaySummary, type WeekDayPatch, type WeekTemplateDay } from "@/lib/weekTemplate";
import { ChoiceChip } from "./ChoiceChip";

const LABEL = "mb-1.5 text-[12px] text-agon-tx3";

/**
 * « Ma semaine type » : un jour par ligne, chaque choix s'enregistre tout de
 * suite. Même composant pour l'athlète (Profil) et son coach (Planning).
 */
export function WeekTemplatePanel({ athleteId }: { athleteId: string }) {
  const { data, isError } = useWeekDays(athleteId);
  const save = useSaveWeekDay(athleteId);
  const [open, setOpen] = useState<number | null>(null);

  if (isError && !data) return <p className="m-0 text-[13px] text-agon-alerte">Semaine type non chargée.</p>;
  if (!data) return <div aria-hidden className="h-[336px] rounded-[14px] bg-agon-s1" />;

  return (
    <div className="overflow-hidden rounded-[14px] border border-agon-brd bg-agon-s1">
      {WEEK_DAYS.map((name, dow) => {
        const day = data.find((d) => d.dow === dow);
        const expanded = open === dow;
        return (
          <div key={name} className={cn(dow > 0 && "border-t border-agon-brd")}>
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen(expanded ? null : dow)}
              className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-none bg-transparent px-4 py-2 text-left font-[inherit] text-agon-tx"
            >
              <span className="w-[84px] flex-none text-[14px] font-medium">{name}</span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate text-[13px]", !day ? "text-agon-tx3" : day.available ? "text-agon-tx2" : "text-agon-alerte")}>
                  {day ? weekDaySummary(day) : "Non renseigné"}
                </span>
                {day?.note && !expanded && <span className="block truncate text-[12px] text-agon-tx3">{day.note}</span>}
              </span>
              <ChevronDown aria-hidden size={16} className={cn("flex-none text-agon-tx3 transition-transform", expanded && "rotate-180")} />
            </button>
            {expanded && (
              <DayEditor
                key={dow}
                name={name}
                day={day}
                onPatch={(p) => save(dow, p)}
                onClear={() => { save(dow, null); setOpen(null); }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function DayEditor({ name, day, onPatch, onClear }: {
  name: string;
  day: WeekTemplateDay | undefined;
  onPatch: (p: WeekDayPatch) => void;
  onClear: () => void;
}) {
  const [note, setNote] = useState(day?.note ?? "");
  return (
    <div role="group" aria-label={name} className="flex flex-col gap-3.5 px-4 pb-4 pt-1">
      <div className="flex flex-wrap gap-2">
        <ChoiceChip on={day?.available === true} onClick={() => onPatch({ available: true })}>Dispo</ChoiceChip>
        <ChoiceChip on={day?.available === false} tone="alerte" onClick={() => onPatch({ available: false })}>Indisponible chaque semaine</ChoiceChip>
      </div>
      {day?.available && (
        <>
          <div>
            <div className={LABEL}>Plutôt</div>
            <div className="flex flex-wrap gap-2">
              {MOMENTS.map((m) => (
                <ChoiceChip key={m.label} on={day.moment === m.value} onClick={() => onPatch({ moment: m.value })}>{m.label}</ChoiceChip>
              ))}
            </div>
          </div>
          <div>
            <div className={LABEL}>Temps disponible, au maximum</div>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((min) => (
                <ChoiceChip key={min} on={day.max_minutes === min} onClick={() => onPatch({ max_minutes: day.max_minutes === min ? null : min })}>
                  {durationLabel(min)}
                </ChoiceChip>
              ))}
            </div>
          </div>
        </>
      )}
      {day && (
        <>
          <label className="block">
            <span className={cn(LABEL, "block")}>Précision, facultatif</span>
            <input
              value={note}
              maxLength={200}
              placeholder="Une semaine sur deux, après 18 h…"
              onChange={(e) => setNote(e.target.value)}
              onBlur={() => { if (note.trim() !== (day.note ?? "")) onPatch({ note }); }}
              className="box-border h-11 w-full rounded-[10px] border border-agon-brd bg-agon-s2 px-3 font-[inherit] text-[16px] text-agon-tx outline-none focus:border-agon-accent md:text-[14px]"
            />
          </label>
          <button type="button" onClick={onClear} className="min-h-11 cursor-pointer self-start border-none bg-transparent p-0 font-[inherit] text-[13px] text-agon-tx3 underline underline-offset-4">
            Effacer ce jour
          </button>
        </>
      )}
    </div>
  );
}

import { useState } from "react";
import { CalendarDays, GraduationCap, Plane, Trash2 } from "lucide-react";
import { LIFE_EVENT_LABEL, type LifeEvent } from "@/types/planning";
import { fmtShortDay } from "./todayUtils";

/** Événement de vie (kiné, voyage, examen…) : titre, dates, suppression avec confirmation. */
export function LifeEventRow({ event, onDelete }: { event: LifeEvent; onDelete?: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const Icon = event.kind === "voyage" ? Plane : event.kind === "examen" ? GraduationCap : CalendarDays;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-3 rounded-xl border border-agon-brd bg-agon-s2 px-3.5 py-2.5">
        <Icon size={18} strokeWidth={1.75} className="flex-none text-agon-tx2" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] text-agon-tx">{event.title}</div>
          <div className="text-[12px] text-agon-tx3">
            {fmtShortDay(event.date_start)}{event.date_end !== event.date_start ? ` → ${fmtShortDay(event.date_end)}` : ""}
            {" · "}{event.unavailable ?? true ? "Indisponible" : LIFE_EVENT_LABEL[event.kind ?? "autre"]}
          </div>
        </div>
        {onDelete && (
          <button
            type="button"
            onClick={() => setConfirm((v) => !v)}
            aria-label={`Supprimer ${event.title}`}
            className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-[8px] border-none bg-transparent text-agon-tx3"
          >
            <Trash2 size={15} />
          </button>
        )}
      </div>
      {confirm && onDelete && (
        <div className="rounded-[10px] border border-agon-rouge/[0.4] px-3 py-2.5">
          <div className="mb-2.5 text-[13px] text-agon-tx2">Supprimer cet événement ? Ton coach ne le verra plus sur le planning.</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="h-11 flex-1 cursor-pointer rounded-[10px] border border-agon-brd-l bg-transparent font-[inherit] text-[13px] text-agon-tx">Annuler</button>
            <button type="button" onClick={() => onDelete(event.id)} className="h-11 flex-1 cursor-pointer rounded-[10px] border border-agon-rouge/[0.4] bg-transparent font-[inherit] text-[13px] font-semibold text-agon-rouge">Supprimer</button>
          </div>
        </div>
      )}
    </div>
  );
}

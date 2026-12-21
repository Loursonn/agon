import { CalendarOff, Trophy } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { competitionDayLabel, LIFE_EVENT_LABEL, type LifeEventKind } from "@/types/planning";
import { LIFE_EVENT_COLOR } from "./calendarConstants";

/**
 * Vue Semaine du planning : compétitions et événements saisis par l'athlète
 * (stage, voyage, examen, soin…), lisibles en tête du jour sans l'ouvrir.
 * Ce ne sont pas des séances : bandeau plein, jamais une carte de séance.
 */
export function DayEventBanners({ events, onOpen }: { events: CalEvent[]; onOpen?: (ev: CalEvent) => void }) {
  if (events.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {events.map((ev) => (ev.type === "competition"
        ? <CompetitionBanner key={ev.id} ev={ev} onOpen={onOpen} />
        : <LifeEventBanner key={ev.id} ev={ev} onOpen={onOpen} />))}
    </div>
  );
}

function CompetitionBanner({ ev, onOpen }: { ev: CalEvent; onOpen?: (ev: CalEvent) => void }) {
  const cancelled = ev.status === "cancelled";
  const label = competitionDayLabel(ev.raw?.type as string | undefined);
  return (
    <button
      type="button"
      onClick={onOpen ? () => onOpen(ev) : undefined}
      title={(cancelled ? "Annulée · " : label + " · ") + ev.title}
      className="flex w-full min-w-0 items-center gap-1.5 rounded-[6px] px-2 py-1 text-left"
      style={{
        background: cancelled ? "transparent" : C.r,
        color: cancelled ? C.tx3 : C.tx,
        border: cancelled ? `1px dashed ${C.brdL}` : undefined,
        textDecoration: cancelled ? "line-through" : undefined,
        cursor: onOpen ? "pointer" : "default",
      }}
    >
      <Trophy size={12} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate text-[11px] font-bold leading-[1.3]">{ev.title}</span>
    </button>
  );
}

function LifeEventBanner({ ev, onOpen }: { ev: CalEvent; onOpen?: (ev: CalEvent) => void }) {
  const kind = (ev.raw?.kind as LifeEventKind | undefined) ?? "autre";
  const unavailable = ev.raw?.unavailable !== false;
  const location = typeof ev.raw?.location === "string" && ev.raw.location ? ev.raw.location : null;
  const kindLabel = LIFE_EVENT_LABEL[kind] ?? LIFE_EVENT_LABEL.autre;
  return (
    <button
      type="button"
      onClick={onOpen ? () => onOpen(ev) : undefined}
      title={[`Événement de l'athlète · ${kindLabel}`, ev.title, location, unavailable ? "Indisponible pour s'entraîner" : null]
        .filter(Boolean).join(" · ")}
      className="flex w-full min-w-0 flex-col rounded-r-[6px] px-2 py-1 text-left"
      style={{
        background: LIFE_EVENT_COLOR + "1f",
        borderLeft: `3px solid ${LIFE_EVENT_COLOR}`,
        cursor: onOpen ? "pointer" : "default",
      }}
    >
      <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.06em]" style={{ color: LIFE_EVENT_COLOR }}>
        {kindLabel}
        {unavailable && (
          <span className="ml-auto inline-flex items-center gap-0.5 normal-case tracking-normal">
            <CalendarOff size={10} /> indispo
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-[11px] leading-[1.3]" style={{ color: C.tx }}>{ev.title}</span>
    </button>
  );
}

import { useState, type ReactNode } from "react";
import { X as XIcon } from "lucide-react";
import { confirmDeleteEvent } from "./calendarUtils";
import { useDeleteCalendarEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { cn } from "@/lib/utils";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";

/** Jour de la semaine (vue Suivi) qui reçoit une séance glissée. `id` = "yyyy-MM-dd", comme DroppableDay. */
export function RetoursDropDay({ date, children }: { date: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: date });
  return (
    <div ref={setNodeRef} className={cn("rounded-[12px]", isOver && "ring-2 ring-agon-accent")}>
      {children}
    </div>
  );
}

/**
 * Séance de la vue Semaine qu'on peut glisser vers un autre jour (mêmes données
 * que DraggableEventChip). Au survol, une bande rouge à droite la supprime,
 * avec « Annuler » pendant quelques secondes.
 */
export function RetoursDragItem({ event, athleteId, coachId, children }: {
  event: CalEvent; athleteId: string; coachId?: string; children: ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const { mutate: del } = useDeleteCalendarEvent();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `cal-event-${event.id}`,
    data: { type: "calendar_event", event },
  });
  const deletable = event.type === "workout" || event.type === "energy" || event.type === "test";
  return (
    <div className="relative" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        className={cn("cursor-grab", isDragging && "opacity-35", hovered && deletable && "pr-[18px]")}
      >
        {children}
      </div>
      {hovered && deletable && !isDragging && (
        <button
          type="button"
          aria-label={`Supprimer ${event.title}`}
          title="Supprimer"
          onClick={(e) => {
            e.stopPropagation();
            if (!confirmDeleteEvent(event)) return;
            del({
              id: event.id,
              type: event.type,
              athleteId,
              coachId,
              sessionId: event.raw?.session_id as string | undefined,
              sessionName: event.title,
              date: event.date,
              status: event.status,
            });
          }}
          className="absolute right-0 top-0 z-[1] flex h-full w-[18px] cursor-pointer items-center justify-center rounded-r-[10px] border-0 bg-agon-erreur/80 p-0 text-agon-tx"
        >
          <XIcon size={10} />
        </button>
      )}
    </div>
  );
}

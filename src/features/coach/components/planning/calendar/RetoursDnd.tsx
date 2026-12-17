import type { ReactNode } from "react";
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

/** Séance de la vue Suivi qu'on peut glisser vers un autre jour (mêmes données que DraggableEventChip). */
export function RetoursDragItem({ event, children }: { event: CalEvent; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `cal-event-${event.id}`,
    data: { type: "calendar_event", event },
  });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn("cursor-grab", isDragging && "opacity-35")}>
      {children}
    </div>
  );
}

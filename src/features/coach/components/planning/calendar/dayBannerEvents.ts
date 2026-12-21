import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";

/** Compétitions et événements de vie d'un jour, dans l'ordre où la vue Semaine les montre. */
export function dayBannerEvents(events: readonly CalEvent[] | undefined): CalEvent[] {
  if (!events) return [];
  return [
    ...events.filter((e) => e.type === "competition"),
    ...events.filter((e) => e.type === "life_event"),
  ];
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  adoptEvent, calendarKeys, chooseCalendar, disconnectCalendar, getCalendarStatus, getExistingEvents, getOwnedCalendars, invalidateCalendar,
} from "@/api/calendar";

/** Adaptateurs React Query de `src/api/calendar.ts`. */

export function useCalendarStatus(coachId: string | null | undefined) {
  return useQuery({
    queryKey: calendarKeys.status(coachId ?? "none"),
    enabled: !!coachId,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // Serveur pas encore à jour : pas d'agenda, sans insister.
    retry: false,
    queryFn: getCalendarStatus,
  });
}

export function useOwnedCalendars(coachId: string, enabled: boolean) {
  return useQuery({ queryKey: calendarKeys.list(coachId), enabled, retry: false, queryFn: getOwnedCalendars });
}

export function useExistingEvents(coachId: string, enabled: boolean) {
  return useQuery({ queryKey: calendarKeys.existing(coachId), enabled, retry: false, staleTime: 0, queryFn: getExistingEvents });
}

export type CalendarAction =
  | { do: "choose"; calendarId: string }
  | { do: "disconnect" }
  | { do: "adopt"; eventId: string; athleteId: string; series: boolean };

export function useCalendarAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: CalendarAction) =>
      a.do === "choose" ? chooseCalendar(a.calendarId) : a.do === "disconnect" ? disconnectCalendar() : adoptEvent(a),
    onSettled: () => { void invalidateCalendar(qc); },
  });
}

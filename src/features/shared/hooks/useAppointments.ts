import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  acceptAppointment, appointmentKeys, bookAppointment, cancelAppointment, declineAppointment, getAppointmentHistory,
  getAthleteAppointments, getBookingSettings, getCoachUpcoming, getConflicts, getFreeSlots, getWeeklySeries, invalidateAppointments,
  isBookingOpen, pauseWeeklySeries, pickSlot, proposeAppointment, resumeWeeklySeries, saveBookingSettings, saveWeeklySeries, stopSeries,
  updateAppointment, type AppointmentDraft, type BookingSettings, type WeeklyDraft,
} from "@/api/appointments";
import { invalidateCalendar, syncCalendar, type SyncTarget } from "@/api/calendar";
import { appointmentVisibility, appointmentWindow, openAppointment, subscribeAppointmentWindow } from "@/lib/appointmentWindow";
import { deviceTimezone } from "@/lib/appointments";

/** Adaptateurs React Query de `src/api/appointments.ts`. */

// L'autre peut répondre à tout moment : relu au retour dans l'app.
const LIVE = { staleTime: 60_000, refetchOnWindowFocus: true } as const;

export function useAthleteAppointments(athleteId: string | null | undefined) {
  return useQuery({
    ...LIVE,
    queryKey: appointmentKeys.list(athleteId ?? "none"),
    enabled: !!athleteId,
    queryFn: () => getAthleteAppointments(athleteId!),
  });
}

export function useCoachUpcoming(coachId: string | null | undefined) {
  return useQuery({
    ...LIVE,
    queryKey: appointmentKeys.coachUpcoming(coachId ?? "none"),
    enabled: !!coachId,
    queryFn: () => getCoachUpcoming(coachId!),
  });
}

export function useAppointmentHistory(athleteId: string, id: string) {
  return useQuery({ queryKey: appointmentKeys.history(athleteId, id), queryFn: () => getAppointmentHistory(id) });
}

export function useBookingOpen(coachId: string | null) {
  return useQuery({
    queryKey: appointmentKeys.open(coachId ?? "none"),
    enabled: !!coachId,
    staleTime: 10 * 60_000,
    // Serveur pas encore à jour : on garde le lien Calendly, sans insister.
    retry: false,
    queryFn: () => isBookingOpen(coachId!),
  });
}

/** Agenda du coach relu d'abord, quatre secondes au plus : au-delà, la dernière lecture suffit. */
const calendarFirst = (target: SyncTarget) =>
  Promise.race([syncCalendar(target), new Promise<void>((done) => setTimeout(done, 4000))]);

/** Toujours relus : une heure affichée a pu être prise entre-temps. */
export function useFreeSlots(target: { appointmentId: string } | { coachId: string }) {
  return useQuery({
    queryKey: appointmentKeys.slots("appointmentId" in target ? target.appointmentId : target.coachId),
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: true,
    queryFn: async () => { await calendarFirst(target); return getFreeSlots(target); },
  });
}

export function useConflicts(startsAt: string | null, minutes: number, exclude: string | null) {
  return useQuery({
    queryKey: appointmentKeys.conflicts(startsAt ?? "none", minutes, exclude),
    enabled: !!startsAt,
    staleTime: 30_000,
    queryFn: () => getConflicts(startsAt!, minutes, exclude),
  });
}

export function useBookingSettings(coachId: string | null | undefined) {
  return useQuery({
    queryKey: appointmentKeys.settings(coachId ?? "none"),
    enabled: !!coachId,
    queryFn: () => getBookingSettings(coachId!),
  });
}

export function useWeeklySeries(coachId: string | null | undefined) {
  return useQuery({
    queryKey: appointmentKeys.series(coachId ?? "none"),
    enabled: !!coachId,
    queryFn: () => getWeeklySeries(coachId!),
  });
}

function useWrite<V>(mutationFn: (v: V) => Promise<void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    // Même après un refus : l'écran montre un état dépassé.
    onSettled: () => { void invalidateAppointments(qc); },
  });
}

export const useSaveBookingSettings = (coachId: string) => useWrite((s: BookingSettings) => saveBookingSettings(coachId, s));

export type AppointmentAction =
  | { do: "accept"; id: string }
  | { do: "decline"; id: string; note: string | null }
  | { do: "pick"; id: string; startsAt: string }
  | { do: "book"; coachId: string; startsAt: string }
  | { do: "cancel"; id: string }
  | { do: "propose"; coachId: string; athleteId: string; draft: AppointmentDraft; weekly: boolean }
  | { do: "update"; id: string; draft: AppointmentDraft }
  | { do: "stop"; seriesId: string }
  | { do: "weekly"; coachId: string; athleteId: string; seriesId: string | null; draft: WeeklyDraft }
  | { do: "pause"; coachId: string; seriesId: string; resume: string | null }
  | { do: "resume"; coachId: string; seriesId: string };

function runAction(a: AppointmentAction): Promise<unknown> {
  switch (a.do) {
    case "accept": return acceptAppointment(a.id);
    case "decline": return declineAppointment(a.id, a.note);
    case "pick": return pickSlot(a.id, a.startsAt);
    case "book": return bookAppointment(a.coachId, a.startsAt);
    case "cancel": return cancelAppointment(a.id);
    case "propose": return proposeAppointment(a.athleteId, a.draft, deviceTimezone(), a.weekly);
    case "update": return updateAppointment(a.id, a.draft);
    case "stop": return stopSeries(a.seriesId);
    case "weekly": return saveWeeklySeries(a.athleteId, a.seriesId, a.draft);
    case "pause": return pauseWeeklySeries(a.seriesId, a.resume);
    case "resume": return resumeWeeklySeries(a.seriesId);
  }
}

/** Toutes les écritures d'un rendez-vous : un seul envoi à la fois par écran. */
export function useAppointmentAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: runAction,
    onSuccess: (_, a) => {
      // Sans attendre : la réponse est enregistrée, l'agenda du coach suit.
      const target: SyncTarget | null = "id" in a ? { appointmentId: a.id } : "coachId" in a ? { coachId: a.coachId } : null;
      if (target) void syncCalendar(target).then(() => invalidateCalendar(qc));
    },
    // Même après un refus : l'écran montre un état dépassé.
    onSettled: () => { void invalidateAppointments(qc); },
  });
}

/** Fenêtre ouverte dans l'app (src/lib/appointmentWindow.ts). */
export function useAppointmentWindow() {
  const state = useSyncExternalStore(subscribeAppointmentWindow, appointmentWindow);
  useEffect(() => {
    const onChange = () => appointmentVisibility(document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return state;
}

/** Clic sur une notification : `?rdv=<id>` ouvre le rendez-vous, puis quitte l'adresse. */
export function useAppointmentFromUrl(enabled = true): void {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const id = params.get("rdv");
  const consume = useCallback(() => {
    setParams((prev) => { const next = new URLSearchParams(prev); next.delete("rdv"); return next; }, { replace: true });
  }, [setParams]);
  useEffect(() => {
    if (!enabled || !id) return;
    void invalidateAppointments(qc);
    openAppointment(id);
    consume();
  }, [enabled, id, qc, consume]);
}

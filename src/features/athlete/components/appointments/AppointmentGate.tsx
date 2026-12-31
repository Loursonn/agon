import type { ReactNode } from "react";
import { closeAppointmentWindow, postponeAppointment } from "@/lib/appointmentWindow";
import { liveStatus, pendingProposals } from "@/lib/appointments";
import { useAppointmentFromUrl, useAppointmentWindow, useAthleteAppointments } from "@/features/shared/hooks/useAppointments";
import { AppointmentSheet } from "./AppointmentSheet";

/**
 * Fenêtre de rendez-vous de l'athlète : s'ouvre seule sur une proposition sans
 * réponse, ou depuis une carte ou une notification. Une seule fenêtre à la
 * fois : `children` (« Active tes notifications ») attend son tour.
 */
export function AppointmentGate({ athleteId, children }: { athleteId: string | null | undefined; children?: ReactNode }) {
  const { data = [], isPending, fetchStatus } = useAthleteAppointments(athleteId);
  const { openId, later } = useAppointmentWindow();
  useAppointmentFromUrl();

  const opened = openId ? data.find((a) => a.id === openId) : undefined;
  const shown = opened ?? pendingProposals(data).find((a) => !later.has(a.id));
  if (shown) {
    return (
      <AppointmentSheet
        key={shown.id} a={shown}
        onClose={() => (liveStatus(shown) === "propose" ? postponeAppointment(shown.id) : closeAppointmentWindow())}
      />
    );
  }
  // Première lecture en cours : attendre plutôt que montrer deux fenêtres d'affilée.
  return isPending && fetchStatus === "fetching" ? null : <>{children}</>;
}

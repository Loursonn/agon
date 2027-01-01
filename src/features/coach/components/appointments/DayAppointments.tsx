import type { Appointment } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { openAppointment } from "@/lib/appointmentWindow";
import { AppointmentCard } from "@/features/shared/components/appointments/appointmentUi";

/** Rendez-vous d'un jour du planning ; celui d'un autre coach porte son prénom. */
export function DayAppointments({ list, variant = "row" }: { list: Appointment[]; variant?: "row" | "column" | "month" }) {
  const { user } = useAuth();
  if (list.length === 0) return null;
  return (
    <>
      {list.map((a) => (
        <AppointmentCard
          key={a.id} a={a} stacked={variant === "column"} dense={variant === "month"} onOpen={() => openAppointment(a.id)}
          label={a.coach_id !== user?.id ? a.coach_name ?? "autre coach" : undefined}
        />
      ))}
    </>
  );
}

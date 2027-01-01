import { toast } from "sonner";
import { appointmentWhen } from "@/lib/appointments";
import { useAppointmentAction } from "@/features/shared/hooks/useAppointments";
import { Dialog } from "@/ui/Dialog";
import { SlotPicker } from "./SlotPicker";

/** « + » d'un jour : réserver un appel dans les créneaux ouverts par le coach. */
export function BookSlotDialog({ coachId, date, onClose }: { coachId: string; date?: string; onClose: () => void }) {
  const action = useAppointmentAction();
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Rendez-vous avec ton coach" description="Choisis une heure : l'appel est confirmé tout de suite.">
      <SlotPicker
        target={{ coachId }} date={date}
        onPick={async (startsAt) => {
          await action.mutateAsync({ do: "book", coachId, startsAt });
          toast.success(`C'est noté : ${appointmentWhen(startsAt)}`);
          onClose();
        }}
      />
    </Dialog>
  );
}

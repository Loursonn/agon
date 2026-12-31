import { useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { closeAppointmentWindow } from "@/lib/appointmentWindow";
import { localISO } from "@/lib/date";
import { useAppointmentFromUrl, useAppointmentWindow, useAthleteAppointments, useCoachUpcoming } from "@/features/shared/hooks/useAppointments";
import { Dialog } from "@/ui/Dialog";
import { AppointmentForm } from "./AppointmentForm";
import { CoachAppointmentDialog } from "./CoachAppointmentDialog";

const firstName = (p: { first_name?: string | null; full_name?: string | null } | undefined) =>
  p?.first_name?.trim() || p?.full_name?.trim().split(" ")[0] || "ton athlète";

/**
 * Seul endroit de l'espace coach qui affiche la fenêtre d'un rendez-vous :
 * accueil, planning, fiche athlète et notifications l'ouvrent par
 * `openAppointment` / `openProposal`.
 */
export function CoachAppointmentHost() {
  const { user, athletes, hiddenAthletes } = useAuth();
  const { athleteId } = useParams<{ athleteId: string }>();
  const { openId, propose } = useAppointmentWindow();
  useAppointmentFromUrl();
  const mine = useCoachUpcoming(openId ? user?.id : null);
  const theirs = useAthleteAppointments(openId ? athleteId : null);

  if (propose) {
    return (
      <Dialog open onOpenChange={(o) => { if (!o) closeAppointmentWindow(); }} title={`Rendez-vous avec ${propose.athleteName}`}>
        <AppointmentForm athleteId={propose.athleteId} day={localISO()} onDone={closeAppointmentWindow} />
      </Dialog>
    );
  }
  const a = openId ? [...(theirs.data ?? []), ...(mine.data ?? [])].find((x) => x.id === openId) : undefined;
  if (!a) return null;
  return (
    <CoachAppointmentDialog
      key={a.id} a={a} onClose={closeAppointmentWindow}
      athleteName={firstName([...athletes, ...hiddenAthletes].find((p) => p.id === a.athlete_id))}
    />
  );
}

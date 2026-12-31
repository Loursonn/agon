import { useParams } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { closeAppointmentWindow } from "@/lib/appointmentWindow";
import { localISO } from "@/lib/date";
import { useAppointmentFromUrl, useAppointmentWindow, useAthleteAppointments, useCoachUpcoming } from "@/features/shared/hooks/useAppointments";
import { Dialog } from "@/ui/Dialog";
import { AppointmentForm } from "./AppointmentForm";
import { CoachAppointmentDialog } from "./CoachAppointmentDialog";
import { WeeklyDialog } from "./WeeklyDialog";
import { firstName } from "./firstName";

/**
 * Seul endroit de l'espace coach qui affiche la fenêtre d'un rendez-vous :
 * accueil, planning, fiche athlète et notifications l'ouvrent par
 * `openAppointment` / `openProposal` / `openWeekly`.
 */
export function CoachAppointmentHost() {
  const { user, athletes, hiddenAthletes } = useAuth();
  const { athleteId } = useParams<{ athleteId: string }>();
  const { openId, propose, weekly } = useAppointmentWindow();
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
  if (weekly) return <WeeklyDialog key={weekly.athleteId} {...weekly} onClose={closeAppointmentWindow} />;
  const a = openId ? [...(theirs.data ?? []), ...(mine.data ?? [])].find((x) => x.id === openId) : undefined;
  if (!a) return null;
  return (
    <CoachAppointmentDialog
      key={a.id} a={a} onClose={closeAppointmentWindow}
      athleteName={firstName([...athletes, ...hiddenAthletes].find((p) => p.id === a.athlete_id))}
    />
  );
}

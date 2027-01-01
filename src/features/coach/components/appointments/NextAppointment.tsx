import { CalendarClock, CalendarPlus, Copy, Repeat, Video } from "lucide-react";
import type { Appointment } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { openAppointment, openProposal, openWeekly } from "@/lib/appointmentWindow";
import { appointmentWhenShort, joinUrl, nextAppointment } from "@/lib/appointments";
import { useAthleteAppointments, useWeeklySeries } from "@/features/shared/hooks/useAppointments";
import { AppointmentStatusTag } from "@/features/shared/components/appointments/appointmentUi";
import { copyLink } from "@/features/shared/components/appointments/copyLink";
import { pauseState, rhythmText } from "@/lib/weeklySeries";
import { localISO } from "@/lib/date";
import { cn } from "@/lib/utils";

const SMALL = "inline-flex min-h-8 flex-none cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[8px] border border-agon-brd-l bg-transparent px-2.5 font-[inherit] text-[12px] text-agon-tx2 no-underline hover:text-agon-tx";

/**
 * « Prochain rdv sam. 9 janv., 10 h », son état, copier le lien, rejoindre ; ou
 * « Aucun rdv » et un raccourci pour en proposer un. À poser hors du bouton de
 * la ligne : aucun de ces gestes n'ouvre la fiche de l'athlète.
 */
export function NextAppointmentLine({ next, athleteId, athleteName, className }: {
  next: Appointment | null | undefined; athleteId: string; athleteName: string; className?: string;
}) {
  if (!next) {
    return (
      <div className={cn("flex flex-wrap items-center gap-2 text-[12px] text-agon-tx3", className)}>
        <CalendarClock size={14} aria-hidden className="flex-none" />
        Aucun rdv
        <button type="button" onClick={() => openProposal(athleteId, athleteName)} aria-label={`Proposer un rendez-vous à ${athleteName}`} className={SMALL}>
          <CalendarPlus size={13} aria-hidden /> Proposer
        </button>
      </div>
    );
  }
  const url = joinUrl(next);
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <button
        type="button" onClick={() => openAppointment(next.id)}
        className="inline-flex min-h-8 min-w-0 cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left font-[inherit] text-[12.5px] text-agon-tx"
      >
        <CalendarClock size={14} aria-hidden className="flex-none text-agon-tx2" />
        <span>{next.status === "refuse" ? "Rdv du" : "Prochain rdv"} {appointmentWhenShort(next.starts_at)}</span>
        <AppointmentStatusTag a={next} />
      </button>
      {url && (
        <>
          <button type="button" onClick={() => void copyLink(url)} className={SMALL}><Copy size={13} aria-hidden /> Copier le lien</button>
          <a href={url} target="_blank" rel="noopener noreferrer" className={SMALL}><Video size={13} aria-hidden /> Rejoindre</a>
        </>
      )}
    </div>
  );
}

/** En haut de la fiche athlète. Rien sur la fiche du coach lui-même. */
export function AthleteNextAppointment({ athleteId, athleteName, className }: { athleteId: string | undefined; athleteName: string; className?: string }) {
  const { user } = useAuth();
  const self = !athleteId || athleteId === user?.id;
  const { data, isSuccess } = useAthleteAppointments(self ? null : athleteId);
  const weekly = useWeeklySeries(self ? null : user?.id).data?.find((s) => s.athlete_id === athleteId);
  if (self || !isSuccess) return null;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-1", className)}>
      <NextAppointmentLine next={nextAppointment(data.filter((a) => a.coach_id === user?.id))} athleteId={athleteId} athleteName={athleteName} />
      <button type="button" onClick={() => openWeekly(athleteId, athleteName)} className={SMALL}>
        <Repeat size={13} aria-hidden /> {weekly ? `${rhythmText(weekly)}${pauseState(weekly, localISO()) ? " · en pause" : ""}` : "Point hebdo"}
      </button>
    </div>
  );
}

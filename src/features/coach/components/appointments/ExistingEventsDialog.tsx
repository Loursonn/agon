import { useMemo, useState } from "react";
import { toast } from "sonner";
import { calendarErrorMessage, type ExistingEvent } from "@/api/calendar";
import { useAuth } from "@/hooks/useAuth";
import { useCalendarAction, useExistingEvents } from "@/features/shared/hooks/useCalendar";
import { appointmentWhen } from "@/lib/appointments";
import { namesInTitle, splitExisting } from "@/lib/calendar";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Select } from "@/ui/Select";

interface Person { id: string; firstName: string; name: string }

/**
 * Rendez-vous que le coach avait déjà dans son agenda. Il dit à qui est chacun :
 * un prénom reconnu est une piste, jamais un choix fait à sa place.
 */
export function ExistingEventsDialog({ coachId, onClose }: { coachId: string; onClose: () => void }) {
  const { athletes, hiddenAthletes, user } = useAuth();
  const { data, isPending, isError, error, refetch } = useExistingEvents(coachId, true);
  const [all, setAll] = useState(false);
  const people = useMemo<Person[]>(() => [...athletes, ...hiddenAthletes].filter((a) => a.id !== user?.id).map((a) => {
    const name = [a.first_name, a.last_name].filter(Boolean).join(" ").trim() || a.full_name?.trim() || "Athlète";
    return { id: a.id, firstName: a.first_name?.trim() || name.split(" ")[0], name };
  }).sort((a, b) => a.name.localeCompare(b.name, "fr")), [athletes, hiddenAthletes, user?.id]);
  const { likely, others } = splitExisting(data ?? [], people);
  const shown = all ? [...likely, ...others] : likely;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Relier mes rendez-vous existants">
      <div className="flex flex-col gap-4">
        <p className="m-0 text-[13px] leading-normal text-agon-tx2">
          Dis à quel athlète appartient chaque rendez-vous. Rien n'est créé en double ni supprimé. S'il n'est pas marqué ✅, l'athlète reçoit une demande de confirmation. Pour une série, une demande par semaine.
        </p>
        {isPending && <p className="m-0 py-4 text-center text-[14px] text-agon-tx3">Lecture de ton agenda…</p>}
        {isError && (
          <div className="flex flex-col items-start gap-3 text-[14px] text-agon-tx2">
            {calendarErrorMessage(error)}
            <Button variant="secondary" onClick={() => void refetch()}>Réessayer</Button>
          </div>
        )}
        {data && shown.length === 0 && (
          <p className="m-0 text-[14px] text-agon-tx2">{data.length === 0 ? "Rien à relier dans les 60 prochains jours." : "Aucun autre rendez-vous au prénom d'un de tes athlètes."}</p>
        )}
        {shown.length > 0 && (
          <ul className="m-0 flex list-none flex-col divide-y divide-agon-brd rounded-[12px] border border-agon-brd p-0">
            {shown.map((e) => <Row key={e.master_id ?? e.event_id} e={e} people={people} />)}
          </ul>
        )}
        {!all && others.length > 0 && <Button variant="ghost" block onClick={() => setAll(true)}>Voir le reste de l'agenda ({others.length})</Button>}
      </div>
    </Dialog>
  );
}

function Row({ e, people }: { e: ExistingEvent; people: Person[] }) {
  const action = useCalendarAction();
  const [athleteId, setAthleteId] = useState<string>();
  const hints = namesInTitle(e.title, people);
  const series = e.master_id !== null;

  const link = async () => {
    if (!athleteId) return;
    try {
      await action.mutateAsync({ do: "adopt", eventId: e.event_id, athleteId, series });
      toast.success(`Relié à ${people.find((p) => p.id === athleteId)?.name}`);
    } catch (err) {
      toast.error(calendarErrorMessage(err));
    }
  };

  return (
    <li className="flex flex-col gap-2 px-3 py-3">
      <div className="min-w-0">
        <div className="break-words text-[14px] font-medium text-agon-tx">{e.title || "Sans titre"}</div>
        <div className="mt-0.5 text-[12.5px] text-agon-tx2">{series ? "Chaque semaine, à partir du " : "Une seule fois, "}{appointmentWhen(e.from)}</div>
      </div>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <Select
            aria-label={`Athlète pour ${e.title || "cet événement"}`} value={athleteId} onValueChange={setAthleteId}
            placeholder={hints.length === 1 ? `${hints[0].name} ?` : "Quel athlète ?"}
            options={[...hints, ...people.filter((p) => !hints.includes(p))].map((p) => ({ value: p.id, label: p.name }))}
          />
        </div>
        <Button disabled={!athleteId || action.isPending} onClick={() => void link()}>{action.isPending ? "…" : "Relier"}</Button>
      </div>
    </li>
  );
}

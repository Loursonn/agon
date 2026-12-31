import { useState } from "react";
import { AlertTriangle, CalendarCheck2 } from "lucide-react";
import { toast } from "sonner";
import { calendarErrorMessage, startGoogleCalendar, type CalendarStatus } from "@/api/calendar";
import { useCalendarAction, useCalendarStatus, useOwnedCalendars } from "@/features/shared/hooks/useCalendar";
import { appointmentWhenShort } from "@/lib/appointments";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Select } from "@/ui/Select";
import { ExistingEventsDialog } from "./ExistingEventsDialog";
import { Field } from "./fields";

const TEXT = "m-0 text-[13px] leading-normal text-agon-tx2";

/** Paramètres › Rendez-vous › Google Agenda : connecter, choisir l'agenda, reprendre l'existant, déconnecter. */
export function GoogleCalendarCard({ coachId }: { coachId: string }) {
  const { data, isError, isPending } = useCalendarStatus(coachId);
  if (isPending) return null;
  if (isError) return <p className="m-0 text-[13px] text-agon-alerte">État de l'agenda non chargé : vérifie ta connexion.</p>;
  if (!data) {
    return (
      <div className="flex flex-col gap-3">
        <p className={TEXT}>
          Tes rendez-vous s'écrivent dans ton agenda, et ce qui y est déjà bloque l'heure pour tes athlètes. Ils n'en voient jamais le contenu. Facultatif : tout marche aussi sans.
        </p>
        <ConnectButton label="Connecter Google Agenda" />
      </div>
    );
  }
  return <Connected coachId={coachId} status={data} />;
}

function ConnectButton({ label }: { label: string }) {
  const [leaving, setLeaving] = useState(false);
  const connect = async () => {
    setLeaving(true);
    try {
      window.location.assign(await startGoogleCalendar(window.location.origin));
    } catch (e) {
      toast.error(calendarErrorMessage(e));
      setLeaving(false);
    }
  };
  return <Button className="self-start" disabled={leaving} onClick={() => void connect()}>{leaving ? "Ouverture de Google…" : label}</Button>;
}

function Connected({ coachId, status }: { coachId: string; status: CalendarStatus }) {
  const action = useCalendarAction();
  const lost = status.status === "reconnect";
  const calendars = useOwnedCalendars(coachId, !lost);
  const [dialog, setDialog] = useState<"existing" | "disconnect" | null>(null);

  const choose = async (calendarId: string) => {
    try {
      await action.mutateAsync({ do: "choose", calendarId });
      toast.success("Agenda choisi : tes rendez-vous à venir s'y écrivent");
    } catch (e) {
      toast.error(calendarErrorMessage(e));
    }
  };
  const disconnect = async () => {
    try {
      await action.mutateAsync({ do: "disconnect" });
      setDialog(null);
      toast.success("Google Agenda déconnecté");
    } catch (e) {
      toast.error(calendarErrorMessage(e));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {lost ? (
        <>
          <p role="status" className="m-0 flex items-start gap-2 text-[13px] leading-normal text-agon-tx">
            <AlertTriangle size={16} aria-hidden className="mt-0.5 flex-none text-agon-alerte" />
            Agenda pas à jour : Google a coupé l'accès. Rien n'est perdu dans Agon, reconnecte-le pour que tout s'y réécrive.
          </p>
          <ConnectButton label="Reconnecter" />
        </>
      ) : (
        <>
          <Field label="Agenda utilisé">
            {calendars.isError ? <span className="text-[13px] text-agon-alerte">{calendarErrorMessage(calendars.error)}</span> : (
              <Select
                aria-label="Agenda utilisé" value={status.calendar_id ?? undefined} placeholder={calendars.isPending ? "Chargement…" : "Choisis un agenda"}
                disabled={calendars.isPending || action.isPending} onValueChange={(v) => { if (v !== status.calendar_id) void choose(v); }}
                options={(calendars.data ?? []).map((c) => ({ value: c.id, label: c.primary ? `${c.name} (principal)` : c.name }))}
              />
            )}
          </Field>
          {status.calendar_id && <State status={status} />}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {!lost && status.calendar_id && <Button variant="secondary" onClick={() => setDialog("existing")}>Relier mes rendez-vous existants</Button>}
        <Button variant="ghost" onClick={() => setDialog("disconnect")}>Déconnecter</Button>
      </div>

      {dialog === "existing" && <ExistingEventsDialog coachId={coachId} onClose={() => setDialog(null)} />}
      <Dialog open={dialog === "disconnect"} onOpenChange={(o) => { if (!o) setDialog(null); }} title="Déconnecter Google Agenda ?">
        <div className="flex flex-col gap-3">
          <p className={TEXT}>
            Les événements déjà écrits restent dans ton agenda, mais ne suivront plus. Agon oublie tes heures prises : tes athlètes pourront réserver sur tes autres engagements.
          </p>
          <Button variant="danger" block disabled={action.isPending} onClick={() => void disconnect()}>Déconnecter</Button>
          <Button variant="ghost" block onClick={() => setDialog(null)}>Garder</Button>
        </div>
      </Dialog>
    </div>
  );
}

function State({ status }: { status: CalendarStatus }) {
  if (status.late) {
    return (
      <p role="status" className="m-0 flex items-start gap-2 text-[13px] leading-normal text-agon-tx">
        <AlertTriangle size={16} aria-hidden className="mt-0.5 flex-none text-agon-alerte" />
        <span>
          Agenda pas à jour. {status.pending > 0 && `${status.pending} rendez-vous à y écrire. `}
          Les réponses sont bien dans Agon, un nouvel essai part toutes les cinq minutes.
        </span>
      </p>
    );
  }
  return (
    <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-agon-tx2">
      <CalendarCheck2 size={16} aria-hidden className="flex-none text-agon-accent" />
      {status.last_pull_at ? `À jour, relu ${appointmentWhenShort(status.last_pull_at)}` : "Première lecture en cours…"}
    </p>
  );
}

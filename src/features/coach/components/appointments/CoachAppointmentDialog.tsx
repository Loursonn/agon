import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { appointmentErrorMessage, type Appointment, type AppointmentEvent } from "@/api/appointments";
import { appointmentWhen, appointmentWhenShort, joinUrl, liveStatus } from "@/lib/appointments";
import { useAppointmentAction, useAppointmentHistory, type AppointmentAction } from "@/features/shared/hooks/useAppointments";
import { AppointmentMode, AppointmentStatusTag, JoinButton } from "@/features/shared/components/appointments/appointmentUi";
import { copyLink } from "@/features/shared/components/appointments/copyLink";
import { openWeekly } from "@/lib/appointmentWindow";
import { useAuth } from "@/hooks/useAuth";
import { localISO } from "@/lib/date";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { AppointmentForm } from "./AppointmentForm";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** « Léa a choisi un autre créneau (avant : sam. 9 janv., 10 h) ». */
function historyLine(e: AppointmentEvent, athleteId: string, athlete: string, me: string | undefined): string {
  const who = e.actor_id === athleteId ? athlete : e.actor_id === me ? "Toi" : e.actor_id ? "L'autre coach" : "Agon";
  const mine = who === "Toi";
  const before = e.old_starts_at ? ` (avant : ${appointmentWhenShort(e.old_starts_at)})` : "";
  switch (e.action) {
    case "propose": return `${who} : ${appointmentWhenShort(e.starts_at)} proposé`;
    case "accepte": return `${who} : « Je serai là »`;
    case "refuse": return `${who} : pas disponible`;
    case "choisit": return `${who} : ${appointmentWhenShort(e.starts_at)} choisi${before}`;
    case "reserve": return `${who} : ${appointmentWhenShort(e.starts_at)} réservé`;
    case "deplace": return `${who} : déplacé au ${appointmentWhenShort(e.starts_at)}${before}`;
    case "annule": return mine ? "Toi : annulé" : `${who} : annulé`;
    case "passe": return "Rendez-vous passé";
  }
}

function History({ a, athleteName }: { a: Appointment; athleteName: string }) {
  const { user } = useAuth();
  const { data = [] } = useAppointmentHistory(a.athlete_id, a.id);
  if (data.length === 0) return null;
  return (
    <details className="text-[13px] text-agon-tx2">
      <summary className="cursor-pointer py-1">Historique</summary>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 pt-2">
        {data.map((e) => (
          <li key={e.id} className="flex flex-wrap justify-between gap-x-3">
            <span>{historyLine(e, a.athlete_id, athleteName, user?.id)}</span>
            <time className="text-agon-tx3" dateTime={e.created_at}>{appointmentWhenShort(e.created_at)}</time>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Un rendez-vous, côté coach : état, lien, modifier, annuler, arrêter la répétition. */
export function CoachAppointmentDialog({ a, athleteName, onClose }: { a: Appointment; athleteName: string; onClose: () => void }) {
  const [step, setStep] = useState<"main" | "edit" | "cancel">("main");
  const { user } = useAuth();
  const action = useAppointmentAction();
  const status = liveStatus(a);
  const editable = status !== "passe" && status !== "annule";
  const url = joinUrl(a);

  const run = async (v: AppointmentAction, done: string, close = true) => {
    try {
      await action.mutateAsync(v);
      toast.success(done);
      if (close) onClose();
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
    }
  };

  return (
    <Dialog
      open onOpenChange={(o) => { if (!o) onClose(); }}
      title={step === "edit" ? "Modifier le rendez-vous" : step === "cancel" ? "Annuler le rendez-vous ?" : `Appel avec ${athleteName}`}
    >
      {step === "edit" && (
        <div className="flex flex-col gap-2">
          <AppointmentForm athleteId={a.athlete_id} day={localISO(new Date(a.starts_at))} existing={a} onDone={onClose} />
          <Button variant="ghost" block onClick={() => setStep("main")}>Retour</Button>
        </div>
      )}
      {step === "cancel" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-normal text-agon-tx2">
            {cap(appointmentWhen(a.starts_at))}. {status === "refuse" ? "Il disparaît de vos semaines." : `${athleteName} sera prévenu.`}
            {a.series_active && " Seule cette date est annulée, la répétition continue."}
          </p>
          <Button variant="danger" block disabled={action.isPending} onClick={() => void run({ do: "cancel", id: a.id }, "Rendez-vous annulé")}>Annuler le rendez-vous</Button>
          <Button variant="ghost" block onClick={() => setStep("main")}>Retour</Button>
        </div>
      )}
      {step === "main" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-[14px] border border-agon-brd bg-agon-s2 px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[17px] font-semibold leading-snug text-agon-tx">{cap(appointmentWhen(a.starts_at))}</span>
              <AppointmentStatusTag a={a} />
            </div>
            <AppointmentMode a={a} />
            <span className="text-[13px] text-agon-tx2">
              {a.title}{a.coach_id !== user?.id && a.coach_name ? ` · avec ${a.coach_name}` : ""}{a.series_active ? " · se répète" : ""}
            </span>
            {a.note && <p className="m-0 whitespace-pre-wrap border-t border-agon-brd pt-2 text-[14px] leading-normal text-agon-tx">{a.note}</p>}
          </div>
          {status === "refuse" && (
            <p className="m-0 text-[14px] leading-normal text-agon-tx">
              {athleteName} n'est pas disponible et n'a pas trouvé d'autre créneau.
              {a.reply_note && <> Son mot : «&nbsp;{a.reply_note}&nbsp;»</>}
            </p>
          )}
          {url && (
            <div className="grid grid-cols-2 gap-2">
              <JoinButton url={url} />
              <Button variant="secondary" onClick={() => void copyLink(url)}><Copy size={16} aria-hidden /> Copier le lien</Button>
            </div>
          )}
          {editable && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant={status === "refuse" ? "primary" : "secondary"} onClick={() => setStep("edit")}>{status === "refuse" ? "Autre date" : "Modifier"}</Button>
              <Button variant="danger" onClick={() => setStep("cancel")}>Annuler</Button>
            </div>
          )}
          {a.series_active && a.coach_id === user?.id && (
            <Button variant="ghost" block onClick={() => openWeekly(a.athlete_id, athleteName)}>Régler le point hebdo</Button>
          )}
          {a.series_active && a.series_id && (
            <Button variant="ghost" block disabled={action.isPending} onClick={() => void run({ do: "stop", seriesId: a.series_id! }, "Répétition arrêtée : les dates déjà proposées restent")}>
              Arrêter la répétition
            </Button>
          )}
          <History a={a} athleteName={athleteName} />
        </div>
      )}
    </Dialog>
  );
}

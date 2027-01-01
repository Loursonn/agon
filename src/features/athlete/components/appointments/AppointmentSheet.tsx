import { useState } from "react";
import { toast } from "sonner";
import { appointmentErrorMessage, type Appointment } from "@/api/appointments";
import { appointmentWhen, joinUrl, liveStatus, minutesOf } from "@/lib/appointments";
import { useAppointmentAction, type AppointmentAction } from "@/features/shared/hooks/useAppointments";
import { AppointmentMode, AppointmentStatusTag, JoinButton } from "@/features/shared/components/appointments/appointmentUi";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { SlotPicker } from "./SlotPicker";

type Step = "main" | "slots" | "word" | "cancel";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Un rendez-vous, côté athlète : répondre à la proposition, choisir un autre
 * créneau, rejoindre, déplacer, annuler. `onClose` = « Plus tard » tant que la
 * proposition attend une réponse.
 */
export function AppointmentSheet({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const [step, setStep] = useState<Step>("main");
  const [word, setWord] = useState("");
  const action = useAppointmentAction();
  const busy = action.isPending;
  const status = liveStatus(a);
  const coach = a.coach_name ?? "Ton coach";
  const when = appointmentWhen(a.starts_at);
  const url = joinUrl(a);

  const run = async (v: AppointmentAction, done: string) => {
    try {
      await action.mutateAsync(v);
      toast.success(done);
      onClose();
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
    }
  };

  const title = step === "slots" ? "Choisis un autre créneau"
    : step === "word" ? "Aucun créneau ne te va"
      : step === "cancel" ? "Annuler l'appel ?"
        : status === "propose" ? `${coach} te propose un appel`
          : status === "refuse" ? "Appel à recaler"
            : `Appel avec ${a.coach_name ?? "ton coach"}`;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={title}>
      {step === "main" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 rounded-[14px] border border-agon-brd bg-agon-s2 px-4 py-3.5">
            <div className="flex items-start justify-between gap-3">
              <span className="text-[17px] font-semibold leading-snug text-agon-tx">{cap(when)}</span>
              {status !== "propose" && <AppointmentStatusTag a={a} />}
            </div>
            <AppointmentMode a={a} />
            <span className="text-[13px] text-agon-tx2">{a.title}</span>
            {a.note && <p className="m-0 whitespace-pre-wrap border-t border-agon-brd pt-2 text-[14px] leading-normal text-agon-tx">{a.note}</p>}
          </div>

          {status === "propose" && (
            <div className="flex flex-col gap-2">
              <Button size="lg" block disabled={busy} onClick={() => void run({ do: "accept", id: a.id }, `C'est noté : ${when}`)}>Je serai là</Button>
              <Button size="lg" variant="secondary" block disabled={busy} onClick={() => setStep("slots")}>Je ne peux pas</Button>
              <Button variant="ghost" block disabled={busy} onClick={onClose}>Plus tard</Button>
            </div>
          )}
          {status === "confirme" && (
            <div className="flex flex-col gap-2">
              {url && <JoinButton url={url} label="Rejoindre la visio" size="lg" block />}
              {!url && a.video_mode !== "telephone" && (
                <p className="m-0 text-[13px] text-agon-tx2">{coach} n'a pas encore ajouté le lien de la visio.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button size="touch" variant="secondary" disabled={busy} onClick={() => setStep("slots")}>Déplacer</Button>
                <Button size="touch" variant="danger" disabled={busy} onClick={() => setStep("cancel")}>Annuler</Button>
              </div>
            </div>
          )}
          {status === "refuse" && (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[14px] leading-normal text-agon-tx2">
                {coach} sait que tu n'es pas disponible et va te proposer une autre date.
                {a.reply_note && <> Ton mot : «&nbsp;{a.reply_note}&nbsp;»</>}
              </p>
              <Button size="touch" variant="secondary" block onClick={() => setStep("slots")}>Voir les créneaux libres</Button>
              {Date.parse(a.starts_at) > Date.now() && (
                <Button variant="ghost" block disabled={busy} onClick={() => void run({ do: "accept", id: a.id }, `C'est noté : ${when}`)}>Finalement, je serai là</Button>
              )}
            </div>
          )}
        </div>
      )}

      {step === "slots" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-normal text-agon-tx2">
            {status === "confirme" ? "Ton appel actuel" : "Proposé"} : {when}. Le créneau choisi est confirmé tout de suite.
          </p>
          <SlotPicker
            target={{ appointmentId: a.id }}
            onPick={async (startsAt) => {
              await action.mutateAsync({ do: "pick", id: a.id, startsAt });
              toast.success(`C'est noté : ${appointmentWhen(startsAt)}`);
              onClose();
            }}
            onEmpty={status === "refuse" ? undefined : () => setStep("word")}
          />
          <Button variant="ghost" block onClick={() => setStep("main")}>Retour</Button>
        </div>
      )}

      {step === "word" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-normal text-agon-tx2">{coach} sera prévenu et te proposera une autre date. Dis-lui quand tu es disponible, si tu veux.</p>
          <textarea
            value={word} onChange={(e) => setWord(e.target.value)} maxLength={500} rows={3}
            aria-label="Un mot pour ton coach (facultatif)" placeholder="Ex. : plutôt en semaine après 18 h"
            className="w-full resize-none rounded-[10px] border border-agon-brd-l bg-agon-s2 px-3 py-2.5 font-[inherit] text-[16px] text-agon-tx outline-none placeholder:text-agon-tx3 focus:border-agon-accent md:text-[14px]"
          />
          <Button size="lg" block disabled={busy} onClick={() => void run({ do: "decline", id: a.id, note: word.trim() || null }, "Ton coach est prévenu")}>Prévenir mon coach</Button>
          <Button variant="ghost" block onClick={() => setStep("slots")}>Retour</Button>
        </div>
      )}

      {step === "cancel" && (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[14px] leading-normal text-agon-tx2">
            {cap(when)}, {minutesOf(a)} min. {coach} sera prévenu. Pour changer d'heure, choisis plutôt « Déplacer ».
          </p>
          <Button size="touch" variant="danger" block disabled={busy} onClick={() => void run({ do: "cancel", id: a.id }, "Appel annulé")}>Annuler l'appel</Button>
          <Button size="touch" variant="secondary" block onClick={() => setStep("slots")}>Déplacer</Button>
          <Button variant="ghost" block onClick={() => setStep("main")}>Garder l'appel</Button>
        </div>
      )}
    </Dialog>
  );
}

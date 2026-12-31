import { useState } from "react";
import { toast } from "sonner";
import { appointmentErrorMessage, type WeeklySeries } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useAppointmentAction, useWeeklySeries, type AppointmentAction } from "@/features/shared/hooks/useAppointments";
import { dayText, pauseState, rhythmText } from "@/lib/weeklySeries";
import { localISO } from "@/lib/date";
import { addDays } from "@shared/domain/dates";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Input } from "@/ui/Input";
import { Choice, Field } from "./fields";
import { WeeklyForm } from "./WeeklyForm";

/** Point hebdo d'un athlète : le créer, le régler, le mettre en pause, l'arrêter. */
export function WeeklyDialog({ athleteId, athleteName, onClose }: { athleteId: string; athleteName: string; onClose: () => void }) {
  const { user } = useAuth();
  const { data, isError } = useWeeklySeries(user?.id);
  const [picked, setPicked] = useState<string | null>(null);
  const own = data?.filter((s) => s.athlete_id === athleteId) ?? [];
  const series = own.find((s) => s.id === picked) ?? own[0];

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={`Point hebdo avec ${athleteName}`}>
      {isError && <p className="m-0 text-[13px] text-agon-alerte">Point hebdo non chargé : vérifie ta connexion.</p>}
      {data && (
        <div className="flex flex-col gap-5">
          {own.length > 1 && (
            <Choice<string> label="Point à régler" options={own.map((s) => ({ value: s.id, label: rhythmText(s) }))} value={series.id} onChange={setPicked} />
          )}
          {series && user && <SeriesState key={`etat-${series.id}`} s={series} coachId={user.id} onClose={onClose} />}
          <WeeklyForm key={series?.id ?? "nouveau"} athleteId={athleteId} series={series} onDone={onClose} />
        </div>
      )}
    </Dialog>
  );
}

function SeriesState({ s, coachId, onClose }: { s: WeeklySeries; coachId: string; onClose: () => void }) {
  const action = useAppointmentAction();
  const [step, setStep] = useState<"main" | "pause" | "stop">("main");
  const [resume, setResume] = useState("");
  const today = localISO();
  const paused = pauseState(s, today);

  const run = async (a: AppointmentAction, done: (r: unknown) => string, close = false) => {
    try {
      toast.success(done(await action.mutateAsync(a)));
      if (close) onClose(); else setStep("main");
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
    }
  };

  return (
    <section aria-label="État du point hebdo" className="flex flex-col gap-3 rounded-[14px] border border-agon-brd bg-agon-s2 px-4 py-3.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-[16px] font-semibold text-agon-tx">{rhythmText(s)}</span>
        {paused && <span className="text-[13px] text-agon-alerte">{paused.until ? `En pause, reprise le ${dayText(paused.until)}` : "En pause jusqu'à nouvel ordre"}</span>}
      </div>
      {step === "main" && (
        <div className="grid grid-cols-2 gap-2">
          {paused
            ? <Button variant="secondary" disabled={action.isPending} onClick={() => void run({ do: "resume", coachId, seriesId: s.id }, () => "Point hebdo repris")}>Reprendre</Button>
            : <Button variant="secondary" onClick={() => setStep("pause")}>Mettre en pause</Button>}
          <Button variant="danger" onClick={() => setStep("stop")}>Arrêter</Button>
        </div>
      )}
      {step === "pause" && (
        <>
          <Field label="Reprise le (vide : jusqu'à nouvel ordre)">
            <Input aria-label="Reprise le" type="date" value={resume} min={addDays(today, 1)} onChange={(e) => setResume(e.target.value)} className="[color-scheme:dark]" />
          </Field>
          <p className="m-0 text-[13px] leading-normal text-agon-tx2">Les dates encore sans accord d'ici là sont annulées. Un rendez-vous confirmé reste.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => setStep("main")}>Retour</Button>
            <Button
              disabled={action.isPending || (resume !== "" && resume <= today)}
              onClick={() => void run({ do: "pause", coachId, seriesId: s.id, resume: resume || null }, (n) => (Number(n) > 0 ? `En pause, ${n} date${Number(n) > 1 ? "s" : ""} annulée${Number(n) > 1 ? "s" : ""}` : "En pause"))}
            >
              Mettre en pause
            </Button>
          </div>
        </>
      )}
      {step === "stop" && (
        <>
          <p className="m-0 text-[13px] leading-normal text-agon-tx2">Plus aucune date ne sera proposée. Celles qui le sont déjà restent.</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => setStep("main")}>Retour</Button>
            <Button variant="danger" disabled={action.isPending} onClick={() => void run({ do: "stop", seriesId: s.id }, () => "Point hebdo arrêté", true)}>Arrêter</Button>
          </div>
        </>
      )}
    </section>
  );
}

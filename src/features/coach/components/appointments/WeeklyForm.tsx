import { useState } from "react";
import { toast } from "sonner";
import { DEFAULT_BOOKING_SETTINGS, appointmentErrorMessage, type BookingSettings, type WeeklySeries } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useAppointmentAction, useBookingSettings } from "@/features/shared/hooks/useAppointments";
import { deviceTimezone, durationOptions } from "@/lib/appointments";
import { dayText, firstOpenSlot, frequencyText, nextSeriesDay, rhythmText } from "@/lib/weeklySeries";
import { localISO } from "@/lib/date";
import { addDays, isIsoDay } from "@shared/domain/dates";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { Choice, Field } from "./fields";
import { useVideoChoice } from "./useVideoChoice";
import { VideoFields } from "./VideoFields";

const LEADS = [1, 2, 3, 5, 7, 10, 14];
const WEEKS = [1, 2, 3, 4, 5, 6, 7, 8];
const days = (n: number) => `${n} jour${n > 1 ? "s" : ""} avant`;

/** Jour, heure, durée, fréquence et délai d'un point hebdo. `series` absent : en créer un. */
export function WeeklyForm(props: { athleteId: string; series?: WeeklySeries; onDone: () => void }) {
  const { user } = useAuth();
  const { data: settings, isPending } = useBookingSettings(user?.id);
  // Le premier jour proposé vient des disponibilités : on les attend.
  if (isPending || !user) return <p className="m-0 text-[13px] text-agon-tx3">Chargement…</p>;
  return <Editor {...props} coachId={user.id} settings={settings ?? DEFAULT_BOOKING_SETTINGS} />;
}

function Editor({ athleteId, series, coachId, settings, onDone }: {
  athleteId: string; series?: WeeklySeries; coachId: string; settings: BookingSettings; onDone: () => void;
}) {
  const today = localISO();
  const action = useAppointmentAction();
  const video = useVideoChoice(series, settings);
  const [start] = useState(() => (series ? { day: nextSeriesDay(series, series.last_day && series.last_day > today ? series.last_day : today), time: series.local_time } : firstOpenSlot(settings.hours, today)));
  const [title, setTitle] = useState(series?.title ?? "Point hebdo");
  const [day, setDay] = useState(start.day);
  const [time, setTime] = useState(start.time);
  const [minutes, setMinutes] = useState(series?.duration_min ?? settings.duration_min);
  const [weeks, setWeeks] = useState(series?.interval_weeks ?? 1);
  const [lead, setLead] = useState(series?.lead_days ?? 7);

  const locked = series?.from_calendar === true;
  const complete = isIsoDay(day) && /^\d{2}:\d{2}$/.test(time);
  const past = complete && day < today;
  const ready = complete && !past && !video.badUrl && title.trim() !== "" && !action.isPending;
  const leaves = complete ? addDays(day, -lead) : day;

  const submit = async () => {
    if (!ready) return;
    try {
      await action.mutateAsync({
        do: "weekly", coachId, athleteId, seriesId: series?.id ?? null,
        draft: {
          title: title.trim(), first_day: day, local_time: time, timezone: series?.timezone ?? deviceTimezone(), duration_min: minutes,
          interval_weeks: weeks, lead_days: lead, video_mode: video.mode,
          video_url: video.mode === "lien" ? video.videoUrl : null, note: series?.note ?? null,
        },
      });
      toast.success(series ? "Point hebdo réglé" : "Point hebdo programmé");
      onDone();
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {locked ? (
        <p className="m-0 rounded-[8px] border border-agon-brd bg-agon-s2 px-3 py-2 text-[13px] leading-normal text-agon-tx2">
          {rhythmText(series)}, {minutes} min. Ce point vient de ton agenda : le jour et l'heure se changent dans Google Agenda.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={series ? "Prochaine date à proposer" : "Première date"}>
              <Input aria-label={series ? "Prochaine date à proposer" : "Première date"} type="date" value={day} min={today} onChange={(e) => setDay(e.target.value)} className="min-w-0 [color-scheme:dark]" />
            </Field>
            <Field label="Heure"><Input aria-label="Heure" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className="min-w-0 [color-scheme:dark]" /></Field>
          </div>
          <Field label="Durée"><Choice<number> label="Durée" options={durationOptions(minutes)} value={minutes} onChange={setMinutes} /></Field>
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {!locked && (
          <Field label="Fréquence">
            <Select aria-label="Fréquence" value={String(weeks)} onValueChange={(v) => setWeeks(Number(v))} options={WEEKS.map((w) => ({ value: String(w), label: frequencyText(w) }))} />
          </Field>
        )}
        <Field label="Envoi de la proposition">
          <Select
            aria-label="Envoi de la proposition" value={String(lead)} onValueChange={(v) => setLead(Number(v))}
            options={[...new Set([...LEADS, lead])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: days(n) }))}
          />
        </Field>
      </div>
      <Field label="Titre"><Input aria-label="Titre" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></Field>
      <VideoFields v={video} pending />

      {past ? <p role="alert" className="m-0 text-[13px] text-agon-erreur">Cette date est déjà passée.</p> : complete && (
        <p className="m-0 text-[13px] leading-normal text-agon-tx2">
          {!locked && `${rhythmText({ first_day: day, interval_weeks: weeks, local_time: time })}. `}
          {!series && (leaves <= today ? "La première proposition part tout de suite." : `La première proposition part le ${dayText(leaves)}.`)}
          {series && (series.last_day && series.last_day >= today ? `Déjà proposé jusqu'au ${dayText(series.last_day)}, ces dates ne changent pas.` : "Les dates déjà proposées ne changent pas.")} Ton athlète répond à chaque fois ; sans réponse, le rendez-vous reste en attente.
        </p>
      )}
      <Button type="submit" block disabled={!ready}>{action.isPending ? "Enregistrement…" : series ? "Enregistrer" : "Programmer"}</Button>
    </form>
  );
}

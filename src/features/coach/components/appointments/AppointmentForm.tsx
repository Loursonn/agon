import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_BOOKING_SETTINGS, appointmentErrorMessage, type Appointment, type VideoMode } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useAppointmentAction, useBookingSettings, useConflicts } from "@/features/shared/hooks/useAppointments";
import { useCalendarStatus } from "@/features/shared/hooks/useCalendar";
import { appointmentHour, appointmentWhen, durationOptions, minutesOf, normalizeVideoUrl, timeInput, toInstant } from "@/lib/appointments";
import { localISO } from "@/lib/date";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Choice, Field, videoModes } from "./fields";

/**
 * Proposer un rendez-vous à un athlète, ou corriger un rendez-vous existant.
 * Un conflit se signale avant l'envoi, sans bloquer.
 */
export function AppointmentForm({ athleteId, day, existing, onDone }: {
  athleteId: string;
  /** Jour cliqué « YYYY-MM-DD ». */
  day: string;
  existing?: Appointment;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const settings = useBookingSettings(user?.id).data ?? DEFAULT_BOOKING_SETTINGS;
  const { data: calendar } = useCalendarStatus(user?.id);
  const action = useAppointmentAction();

  const [title, setTitle] = useState(existing?.title ?? "Point hebdo");
  const [date, setDate] = useState(existing ? localISO(new Date(existing.starts_at)) : day);
  const [typedTime, setTime] = useState<string | null>(existing ? timeInput(existing.starts_at) : null);
  const [typedMinutes, setMinutes] = useState<number | null>(existing ? minutesOf(existing) : null);
  const [typedMode, setMode] = useState<VideoMode | null>(existing?.video_mode ?? null);
  const [typedUrl, setUrl] = useState<string | null>(existing ? existing.video_url ?? "" : null);
  const [note, setNote] = useState(existing?.note ?? "");
  const [weekly, setWeekly] = useState(false);

  // Rien de saisi : les disponibilités du coach servent de point de départ.
  const dow = (new Date(`${date}T12:00:00`).getDay() + 6) % 7;
  const time = typedTime ?? settings.hours.filter((h) => h.dow === dow).map((h) => h.start).sort()[0] ?? "18:00";
  const minutes = typedMinutes ?? settings.duration_min;
  // Un lien Meet ne se crée qu'avec un agenda Google relié ; un rendez-vous qui en a un le garde.
  const canMeet = !!calendar?.calendar_id || existing?.video_mode === "meet";
  const wanted = typedMode ?? settings.video_mode;
  const mode: VideoMode = wanted === "meet" && !canMeet ? "lien" : wanted;
  const url = typedUrl ?? settings.video_url ?? "";

  const startsAt = toInstant(date, time);
  const past = startsAt !== null && Date.parse(startsAt) <= Date.now();
  const videoUrl = normalizeVideoUrl(url);
  const badUrl = mode === "lien" && url.trim() !== "" && !videoUrl;
  const moved = !!existing && startsAt !== null && (Date.parse(startsAt) !== Date.parse(existing.starts_at) || minutes !== minutesOf(existing));
  const { data: conflicts = [] } = useConflicts(past ? null : startsAt, minutes, existing?.id ?? null);
  const ready = startsAt !== null && (!past || (!!existing && !moved)) && !badUrl && title.trim() !== "" && !action.isPending;

  const submit = async () => {
    if (!ready || !startsAt || !user) return;
    const draft = {
      startsAt, minutes, title: title.trim(), videoMode: mode,
      videoUrl: mode === "lien" ? videoUrl : mode === "meet" && existing?.video_mode === "meet" ? existing.video_url : null, note: note.trim() || null,
    };
    try {
      await action.mutateAsync(existing ? { do: "update", id: existing.id, draft } : { do: "propose", coachId: user.id, athleteId, draft, weekly });
      toast.success(existing ? (moved ? "Déplacé : ton athlète doit confirmer" : "Rendez-vous mis à jour") : "Rendez-vous proposé");
      onDone();
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Field label="Titre">
        <Input aria-label="Titre" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date"><Input aria-label="Date" type="date" value={date} min={localISO()} onChange={(e) => setDate(e.target.value)} className="min-w-0 [color-scheme:dark]" /></Field>
        <Field label="Heure"><Input aria-label="Heure" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} className="min-w-0 [color-scheme:dark]" /></Field>
      </div>
      {past && (!existing || moved) && <p role="alert" className="m-0 text-[13px] text-agon-erreur">Cette heure est déjà passée.</p>}
      {conflicts.length > 0 && (
        <p role="status" className="m-0 flex items-start gap-2 rounded-[8px] border border-agon-alerte/40 bg-agon-alerte-doux px-3 py-2 text-[13px] leading-normal text-agon-tx">
          <AlertTriangle size={15} aria-hidden className="mt-0.5 flex-none text-agon-alerte" />
          <span>
            Tu as déjà {conflicts.map((c) => `${c.who ?? (c.status === "agenda" ? "quelque chose dans ton agenda" : "un rendez-vous")} à ${appointmentHour(c.starts_at)}${c.status === "propose" ? " (en attente)" : ""}`).join(", ")}.
            {conflicts.some((c) => c.status !== "agenda") && " Le premier qui répond garde la place."}
          </span>
        </p>
      )}

      <Field label="Durée"><Choice<number> label="Durée" options={durationOptions(minutes)} value={minutes} onChange={setMinutes} /></Field>

      <Field label="Appel">
        <Choice<VideoMode> label="Appel" value={mode} onChange={setMode} options={videoModes(canMeet)} />
        {mode === "meet" && !existing?.video_url && <span className="text-[12px] text-agon-tx3">Google crée le lien, il s'ajoute tout seul au rendez-vous.</span>}
      </Field>
      {mode === "lien" && (
        <Field label="Lien de la visio">
          <Input aria-label="Lien de la visio" inputMode="url" value={url} invalid={badUrl} placeholder="https://meet.google.com/…" onChange={(e) => setUrl(e.target.value)} />
          {badUrl ? <span className="text-[12px] text-agon-erreur">Ce lien n'est pas valide. Il doit commencer par https://</span>
            : url.trim() === "" && <span className="text-[12px] text-agon-tx3">Vide pour l'instant : tu pourras l'ajouter plus tard.</span>}
        </Field>
      )}

      <Field label="Un mot (facultatif)">
        <textarea
          aria-label="Un mot (facultatif)" value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)}
          className="w-full resize-none rounded-md border border-agon-brd-l bg-agon-s2 px-agon-md py-2 font-[inherit] text-agon-lg text-agon-tx outline-none focus:ring-2 focus:ring-agon-accent md:text-agon-base"
        />
      </Field>

      {!existing && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px] text-agon-tx">
          <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="size-[18px] flex-none accent-[var(--agon-accent)] [color-scheme:dark]" />
          <span>
            Répéter chaque semaine
            <span className="block text-[12px] text-agon-tx3">Agon propose la date suivante 7 jours avant. Ton athlète répond semaine par semaine.</span>
          </span>
        </label>
      )}
      {existing && moved && existing.status !== "propose" && (
        <p className="m-0 text-[13px] text-agon-tx2">Nouvel horaire : ton athlète sera prévenu et devra confirmer.</p>
      )}

      {/* Toujours visible, même quand la fenêtre défile. */}
      <div className="sticky -bottom-4 -mb-4 bg-agon-s1 pb-4 pt-2">
        <Button type="submit" block disabled={!ready} className="h-auto min-h-11 whitespace-normal py-2">
          {action.isPending ? "Envoi…" : existing ? "Enregistrer" : startsAt && !past ? `Proposer ${appointmentWhen(startsAt)}` : "Proposer"}
        </Button>
      </div>
    </form>
  );
}

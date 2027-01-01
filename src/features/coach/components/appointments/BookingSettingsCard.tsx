import { useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { DEFAULT_BOOKING_SETTINGS, type BookingHours, type BookingSettings, type VideoMode } from "@/api/appointments";
import { DAY_NAMES, bookingSettingsError, deviceTimezone, durationOptions, normalizeVideoUrl, sortHours } from "@/lib/appointments";
import { useBookingSettings, useSaveBookingSettings } from "@/features/shared/hooks/useAppointments";
import { Button } from "@/ui/Button";
import { Input } from "@/ui/Input";
import { Select } from "@/ui/Select";
import { cn } from "@/lib/utils";
import { useCalendarStatus } from "@/features/shared/hooks/useCalendar";
import { Choice, Field, videoModes } from "./fields";

type Opt = [number, string];
const BUFFERS: Opt[] = [[0, "Aucune"], [5, "5 min"], [10, "10 min"], [15, "15 min"], [30, "30 min"]];
const NOTICES: Opt[] = [[0, "Aucun"], [60, "1 h avant"], [120, "2 h avant"], [240, "4 h avant"], [720, "12 h avant"], [1440, "24 h avant"], [2880, "48 h avant"]];
const HORIZONS: Opt[] = [[7, "7 jours"], [13, "13 jours"], [14, "14 jours"], [21, "3 semaines"], [30, "30 jours"], [60, "60 jours"]];

/** Garde une valeur enregistrée hors de la liste. */
function NumberSelect({ label, options, unit, value, onChange }: { label: string; options: Opt[]; unit: string; value: number; onChange: (n: number) => void }) {
  const all = options.some(([v]) => v === value) ? options : [...options, [value, `${value} ${unit}`] as Opt];
  return (
    <Field label={label}>
      <Select aria-label={label} value={String(value)} onValueChange={(v) => onChange(Number(v))} options={all.map(([v, l]) => ({ value: String(v), label: l }))} />
    </Field>
  );
}

/** Paramètres › Rendez-vous : quand les athlètes peuvent réserver, durée et visio par défaut. */
export function BookingSettingsCard({ coachId }: { coachId: string }) {
  const { data, isError } = useBookingSettings(coachId);
  if (isError) return <p className="m-0 text-[13px] text-agon-alerte">Disponibilités non chargées : vérifie ta connexion.</p>;
  if (data === undefined) return null;
  return <Editor coachId={coachId} saved={data ?? DEFAULT_BOOKING_SETTINGS} isNew={data === null} />;
}

function Editor({ coachId, saved, isNew }: { coachId: string; saved: BookingSettings; isNew: boolean }) {
  const save = useSaveBookingSettings(coachId);
  const linked = !!useCalendarStatus(coachId).data?.calendar_id;
  const [s, setS] = useState<BookingSettings>(saved);
  const [url, setUrl] = useState(saved.video_url ?? "");
  const patch = (p: Partial<BookingSettings>) => setS((prev) => ({ ...prev, ...p }));
  const setHour = (i: number, p: Partial<BookingHours>) => patch({ hours: s.hours.map((h, j) => (j === i ? { ...h, ...p } : h)) });

  const videoUrl = normalizeVideoUrl(url);
  const mode: VideoMode = s.video_mode === "meet" && !linked ? "lien" : s.video_mode;
  const badUrl = mode === "lien" && url.trim() !== "" && !videoUrl;
  const error = bookingSettingsError(s) ?? (badUrl ? "Le lien de la visio doit commencer par https://" : null);
  const next: BookingSettings = { ...s, hours: sortHours(s.hours), video_mode: mode, video_url: videoUrl };
  const dirty = JSON.stringify(next) !== JSON.stringify({ ...saved, hours: sortHours(saved.hours) });

  const submit = async () => {
    try {
      // Fuseau pris une fois, à la première configuration : il ne suit pas les voyages.
      await save.mutateAsync(isNew ? { ...next, timezone: deviceTimezone() } : next);
      toast.success("Disponibilités enregistrées");
    } catch {
      toast.error("Échec de l'enregistrement");
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox" role="switch" checked={s.open} onChange={(e) => patch({ open: e.target.checked })}
          className="mt-0.5 size-[18px] flex-none accent-[var(--agon-accent)] [color-scheme:dark]"
        />
        <span className="text-[14px] text-agon-tx">
          Mes athlètes choisissent un créneau dans Agon
          <span className="mt-0.5 block text-[12.5px] leading-normal text-agon-tx2">
            Ils ne voient que tes heures libres. {linked ? "Ce qui est dans ton agenda bloque l'heure, ils n'en voient jamais le titre." : "Agon ne connaît que les rendez-vous pris ici : n'ouvre que des heures vraiment libres."} Fermé, tu peux quand même leur proposer un rendez-vous.
          </span>
        </span>
      </label>

      <Field label="Plages de la semaine">
        <div className="flex flex-col divide-y divide-agon-brd rounded-[12px] border border-agon-brd">
          {DAY_NAMES.map((name, dow) => {
            const own = s.hours.map((h, i) => ({ h, i })).filter((x) => x.h.dow === dow);
            return (
              <div key={name} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-start">
                <div className="flex min-h-10 items-center justify-between sm:w-[110px]">
                  <span className={cn("text-[14px]", own.length ? "font-medium text-agon-tx" : "text-agon-tx3")}>{name}</span>
                  <AddRange className="sm:hidden" day={name} onClick={() => patch({ hours: [...s.hours, nextRange(dow, own.map((x) => x.h))] })} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {own.length === 0 && <span className="hidden min-h-10 items-center text-[13px] text-agon-tx3 sm:flex">Fermé</span>}
                  {own.map(({ h, i }) => (
                    <div key={i} className="flex items-center gap-2">
                      <Input aria-label={`${name}, début`} type="time" step={300} value={h.start} onChange={(e) => setHour(i, { start: e.target.value })} className="min-w-0 max-w-[130px] flex-1 [color-scheme:dark]" />
                      <span className="text-[13px] text-agon-tx3">à</span>
                      <Input aria-label={`${name}, fin`} type="time" step={300} value={h.end} onChange={(e) => setHour(i, { end: e.target.value })} className="min-w-0 max-w-[130px] flex-1 [color-scheme:dark]" />
                      <button type="button" aria-label={`Retirer cette plage du ${name.toLowerCase()}`} onClick={() => patch({ hours: s.hours.filter((_, j) => j !== i) })} className="flex size-10 flex-none cursor-pointer items-center justify-center border-0 bg-transparent text-agon-tx3 hover:text-agon-tx">
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
                <AddRange className="hidden sm:flex" day={name} onClick={() => patch({ hours: [...s.hours, nextRange(dow, own.map((x) => x.h))] })} />
              </div>
            );
          })}
        </div>
      </Field>

      <Field label="Durée d'un appel"><Choice<number> label="Durée d'un appel" options={durationOptions(s.duration_min)} value={s.duration_min} onChange={(duration_min) => patch({ duration_min })} /></Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <NumberSelect label="Pause entre deux appels" options={BUFFERS} unit="min" value={s.buffer_min} onChange={(buffer_min) => patch({ buffer_min })} />
        <NumberSelect label="Réservation au plus tard" options={NOTICES} unit="min avant" value={s.min_notice_min} onChange={(min_notice_min) => patch({ min_notice_min })} />
        <NumberSelect label="Ouvert à l'avance" options={HORIZONS} unit="jours" value={s.horizon_days} onChange={(horizon_days) => patch({ horizon_days })} />
      </div>

      <Field label="Appel par défaut">
        <Choice<VideoMode> label="Appel par défaut" value={mode} onChange={(video_mode) => patch({ video_mode })} options={videoModes(linked)} />
      </Field>
      {mode === "lien" && (
        <Field label="Ton lien de visio habituel">
          <Input aria-label="Ton lien de visio habituel" inputMode="url" value={url} invalid={badUrl} placeholder="https://meet.google.com/…" onChange={(e) => setUrl(e.target.value)} />
        </Field>
      )}

      {error && <p role="alert" className="m-0 text-[13px] text-agon-erreur">{error}</p>}
      <Button disabled={!!error || !dirty || save.isPending} onClick={() => void submit()} className="self-start">
        {save.isPending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </div>
  );
}

function AddRange({ day, onClick, className }: { day: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Ajouter une plage le ${day.toLowerCase()}`} className={cn("flex h-10 flex-none cursor-pointer items-center gap-1 border-0 bg-transparent px-2 font-[inherit] text-[13px] text-agon-accent", className)}>
      <Plus size={14} /> Plage
    </button>
  );
}

/** Première plage : 9 h - 12 h. Ensuite, une heure après la dernière. */
function nextRange(dow: number, own: BookingHours[]): BookingHours {
  const last = own.map((h) => h.end).sort().pop();
  const h = last ? Math.min(Number(last.slice(0, 2)) + 1, 22) : 9;
  const two = (n: number) => String(n).padStart(2, "0");
  return { dow, start: `${two(h)}:00`, end: `${two(last ? Math.min(h + 2, 23) : 12)}:00` };
}

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { appointmentErrorMessage, isSlotTaken } from "@/api/appointments";
import { fmtDay } from "@shared/domain/dates.ts";
import { appointmentHour, appointmentWhen, slotsByDay } from "@/lib/appointments";
import { useFreeSlots } from "@/features/shared/hooks/useAppointments";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/Button";

/**
 * Heures libres du coach, par jour. Toucher une heure la choisit, le bouton du
 * bas la réserve. Une heure prise entre-temps disparaît, avec un message clair.
 */
export function SlotPicker({ target, date, onPick, onEmpty }: {
  target: { appointmentId: string } | { coachId: string };
  /** Jour à montrer d'abord. */
  date?: string;
  onPick: (startsAt: string) => Promise<unknown>;
  /** « Aucun créneau ne me va » : absent quand il n'y a rien à refuser. */
  onEmpty?: () => void;
}) {
  const { data: slots, isPending, isError, refetch } = useFreeSlots(target);
  const [chosen, setChosen] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const days = slotsByDay(slots ?? []);
  const first = days.find((d) => date && d.day >= date)?.day;
  const firstRef = useRef<HTMLElement>(null);
  const loaded = !!slots;
  useEffect(() => {
    if (loaded) firstRef.current?.scrollIntoView?.({ block: "start" });
  }, [loaded]);

  const stillFree = chosen !== null && (slots ?? []).some((s) => s.starts_at === chosen);

  const confirm = async () => {
    if (!chosen) return;
    setSending(true);
    try {
      await onPick(chosen);
    } catch (e) {
      toast.error(appointmentErrorMessage(e));
      if (isSlotTaken(e)) setChosen(null);
      void refetch();
    } finally {
      setSending(false);
    }
  };

  if (isPending) return <p className="m-0 py-6 text-center text-[14px] text-agon-tx3">Recherche des créneaux…</p>;
  if (isError) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center text-[14px] text-agon-tx2">
        Créneaux non chargés. Vérifie ta connexion.
        <Button variant="secondary" onClick={() => void refetch()}>Réessayer</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {date && first && first !== date && (
        <p className="m-0 text-[13px] text-agon-tx2">Rien de libre ce jour-là. Le plus proche :</p>
      )}
      {days.length === 0 ? (
        <p className="m-0 rounded-[12px] border border-dashed border-agon-brd-l px-4 py-5 text-center text-[14px] leading-normal text-agon-tx2">
          Ton coach n'a pas de créneau libre pour le moment.
        </p>
      ) : (
        <div className="flex max-h-[42dvh] flex-col gap-4 overflow-y-auto pr-1">
          {days.map(({ day, slots: list }) => (
            <section key={day} ref={day === first ? firstRef : undefined} aria-label={fmtDay(day, { weekday: true })}>
              <h3 className="m-0 mb-2 text-[13px] font-semibold text-agon-tx2 first-letter:uppercase">{fmtDay(day, { weekday: true })}</h3>
              <div className="grid grid-cols-3 gap-2">
                {list.map((s) => {
                  const on = s.starts_at === chosen;
                  return (
                    <button
                      key={s.starts_at} type="button" aria-pressed={on} onClick={() => setChosen(s.starts_at)}
                      className={cn(
                        "h-11 cursor-pointer whitespace-nowrap rounded-[10px] border font-[inherit] text-[14px] font-medium",
                        on ? "border-agon-accent bg-agon-accent-doux text-agon-accent" : "border-agon-brd-l bg-transparent text-agon-tx",
                      )}
                    >
                      {appointmentHour(s.starts_at)}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
      {days.length > 0 && (
        <Button size="lg" block disabled={!stillFree || sending} onClick={() => void confirm()} className="h-auto min-h-[52px] whitespace-normal py-2">
          {sending ? "Réservation…" : stillFree ? `Réserver ${appointmentWhen(chosen!)}` : "Choisis une heure"}
        </Button>
      )}
      {onEmpty && <Button variant="ghost" block onClick={onEmpty}>Aucun créneau ne me va</Button>}
    </div>
  );
}

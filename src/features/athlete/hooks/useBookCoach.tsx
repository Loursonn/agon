import { useCallback, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useCoachBooking } from "@/features/shared/hooks/useCoachBooking";
import { useBookingOpen } from "@/features/shared/hooks/useAppointments";
import BookingPanel from "@/features/athlete/components/BookingPanel";
import { BookSlotDialog } from "@/features/athlete/components/appointments/BookSlotDialog";

/**
 * Réserver un appel avec son coach : une seule règle pour le Profil et le « + » d'un jour.
 *
 * Le coach a ouvert ses créneaux dans Agon : on choisit dedans. Sinon, son lien
 * Calendly s'il en a un.
 *
 * `book` vaut `null` quand il n'y a rien à réserver : coach sans créneau ni lien, athlète qui est
 * son propre coach, ou écran de l'athlète consulté par quelqu'un d'autre. L'appelant
 * n'affiche alors pas l'entrée. `panel` est à poser une fois dans la page.
 */
export function useBookCoach(): { book: ((date?: string) => void) | null; panel: ReactNode } {
  const { user, profile } = useAuth();
  const { athleteId, viewOnly } = useAthleteContext();
  const [request, setRequest] = useState<{ date?: string } | null>(null);

  const isSelf = !viewOnly && !!user && athleteId === user.id;
  // Un coach auto-coaché n'a pas de rendez-vous à prendre avec lui-même.
  const coachId = isSelf && profile?.coach_id && profile.coach_id !== user.id ? profile.coach_id : null;
  const { data } = useCoachBooking(coachId);
  const { data: slotsOpen, isPending: checkingSlots } = useBookingOpen(coachId);
  const bookingUrl = coachId ? data?.bookingUrl ?? null : null;

  const book = useCallback((date?: string) => setRequest({ date }), []);
  const close = useCallback(() => setRequest(null), []);
  const scheduled = useCallback(() => {
    setRequest(null);
    toast.success("Rendez-vous réservé ✓ Tu reçois l'invitation avec le lien Meet par mail");
  }, []);

  if (coachId && slotsOpen) {
    return { book, panel: request && <BookSlotDialog coachId={coachId} date={request.date} onClose={close} /> };
  }
  if (!bookingUrl || checkingSlots) return { book: null, panel: null };

  const athleteName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || profile?.full_name || "";

  return {
    book,
    panel: request && (
      <BookingPanel
        bookingUrl={bookingUrl}
        date={request.date}
        coachName={data?.coachName ?? "ton coach"}
        athleteName={athleteName}
        athleteEmail={user?.email ?? null}
        onClose={close}
        onScheduled={scheduled}
      />
    ),
  };
}

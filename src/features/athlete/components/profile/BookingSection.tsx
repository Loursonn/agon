import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { C } from "@/lib/theme";
import { useAuth } from "@/hooks/useAuth";
import { useCoachBooking } from "@/features/shared/hooks/useCoachBooking";
import BookingPanel from "@/features/athlete/components/BookingPanel";

/**
 * Entrée « Réserver mon point hebdo ».
 * Invisible tant que le coach n'a pas renseigné de lien Calendly : pas de
 * fausse promesse à l'athlète.
 */
export function BookingSection() {
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);

  // Un coach auto-coaché n'a pas de point hebdo à réserver avec lui-même.
  const coachId = profile?.coach_id && profile.coach_id !== user?.id ? profile.coach_id : null;
  const { data } = useCoachBooking(coachId);

  const bookingUrl = data?.bookingUrl ?? null;
  if (!bookingUrl) return null;

  const athleteName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    profile?.full_name ||
    "";

  function handleScheduled() {
    setOpen(false);
    toast.success("Point réservé ✓ Tu reçois l'invitation avec le lien Meet par mail");
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2.5 rounded-[14px] font-[inherit] border border-agon-coach/[0.25] bg-agon-s1 px-4 py-3.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <CalendarClock size={14} color={C.coach} className="shrink-0" />
          <span className="text-[14px] font-medium text-agon-coach">
            Réserver mon point hebdo
          </span>
        </div>
        <span className="shrink-0 text-[11px] text-agon-coach">→</span>
      </button>

      {open && (
        <BookingPanel
          bookingUrl={bookingUrl}
          coachName={data?.coachName ?? "ton coach"}
          athleteName={athleteName}
          athleteEmail={user?.email ?? null}
          onClose={() => setOpen(false)}
          onScheduled={handleScheduled}
        />
      )}
    </>
  );
}

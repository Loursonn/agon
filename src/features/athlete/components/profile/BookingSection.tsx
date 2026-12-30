import { CalendarClock } from "lucide-react";
import { C } from "@/lib/theme";
import { useBookCoach } from "@/features/athlete/hooks/useBookCoach";

/**
 * Entrée « Réserver mon point hebdo » du Profil.
 * Invisible tant que le coach n'a pas renseigné de lien : pas de fausse
 * promesse à l'athlète (règle dans useBookCoach).
 */
export function BookingSection() {
  const { book, panel } = useBookCoach();
  if (!book) return null;

  return (
    <>
      <button
        onClick={() => book()}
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

      {panel}
    </>
  );
}

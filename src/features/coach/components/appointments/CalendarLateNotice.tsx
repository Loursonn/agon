import { CalendarX2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useCalendarStatus } from "@/features/shared/hooks/useCalendar";
import { cn } from "@/lib/utils";

/** « Agenda pas à jour », sur l'accueil du coach. Rien tant que tout suit. */
export function CalendarLateNotice({ className }: { className?: string }) {
  const { user } = useAuth();
  const { data } = useCalendarStatus(user?.id);
  if (!data?.late) return null;
  return (
    <Link
      to="/coach/settings?section=rendezvous"
      className={cn("flex min-h-11 items-center gap-2.5 rounded-[12px] border border-agon-alerte/40 bg-agon-alerte-doux px-3.5 py-2 text-[13px] leading-normal text-agon-tx no-underline", className)}
    >
      <CalendarX2 size={16} aria-hidden className="flex-none text-agon-alerte" />
      <span>
        <strong className="font-semibold">Agenda pas à jour.</strong>{" "}
        {data.status === "reconnect" ? "Google a coupé l'accès : reconnecte-le." : "Les réponses sont bien dans Agon, Google suivra."}
      </span>
    </Link>
  );
}

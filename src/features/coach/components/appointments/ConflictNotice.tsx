import { AlertTriangle } from "lucide-react";
import type { Conflict } from "@/api/appointments";
import { appointmentHour } from "@/lib/appointments";

const SUFFIX: Record<string, string> = { propose: " (en attente)", habituel: " (point hebdo)" };

/** Ce que le coach a déjà à cette heure. Prévient, ne bloque pas. */
export function ConflictNotice({ conflicts }: { conflicts: Conflict[] }) {
  if (conflicts.length === 0) return null;
  return (
    <p role="status" className="m-0 flex items-start gap-2 rounded-[8px] border border-agon-alerte/40 bg-agon-alerte-doux px-3 py-2 text-[13px] leading-normal text-agon-tx">
      <AlertTriangle size={15} aria-hidden className="mt-0.5 flex-none text-agon-alerte" />
      <span>
        Tu as déjà {conflicts.map((c) => `${c.who ?? (c.status === "agenda" ? "quelque chose dans ton agenda" : "un rendez-vous")} à ${appointmentHour(c.starts_at)}${SUFFIX[c.status] ?? ""}`).join(", ")}.
        {conflicts.some((c) => c.status === "propose") && " Le premier qui répond garde la place."}
      </span>
    </p>
  );
}

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { isUnconfirmed, type PlannedField } from "@shared/domain/sessionEntry";
import { ConfirmTag } from "@/features/shared/components/seance/ConfirmTag";

export interface EntryFacts {
  /** Durée déclarée (min) ; `null` = « — ». */
  durationMin: number | null;
  /** `undefined` = pas de distance pour cette séance. */
  distanceKm?: number | null;
  plannedFields?: readonly PlannedField[] | null;
  criterion?: string | null;
  criterionMet?: boolean | null;
  /** Le programme a changé depuis : le prévu affiché est celui du jour. */
  planChanged?: boolean;
}

const km = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");

/** Ce que l'athlète a saisi à la fin de la séance (retours du coach). Une valeur absente = « — ». */
export function SessionEntryFacts({ facts: f, className }: { facts: EntryFacts; className?: string }) {
  const row = (label: string, value: ReactNode, extra?: ReactNode) => (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-agon-brd py-1.5 first:border-t-0">
      <span className="w-[92px] flex-none text-[11.5px] text-agon-tx3">{label}</span>
      <span className="font-data text-[12.5px] text-agon-tx">{value}</span>
      {extra}
    </div>
  );
  return (
    <div className={cn("flex flex-col", className)}>
      {row("Durée", f.durationMin != null ? `${f.durationMin} min` : "—",
        f.durationMin != null && isUnconfirmed(f.plannedFields, "duree") && <ConfirmTag />)}
      {f.distanceKm !== undefined && row("Distance", f.distanceKm != null ? `${km(f.distanceKm)} km` : "—",
        f.distanceKm != null && isUnconfirmed(f.plannedFields, "distance") && <ConfirmTag />)}
      {f.criterion && row("Critère",
        f.criterionMet == null ? "—" : <span className={f.criterionMet ? "text-agon-succes" : "text-agon-alerte"}>{f.criterionMet ? "Oui" : "Non"}</span>,
        <span className="min-w-0 text-[12px] text-agon-tx2 [overflow-wrap:anywhere]">
          {f.criterionMet == null && <span className="text-agon-tx3">pas de réponse · </span>}{f.criterion}
        </span>)}
      {f.planChanged && row("Prévu", "ce jour-là", <PlanChangedTag />)}
    </div>
  );
}

/** Le prévu affiché est celui du jour de la séance, le programme a changé après. */
export function PlanChangedTag() {
  return (
    <span className="inline-flex items-center rounded-full bg-agon-info/[0.14] px-2.5 py-0.5 text-[11.5px] font-semibold text-agon-info">
      programme modifié depuis
    </span>
  );
}

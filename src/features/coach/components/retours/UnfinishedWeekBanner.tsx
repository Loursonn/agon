/**
 * Bandeau « Semaine pas finie » : le bilan hebdo porte sur une semaine
 * terminée (dès le dimanche). Affiché quand le coach regarde la semaine en
 * cours (lundi → samedi) ou une semaine à venir.
 */
import { AlertTriangle } from "lucide-react";
import { isWeekReviewable } from "@/lib/weekValidation";

export function UnfinishedWeekBanner({ weekStart, onGoToPastWeek }: {
  /** Lundi de la semaine affichée, `AAAA-MM-JJ`. */
  weekStart: string;
  onGoToPastWeek: () => void;
}) {
  if (isWeekReviewable(weekStart)) return null;
  return (
    <div
      role="status"
      className="mt-4 flex flex-wrap items-center gap-3 rounded-[12px] border border-agon-sable/[0.3] bg-agon-s1 px-4 py-3"
    >
      <AlertTriangle size={16} className="flex-none text-agon-accent" aria-hidden />
      <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
        <span className="text-[14px] font-semibold text-agon-tx">Bilan : semaine pas finie</span>
        <span className="text-[12px] text-agon-tx2">Le bilan de la semaine se fait une fois qu’elle est terminée : celui à écrire est celui de la semaine passée.</span>
      </div>
      <button
        type="button"
        onClick={onGoToPastWeek}
        className="h-[36px] cursor-pointer rounded-[10px] border border-agon-brd-l bg-transparent px-4 text-[13px] font-semibold text-agon-tx"
      >
        Aller à la semaine passée
      </button>
    </div>
  );
}

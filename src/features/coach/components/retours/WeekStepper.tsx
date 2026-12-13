/**
 * Choix de la semaine du « Bilan de la semaine » sur l'accueil coach : ‹ dates ›.
 * En avant jusqu'à la semaine en cours (le coach valide parfois en avance).
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { cn } from "@/lib/utils";
import { latestReviewableWeek, stepReviewedWeek, weekRangeLabel } from "@/lib/weekValidation";

const ARROW = "flex size-7 flex-none cursor-pointer items-center justify-center rounded-lg border border-agon-brd bg-transparent text-agon-tx2 hover:text-agon-tx disabled:cursor-default disabled:opacity-35";

export function WeekStepper({ week, onChange, today = localIsoDay(), className }: {
  week: IsoDay;
  onChange: (week: IsoDay) => void;
  today?: IsoDay;
  className?: string;
}) {
  const atLatest = week >= latestReviewableWeek(today);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button type="button" aria-label="Semaine précédente" className={ARROW} onClick={() => onChange(stepReviewedWeek(week, -1, today))}>
        <ChevronLeft size={15} strokeWidth={2} />
      </button>
      <span className="min-w-[104px] text-center text-[12px] font-medium text-agon-tx">{weekRangeLabel(week)}</span>
      <button type="button" aria-label="Semaine suivante" className={ARROW} disabled={atLatest} onClick={() => onChange(stepReviewedWeek(week, 1, today))}>
        <ChevronRight size={15} strokeWidth={2} />
      </button>
    </div>
  );
}

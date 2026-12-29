import { CalendarOff, Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { weekDaySummary, type WeekTemplateDay } from "@/lib/weekTemplate";

/** Semaine type d'un jour, en tête de sa colonne dans le planning du coach. */
export function WeekDayBadge({ day }: { day: WeekTemplateDay | null }) {
  if (!day) return null;
  const Icon = day.available ? Clock : CalendarOff;
  return (
    <div
      title={["Semaine type de l'athlète", weekDaySummary(day), day.note].filter(Boolean).join(" · ")}
      className={cn(
        "flex min-w-0 items-start gap-1.5 rounded-[6px] border border-dashed px-2 py-1 text-[11px] leading-[1.35]",
        day.available ? "border-agon-brd-l text-agon-tx2" : "border-agon-alerte/50 bg-agon-alerte/[0.08] text-agon-alerte",
      )}
    >
      <Icon aria-hidden size={12} className="mt-[1.5px] flex-none" />
      <span className="min-w-0">
        <span className="block">{weekDaySummary(day)}</span>
        {day.note && <span className="line-clamp-2 text-agon-tx3">{day.note}</span>}
      </span>
    </div>
  );
}

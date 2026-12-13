import { cn } from "@/lib/utils";
import type { CarriedView } from "@/lib/weekly-review";
import { useCarriedView } from "@/features/athlete/hooks/useCarriedView";

const OPTIONS: { value: CarriedView; label: string }[] = [
  { value: "detail", label: "Sport par sport" },
  { value: "group", label: "Un seul total" },
];

/** Paramètres : affichage des sports portés dans le bilan de la semaine. */
export function CarriedSportsSetting() {
  const [view, setView] = useCarriedView();
  return (
    <div className="rounded-md border border-agon-brd bg-agon-s1 px-3.5 pb-3 pt-3.5">
      <div className="mb-0.5 text-[12px] font-bold text-agon-tx">Sports portés dans le bilan</div>
      <div className="mb-2.5 text-[11px] text-agon-tx3">Vélo, natation, rameur, ski, SkiErg… détaillés, ou regroupés en « Sports portés ».</div>
      <div role="radiogroup" aria-label="Affichage des sports portés" className="flex gap-1.5">
        {OPTIONS.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={view === o.value} onClick={() => setView(o.value)}
            className={cn("h-9 flex-1 cursor-pointer rounded-[18px] border text-[12px]",
              view === o.value ? "border-agon-accent bg-agon-accent-doux text-agon-tx" : "border-agon-brd bg-transparent text-agon-tx2")}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

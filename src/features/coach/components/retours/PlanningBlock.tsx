import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Bloc de la page Planning (chantier ergonomie 17/12) : même fond, même bord,
 * même titre partout, pour que la page se lise en quelques compartiments.
 * `collapsible` : une petite flèche devant le titre replie le bloc ; `defaultOpen` fixe l'état de départ.
 */
export function PlanningBlock({ title, hint, aside, children, className, collapsible = false, defaultOpen = true }: {
  title?: React.ReactNode;
  /** Petite phrase sous le titre : ce que contient le bloc. */
  hint?: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = !collapsible || open;
  const heading = title && (
    <div className="min-w-0">
      <h2 className="agon-display m-0 text-[18px] font-medium tracking-[0.06em] leading-tight text-agon-tx">{title}</h2>
      {hint && <p className="m-0 mt-1 text-[12.5px] text-agon-tx3">{hint}</p>}
    </div>
  );
  return (
    <section className={cn("rounded-[14px] border border-agon-brd bg-agon-s1 p-4", className)}>
      {(title || aside) && (
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", shown && "mb-4")}>
          {collapsible ? (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              className="flex min-w-0 cursor-pointer items-start gap-1.5 border-none bg-transparent p-0 text-left"
            >
              {open ? <ChevronDown size={16} className="mt-0.5 flex-none text-agon-tx3" /> : <ChevronRight size={16} className="mt-0.5 flex-none text-agon-tx3" />}
              {heading}
            </button>
          ) : heading}
          {aside && <div className="ml-auto flex flex-wrap items-center gap-3">{aside}</div>}
        </div>
      )}
      {shown && children}
    </section>
  );
}

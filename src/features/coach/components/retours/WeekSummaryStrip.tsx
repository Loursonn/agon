import { cn } from "@/lib/utils";

export interface WeekSummaryItem {
  label: string;
  /** Mesure absente : « — », jamais 0. */
  value: string | number | null;
  unit?: string;
  sub?: string;
  onClick?: () => void;
  /** Icône de la famille (cœur, haltère…). */
  icon?: React.ReactNode;
  /** Couleur de la famille pour l'icône et le nom, ex. "text-agon-succes". */
  tone?: string;
}

/**
 * Planning : feu du matin + les moyennes de la période (semaine ou mois),
 * toujours les mêmes six chiffres, centrés ; chaque famille garde sa couleur
 * sur l'icône et le nom, le chiffre reste blanc (chantier ergonomie 17/12).
 * Chaque chiffre ouvre son détail.
 */
export function WeekSummaryStrip({ light, items }: { light: React.ReactNode; items: WeekSummaryItem[] }) {
  return (
    <div className="flex flex-col gap-3">
      {light}
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] bg-agon-brd sm:grid-cols-3 xl:grid-cols-6">
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            onClick={it.onClick}
            disabled={!it.onClick}
            className={cn(
              "flex min-w-0 flex-col items-center gap-1.5 border-none bg-agon-s1 px-3 py-4 text-center",
              it.onClick ? "cursor-pointer hover:bg-agon-s2" : "cursor-default",
            )}
          >
            <span className={cn("flex items-center gap-1.5 text-[13px] font-medium", it.tone ?? "text-agon-tx3")}>
              {it.icon}
              {it.label}
            </span>
            <span className="flex items-baseline gap-1 tabular-nums">
              <span className="text-[28px] font-semibold leading-none text-agon-tx">{it.value ?? "—"}</span>
              {it.value != null && it.unit && <span className="text-[13px] text-agon-tx3">{it.unit}</span>}
            </span>
            <span className="min-h-[16px] text-[12px] text-agon-tx3">{it.sub ?? ""}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

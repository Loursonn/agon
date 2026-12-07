import { useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ActionItem {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  /** Action destructrice : texte rouge, confirmation dans le menu avant d'agir. */
  danger?: boolean;
  /** Libellé de confirmation (danger seulement), ex. « Confirmer la suppression ». */
  confirmLabel?: string;
  disabled?: boolean;
}

/**
 * Menu « ⋯ » d'une ligne : les actions secondaires en clair, au lieu d'une
 * rangée d'icônes muettes. Une action `danger` demande un second clic.
 */
export function ActionsMenu({ items, label = "Actions", className }: {
  items: ActionItem[];
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const visible = items.filter(Boolean);
  if (visible.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setConfirming(null); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "flex h-7 w-7 flex-none cursor-pointer items-center justify-center rounded-md border border-transparent bg-transparent text-agon-tx3 hover:border-agon-brd-l hover:text-agon-tx",
            open && "border-agon-brd-l text-agon-tx",
            className,
          )}
        >
          <MoreHorizontal size={16} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        onClick={(e) => e.stopPropagation()}
        className="w-auto min-w-[180px] rounded-[10px] border border-agon-brd-l bg-agon-s1 p-1 text-agon-tx shadow-lg"
      >
        {visible.map((it) => {
          const isConfirming = confirming === it.label;
          return (
            <button
              key={it.label}
              type="button"
              disabled={it.disabled}
              onClick={() => {
                if (it.danger && !isConfirming) { setConfirming(it.label); return; }
                setOpen(false);
                setConfirming(null);
                it.onSelect();
              }}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] hover:bg-agon-s2 disabled:cursor-default disabled:opacity-50",
                it.danger ? "text-agon-erreur" : "text-agon-tx",
                isConfirming && "bg-agon-erreur/[0.12] font-semibold",
              )}
            >
              {it.icon && <span className="flex w-4 flex-none justify-center">{it.icon}</span>}
              {isConfirming ? (it.confirmLabel ?? `Confirmer : ${it.label.toLowerCase()}`) : it.label}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}

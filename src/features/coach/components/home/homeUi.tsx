/** Petits éléments communs de l'accueil coach (planche `Coach.dc.html`). */
import type { ReactNode } from "react";
import { alpha } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const KICK = "agon-mono text-[10px] uppercase tracking-[0.14em] text-agon-tx3";
/** Filet entre deux lignes d'une liste. */
export const ROW_LINE = "border-b border-agon-sable/[0.08] last:border-b-0";
export const PANEL = "overflow-hidden rounded-[14px] border border-agon-sable/[0.12] bg-agon-s1";
export const ROW_BTN = "flex w-full cursor-pointer items-center border-0 bg-transparent text-left";
export const ELLIPSIS = "overflow-hidden text-ellipsis whitespace-nowrap";

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

/** Pastille pleine (« Terminé », « RPE 7 ») ; `null` = contour neutre (« Planifié »). */
export function Pill({ color, children }: { color: string | null; children: ReactNode }) {
  return (
    <span
      className={cn(
        "agon-mono flex-none whitespace-nowrap rounded-full text-[11px] font-medium uppercase leading-[1.3] tracking-[0.08em]",
        color ? "px-[9px] py-1 text-agon-ink" : "border border-agon-brd-l bg-agon-sable/[0.06] px-2 py-0.5 text-agon-tx2",
      )}
      style={color ? { background: color } : undefined}
    >
      {children}
    </span>
  );
}

/** Rond d'initiales : plein de la couleur (wellness, alerte), sinon neutre. */
export function Avatar({ name, color }: { name: string; color?: string | null }) {
  const base = "agon-mono flex size-[38px] flex-none items-center justify-center rounded-full text-[12px]";
  return color
    ? <span className={cn(base, "font-medium text-agon-ink")} style={{ background: color, boxShadow: `0 0 0 3px ${alpha(color, 0.18)}` }}>{initials(name)}</span>
    : <span className={cn(base, "border border-agon-sable/[0.22] bg-agon-s2 text-agon-tx2")}>{initials(name)}</span>;
}

import type { ReactNode } from "react";
import { blocColor } from "@/lib/peps";
import { blocLetter } from "@/lib/blocGroups";

/** Encadré d'un bloc de musculation : lettre, nom, puis ses exercices. */
export function BlocFrame({ index, name, color, children }: {
  /** Position du bloc ; null = exercices hors bloc (pas de lettre). */
  index: number | null;
  name?: string | null;
  color?: string | null;
  children: ReactNode;
}) {
  const tone = index == null ? "var(--agon-tx3)" : blocColor(color, index);
  const title = index == null ? name : `Bloc ${blocLetter(index)}`;
  // Un nom comme « Bloc A » ou « A » répéterait la lettre.
  const extra = index != null && name && !new RegExp(`^(bloc\\s*)?(${blocLetter(index)}|${index + 1})$`, "i").test(name.trim()) ? name : null;
  return (
    <section aria-label={title ?? undefined} className="overflow-hidden rounded-[10px] border border-agon-brd">
      {title && (
        <header className="flex items-baseline gap-2 border-b border-l-[3px] border-b-agon-brd bg-agon-s1 px-3 py-1.5" style={{ borderLeftColor: tone }}>
          <span className="text-[12px] font-bold text-agon-tx">{title}</span>
          {extra && <span className="min-w-0 truncate text-[12px] text-agon-tx2">{extra}</span>}
        </header>
      )}
      {children}
    </section>
  );
}

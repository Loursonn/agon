import { cn } from "@/lib/utils";

/** Choix segmenté d'une page (mêmes codes que les onglets d'en-tête). */
export function Segment<K extends string | number>({ items, value, onChange, label, className }: {
  items: ReadonlyArray<{ key: K; label: string }>;
  value: K;
  onChange: (k: K) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex gap-0.5 rounded-[11px] border border-agon-brd p-[3px]", className)}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          aria-pressed={it.key === value}
          onClick={() => onChange(it.key)}
          className={cn(
            "agon-mono flex h-[34px] min-w-0 flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-[8px] border-none px-2 text-[10.5px] uppercase tracking-[0.04em]",
            it.key === value ? "bg-agon-brd text-agon-tx" : "bg-transparent text-agon-tx3",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

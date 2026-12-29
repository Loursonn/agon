import { cn } from "@/lib/utils";

/** Choix en pastille (44 px au doigt), utilisé par la semaine type et le matériel. */
export function ChoiceChip({ on, onClick, children, tone = "accent", label }: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  tone?: "accent" | "alerte";
  /** Nom complet pour les lecteurs d'écran (« SkiErg : oui »). */
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "min-h-11 cursor-pointer rounded-full border px-4 font-[inherit] text-[13.5px]",
        on
          ? cn("font-medium text-agon-ink", tone === "alerte" ? "border-agon-alerte bg-agon-alerte" : "border-agon-accent bg-agon-accent")
          : "border-agon-brd-l bg-transparent text-agon-tx2",
      )}
    >
      {children}
    </button>
  );
}

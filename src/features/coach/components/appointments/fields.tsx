import type { ReactNode } from "react";
import type { VideoMode } from "@/api/appointments";
import { cn } from "@/lib/utils";

export const videoModes = (canMeet: boolean): { value: VideoMode; label: string }[] => [
  ...(canMeet ? [{ value: "meet" as const, label: "Google Meet" }] : []),
  { value: "lien", label: canMeet ? "Mon lien" : "Visio" },
  { value: "telephone", label: "Téléphone" },
];

/** Une réponse parmi quelques-unes, en pastilles. */
export function Choice<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={cn(
            "h-10 cursor-pointer whitespace-nowrap rounded-[8px] border px-3 font-[inherit] text-[13px]",
            o.value === value ? "border-agon-accent bg-agon-accent-doux font-semibold text-agon-accent" : "border-agon-brd-l bg-transparent text-agon-tx2",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-[12px] text-agon-tx2">{label}</span>
      {children}
    </div>
  );
}

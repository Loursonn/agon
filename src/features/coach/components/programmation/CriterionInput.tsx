import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export const CRITERION_HELP =
  "L'athlète répond oui ou non à la fin. Si le champ est vide, Agon reprend la phrase « Séance validée si : » écrite dans la consigne.";

/** Champ « Séance validée si… » du coach, commun aux éditeurs muscu, énergie et spécifique. */
export function CriterionInput({ value, onCommit, className }: {
  value: string;
  /** Appelé en sortant du champ (pas à chaque lettre : certains éditeurs enregistrent aussitôt). */
  onCommit: (v: string) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const commit = () => { const v = draft.trim(); if (v !== value.trim()) onCommit(v); };
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-[12px] font-semibold text-agon-tx">Séance validée si…</span>
      <input
        value={draft}
        maxLength={200}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        placeholder="ex. 4 × 5 à 100 kg, toutes les barres propres"
        className="box-border w-full rounded-[10px] border border-agon-brd-l bg-agon-bg px-[11px] py-[9px] text-[13px] text-agon-tx outline-none focus:border-agon-accent"
      />
      <span className="text-[11.5px] leading-[1.45] text-agon-tx3">{CRITERION_HELP}</span>
    </label>
  );
}

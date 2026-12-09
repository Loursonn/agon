import { cn } from "@/lib/utils";
import { RPE_LABELS, rpeBg, rpeColor } from "@/lib/rpeScale";

/**
 * Sélecteur de RPE unique (audit ERGON A9) : muscu, énergie, HYROX et ancienne
 * page de saisie. 10 cases teintées du vert au rouge, la case choisie pleine,
 * et le mot de l'échelle de Foster en dessous. Ne fait qu'afficher et remonter
 * la note : chaque écran l'enregistre comme avant.
 */
export function RpePicker({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="Effort perçu (RPE)" className="grid grid-cols-5 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => {
          const on = value === v;
          const col = rpeColor(v);
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${v} — ${RPE_LABELS[v]}`}
              onClick={() => onChange(v)}
              className="agon-mono h-12 cursor-pointer rounded-xl border font-[inherit] text-[18px] transition-colors duration-100"
              style={on ? { background: col, borderColor: col, color: "var(--agon-ink)" } : { background: rpeBg(v), borderColor: `${col}59`, color: col }}
            >
              {v}
            </button>
          );
        })}
      </div>
      <div
        className={cn("min-h-7 rounded-lg px-3 py-1 text-center text-[13px] font-medium", value == null && "text-agon-tx3")}
        style={value != null ? { color: rpeColor(value), background: rpeBg(value) } : undefined}
      >
        {value != null ? `${value}/10 — ${RPE_LABELS[value]}` : "Choisis une note de 1 à 10"}
      </div>
    </div>
  );
}

import { plannedOptionLabel, type ExpectedBlock } from "@shared/domain/hyroxLaps";
import { C } from "@/lib/theme";
import { MONO } from "./seanceUi";

const NONE = "__none__";

/**
 * Case « Prévu » d'un tour : menu des tours prévus de la séance. Choisir un
 * tour prévu recale aussi les tours suivants (`assignPlannedBlock`).
 */
export function PlannedSelect({ blocks, value, label, display, onChange, width }: {
  blocks: readonly ExpectedBlock[];
  value: string | null;
  /** Nom accessible : « Tour prévu du tour 3 ». */
  label: string;
  /** Texte affiché dans la case (« 400 m », « 10 reps », « — »). */
  display: string;
  onChange: (ref: string | null) => void;
  width?: number | string;
}) {
  const known = value !== null && blocks.some((b) => b.ref === value);
  return (
    <span
      onClick={(e) => e.stopPropagation()}
      title="Changer le tour prévu (les tours suivants se recalent dans l’ordre)"
      style={{ position: "relative", display: "inline-flex", alignItems: "center", gap: 4, width, height: 28, padding: "0 6px 0 8px", borderRadius: 8, border: `1px dashed ${C.brdL}`, color: C.tx2, cursor: "pointer" }}
    >
      <span style={{ ...MONO, fontSize: 12.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1 }}>{display}</span>
      <span aria-hidden style={{ fontSize: 9, color: C.tx3 }}>▼</span>
      <select
        aria-label={label}
        value={known ? value! : NONE}
        onChange={(e) => onChange(e.target.value === NONE ? null : e.target.value)}
        style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer", width: "100%", fontSize: 16 }}
      >
        <option value={NONE}>Aucun tour prévu</option>
        {blocks.map((b) => (
          <option key={b.ref} value={b.ref}>{plannedOptionLabel(blocks, b)}</option>
        ))}
      </select>
    </span>
  );
}

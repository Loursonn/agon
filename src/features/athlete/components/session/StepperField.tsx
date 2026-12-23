import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { C } from "@/lib/theme";
import { MONO } from "@/features/shared/components/seance/seanceUi";

function StepButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} style={{
      width: 48, height: 48, borderRadius: 999, flex: "none", border: `1px solid ${C.brdL}`, background: "transparent", color: C.tx,
      display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
    }}>{children}</button>
  );
}

/** − [ valeur unité ] + : durée et distance de fin de séance. Vide = « — ». */
export function StepperField({ id, label, value, unit, onChange, onStep, decimal = false, dashed = false, minusLabel, plusLabel }: {
  id: string;
  /** Lu par les lecteurs d'écran si aucun <label htmlFor> ne le porte. */
  label?: string;
  value: string;
  unit: string;
  onChange: (raw: string) => void;
  onStep: (dir: 1 | -1) => void;
  decimal?: boolean;
  /** Contour orange pointillé : valeur prévue, non confirmée. */
  dashed?: boolean;
  minusLabel: string;
  plusLabel: string;
}) {
  const clean = (raw: string) => (decimal ? raw.replace(/[^\d.,]/g, "").slice(0, 6) : raw.replace(/\D/g, "").slice(0, 3));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <StepButton label={minusLabel} onClick={() => onStep(-1)}><Minus size={18} /></StepButton>
      <div style={{
        flex: 1, minWidth: 0, height: 56, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        background: C.s2, border: dashed ? `1px dashed ${C.o}` : `1px solid ${C.brdL}`, borderRadius: 14, padding: "0 12px",
      }}>
        <input
          id={id} aria-label={label}
          type="text" inputMode={decimal ? "decimal" : "numeric"}
          value={value}
          onChange={(e) => onChange(clean(e.target.value))}
          placeholder="—"
          style={{
            ...MONO, width: `${Math.max(2, value.length) + 0.3}ch`, minWidth: 0, flex: "0 1 auto", textAlign: "right", fontSize: 30, lineHeight: 1,
            background: "transparent", border: 0, color: C.tx, outline: "none", padding: 0,
          }}
        />
        <span style={{ ...MONO, fontSize: 14, color: C.tx2 }}>{unit}</span>
      </div>
      <StepButton label={plusLabel} onClick={() => onStep(1)}><Plus size={18} /></StepButton>
    </div>
  );
}

import { C } from "@/lib/theme";
import type { EditScope } from "@/lib/sessionEditScope";

/**
 * Pied des fenêtres « Modifier la séance » du Planning : la portée se choisit
 * en enregistrant (décision Hugo 2026-12-07).
 */
export function ScopeButtons({ disabled, pending, onCancel, onApply }: {
  disabled: boolean;
  pending: boolean;
  onCancel: () => void;
  onApply: (scope: EditScope) => void;
}) {
  const btn = (primary: boolean) => ({
    padding: "10px 16px", borderRadius: 4, fontSize: 12, fontWeight: 700, fontFamily: "inherit",
    cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1,
    border: "1px solid " + (primary ? C.ac : C.ac + "40"),
    background: primary ? C.ac : C.acS,
    color: primary ? C.ink : C.ac,
  });
  return (
    <div style={{
      padding: "12px 20px", borderTop: "1px solid " + C.brd, background: C.bg,
      display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", flexShrink: 0,
    }}>
      <button
        onClick={onCancel}
        disabled={pending}
        style={{
          padding: "10px 14px", borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent",
          color: C.tx3, fontSize: 12, fontWeight: 600, cursor: pending ? "default" : "pointer", fontFamily: "inherit",
        }}
      >
        Annuler
      </button>
      <div style={{ flex: 1 }} />
      {pending ? (
        <span style={{ fontSize: 12, color: C.tx3 }}>Enregistrement…</span>
      ) : (
        <>
          <button onClick={() => onApply("one")} disabled={disabled} style={btn(false)}>
            Appliquer sur cette séance uniquement
          </button>
          <button onClick={() => onApply("following")} disabled={disabled} style={btn(true)}>
            Appliquer sur cette séance et les suivantes
          </button>
        </>
      )}
    </div>
  );
}

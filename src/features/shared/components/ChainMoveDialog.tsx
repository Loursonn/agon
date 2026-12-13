/**
 * Déplacer une séance enchaînée (coach au Planning, athlète dans Programme) :
 * « Déplacer aussi … ? ». Oui = toutes les séances de l'enchaînement et
 * l'enchaînement changent de jour ; « Seulement celle-ci » = la séance part
 * seule et sort de l'enchaînement (décision Hugo 13/12/2026 : l'athlète choisit).
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { C } from "@/lib/theme";

export function ChainMoveDialog({ title, others, toLabel, busy, error, onAll, onOnly, onCancel }: {
  /** Séance déplacée. */
  title: string;
  /** Noms des autres séances de l'enchaînement. */
  others: string[];
  /** « jeudi 17 décembre ». */
  toLabel: string;
  busy?: boolean;
  error?: string | null;
  onAll: () => void;
  onOnly: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, busy]);

  const list = others.length === 1 ? `« ${others[0]} »` : others.map((o) => `« ${o} »`).join(" et ");
  return createPortal(
    <>
      <div onClick={() => !busy && onCancel()} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="alertdialog"
        aria-label="Déplacer une séance enchaînée"
        style={{
          position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 81,
          width: 420, maxWidth: "calc(100vw - 24px)", background: C.s1, border: "1px solid " + C.brdL,
          borderRadius: 14, padding: 20, display: "flex", flexDirection: "column", gap: 14, color: C.tx,
        }}
      >
        <div style={{ fontSize: 16, fontWeight: 500 }}>Déplacer aussi {list} ?</div>
        <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>
          « {title} » est enchaînée avec {others.length > 1 ? "ces séances" : "cette séance"}. Tu la déplaces au {toLabel}.
        </div>
        {error && <div role="alert" style={{ fontSize: 12, color: C.r }}>{error}</div>}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button onClick={onAll} disabled={busy} style={{
            minHeight: 48, borderRadius: 12, border: "none", background: C.ac, color: C.ink,
            fontFamily: "inherit", fontSize: 15, fontWeight: 600, cursor: "pointer", opacity: busy ? 0.5 : 1,
          }}>{busy ? "Déplacement…" : `Déplacer les ${others.length + 1} séances`}</button>
          <button onClick={onOnly} disabled={busy} style={{
            minHeight: 44, borderRadius: 12, border: "1px solid " + C.brdL, background: "transparent", color: C.tx,
            fontFamily: "inherit", fontSize: 14, cursor: "pointer",
          }}>Seulement « {title} » (l'enchaînement est défait)</button>
          <button onClick={onCancel} disabled={busy} style={{
            minHeight: 44, borderRadius: 12, border: "none", background: "transparent", color: C.tx2,
            fontFamily: "inherit", fontSize: 14, cursor: "pointer",
          }}>Annuler</button>
        </div>
      </div>
    </>,
    document.body,
  );
}

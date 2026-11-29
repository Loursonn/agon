import { C, alpha } from "@/lib/theme";

/**
 * Confirmation de « Annuler la séance » (séance lancée par erreur, muscu ou
 * énergie). Rien n'est effacé avant « Annuler la séance ».
 */
export function CancelSessionConfirm({
  name, detail, pending, onConfirm, onClose,
}: {
  name?: string | null;
  /** Ce qui sera effacé (« Les séries saisies sont effacées. »). */
  detail: string;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Annuler la séance ?"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 320, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: C.s1, borderRadius: 14, padding: "22px 20px", maxWidth: 340, width: "100%", border: "1px solid " + C.brd, display: "flex", flexDirection: "column", gap: 10 }}
      >
        <div style={{ fontSize: 16, fontWeight: 700, color: C.tx }}>Annuler la séance ?</div>
        {name && <div style={{ fontSize: 13, color: C.tx2 }}>{name}</div>}
        <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>
          {detail} La séance reste dans ton programme, à faire.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            style={{ height: 46, borderRadius: 10, border: "1px solid " + alpha(C.rouge, 0.5), background: alpha(C.rouge, 0.12), color: C.rouge, fontSize: 14, fontWeight: 700, cursor: pending ? "default" : "pointer", fontFamily: "inherit", opacity: pending ? 0.6 : 1 }}
          >
            {pending ? "Annulation…" : "Annuler la séance"}
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{ height: 46, borderRadius: 10, border: "1px solid " + C.brdL, background: "transparent", color: C.tx, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
          >
            Garder la séance
          </button>
        </div>
      </div>
    </div>
  );
}

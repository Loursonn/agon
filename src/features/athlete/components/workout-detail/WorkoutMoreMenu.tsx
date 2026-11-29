import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { C, alpha } from "@/lib/theme";

/**
 * Menu ⋯ de l'en-tête d'une séance faite : « Annuler la complétion », avec
 * confirmation (la séance redevient en cours, la saisie est gardée).
 */
export function WorkoutMoreMenu({ pending, onReopen }: { pending: boolean; onReopen: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Plus d'actions"
            style={{ width: 36, height: 36, flexShrink: 0, borderRadius: 4, border: `1px solid ${C.brdL}`, background: "transparent", color: C.tx2, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <MoreHorizontal size={18} />
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-auto border-agon-brd bg-agon-s1 p-1">
          <button
            type="button"
            onClick={() => { setOpen(false); setConfirm(true); }}
            style={{ display: "block", width: "100%", minHeight: 44, padding: "0 14px", border: "none", background: "transparent", color: C.tx, fontSize: 14, textAlign: "left", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}
          >
            Annuler la complétion
          </button>
        </PopoverContent>
      </Popover>

      {confirm && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Annuler la complétion ?"
          onClick={() => setConfirm(false)}
          style={{ position: "fixed", inset: 0, zIndex: 320, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: C.s1, borderRadius: 14, padding: "22px 20px", maxWidth: 340, width: "100%", border: "1px solid " + C.brd, display: "flex", flexDirection: "column", gap: 10 }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, color: C.tx }}>Annuler la complétion ?</div>
            <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>
              La séance redevient en cours. Tes séries saisies sont gardées.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
              <button
                type="button"
                disabled={pending}
                onClick={() => { onReopen(); setConfirm(false); }}
                style={{ height: 46, borderRadius: 10, border: "1px solid " + alpha(C.o, 0.5), background: alpha(C.o, 0.12), color: C.o, fontSize: 14, fontWeight: 700, cursor: pending ? "default" : "pointer", fontFamily: "inherit", opacity: pending ? 0.6 : 1 }}
              >
                Annuler la complétion
              </button>
              <button
                type="button"
                onClick={() => setConfirm(false)}
                style={{ height: 46, borderRadius: 10, border: "1px solid " + C.brdL, background: "transparent", color: C.tx, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}
              >
                Garder la séance faite
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

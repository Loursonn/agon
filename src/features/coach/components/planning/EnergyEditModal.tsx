/**
 * EnergyEditModal
 * « Modifier la séance » depuis l'aperçu du Planning (énergie, spécifique /
 * HYROX) : l'éditeur de séance dans une fenêtre centrée, au lieu de la page.
 * La portée se choisit en enregistrant (cette séance / et les suivantes,
 * cet athlète seulement : la séance de la banque ne change pas).
 *
 * z-index 50 et rendu en fin de <body> : les menus de l'éditeur (Select,
 * fenêtres d'import, z-50, rendus après) passent au-dessus.
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { EnergySessionEditor } from "@/features/coach/pages/EnergySessionEditorPage";
import { useApplyEnergyEdit } from "@/features/coach/hooks/useApplySessionEdit";
import { ScopeButtons } from "./ScopeButtons";

interface Props {
  event: CalEvent;
  athleteId: string;
  onClose: () => void;
  onSaved: () => void;
}

export function EnergyEditModal({ event, athleteId, onClose, onSaved }: Props) {
  const sessionId = event.energySessionId ?? (event.raw?.energy_session_id as string | undefined);
  const { data: session } = useEnergySession(sessionId);
  const apply = useApplyEnergyEdit(athleteId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Échap ferme d'abord les menus ouverts de l'éditeur (Radix arrête l'événement)
      if (e.key === "Escape" && !e.defaultPrevented && !apply.isPending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, apply.isPending]);

  return createPortal(
    <>
      <div onClick={() => !apply.isPending && onClose()} style={{ position: "fixed", inset: 0, zIndex: 50, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="dialog"
        aria-label="Modifier la séance"
        style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 50, transform: "translate(-50%, -50%)",
          width: 1180, maxWidth: "96vw", height: "92vh", background: C.bg, borderRadius: 6,
          border: "1px solid " + C.brd, display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ padding: "14px 20px", borderBottom: "1px solid " + C.brd, display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <div style={{ flex: 1, fontSize: 15, fontWeight: 800, color: C.tx }}>Modifier la séance</div>
          <button
            onClick={onClose}
            disabled={apply.isPending}
            aria-label="Fermer"
            style={{
              width: 32, height: 32, borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent",
              color: C.tx3, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          ><X size={15} /></button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" }}>
          {!sessionId ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>Séance introuvable.</div>
          ) : (
            <EnergySessionEditor
              athleteId={athleteId}
              sessionId={sessionId}
              embedded={{
                onCancel: onClose,
                footer: (build) => (
                  <ScopeButtons
                    disabled={!session || apply.isPending}
                    pending={apply.isPending}
                    onCancel={onClose}
                    onApply={(scope) => {
                      if (!session) return;
                      apply.mutate(
                        { scope, date: event.date, assignmentId: event.id, session, payload: build() },
                        { onSuccess: onSaved },
                      );
                    }}
                  />
                ),
              }}
            />
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}

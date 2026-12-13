import { useEffect } from "react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { SessionPreviewModal } from "@/features/coach/components/energy/SessionPreviewModal";
import { EnergyDetailView } from "./EnergyDetailView";

/**
 * Aperçu centré d'une séance énergie / spécifique (HYROX) du Planning :
 * statut de la séance programmée puis son contenu. `onEdit` : bouton
 * « Modifier la séance » (séance à venir).
 */
export function EnergyEventPreview({ event, athleteId, onClose, onEdit, onQuickEdit, onChain, chainLabel }: {
  event: CalEvent;
  athleteId: string;
  onClose: () => void;
  onEdit?: () => void;
  onQuickEdit?: () => void;
  onChain?: () => void;
  chainLabel?: string;
}) {
  const sessionId = event.energySessionId ?? (event.raw?.energy_session_id as string | undefined);
  const { data: session, isLoading } = useEnergySession(sessionId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (isLoading || !session) {
    return (
      <>
        <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.65)" }} />
        <div style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 61,
          transform: "translate(-50%, -50%)",
          width: 760, maxWidth: "96vw",
          background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
          padding: "40px", textAlign: "center", color: C.tx3, fontSize: 13,
        }}>
          {isLoading ? "Chargement…" : "Séance introuvable."}
        </div>
      </>
    );
  }
  return (
    <SessionPreviewModal
      session={{ ...session, name: event.title || session.name }}
      athleteId={athleteId}
      centered
      extra={<EnergyDetailView event={event} />}
      onEdit={onEdit}
      onQuickEdit={onQuickEdit}
      onChain={onChain}
      chainLabel={chainLabel}
      onClose={onClose}
    />
  );
}

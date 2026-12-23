import { C } from "@/lib/theme";
import { ShareSessionLauncher } from "@/features/athlete/components/share/ShareSessionButton";
import { SessionPreviewModal } from "@/features/coach/components/energy/SessionPreviewModal";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { useEnergyAssignment } from "@/features/shared/hooks/useEnergyAssignment";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { EnergyPreviewOverlay as EnergyDayOverlay } from "@/features/athlete/components/today/EnergyPreviewOverlay";
import type { UnifiedCalendarEvent } from "@/features/shared/hooks/useUnifiedCalendar";

// ── Energy preview overlay ────────────────────────────────────────────────────

export function EnergyPreviewOverlay({
  energySessionId, assignmentId, scheduledDate, initialStatus, today,
  athleteId, onClose,
  onRescheduleToToday, onCancel,
}: {
  energySessionId: string;
  assignmentId: string;
  scheduledDate: string;
  initialStatus: string;
  today: string;
  athleteId: string;
  onClose: () => void;
  onRescheduleToToday: () => void;
  onCancel: () => void;
}) {
  const navigate = useNavigate();
  const { data: librarySession, isLoading, isError } = useEnergySession(energySessionId);
  const isCompleted = initialStatus === "completed";
  // Séance faite : ce qui était prévu ce jour-là.
  const { data: assignment } = useEnergyAssignment(athleteId, isCompleted ? assignmentId : null);
  const session = assignment?.energy_sessions ?? librarySession;
  const [isNowToday, setIsNowToday] = useState(scheduledDate === today);
  // Partage en story (séance prévue ou faite), comme partout ailleurs.
  const [sharing, setSharing] = useState(false);

  if (!energySessionId || isError || (!isLoading && !session)) return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.65)" }} />
      <div style={{
        position: "fixed", top: "50%", left: "50%", zIndex: 61,
        transform: "translate(-50%,-50%)", width: 420, maxWidth: "96vw",
        background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
        padding: 40, textAlign: "center", color: C.tx3, fontSize: 13,
        display: "flex", flexDirection: "column", alignItems: "center", gap: 12,
      }}>
        <span>Séance introuvable</span>
        <button onClick={onClose} style={{ padding: "7px 14px", borderRadius: 4, border: "1px solid " + C.brdL, background: "transparent", color: C.tx2, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>Fermer</button>
      </div>
    </>
  );
  if (isLoading) return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,0.65)" }} />
      <div style={{
        position: "fixed", top: "50%", left: "50%", zIndex: 61,
        transform: "translate(-50%,-50%)", width: 420, maxWidth: "96vw",
        background: C.s1, borderRadius: 6, border: "1px solid " + C.brd,
        padding: 40, textAlign: "center", color: C.tx3, fontSize: 13,
      }}>Chargement…</div>
    </>
  );
  if (!session) return null;

  // Séance d'énergie du jour (ou déjà faite) : même parcours que l'accueil
  // (lecture, plein écran, faite sur la montre, notation — planche EnergieTel).
  const energyKind = session.session_kind !== "specifique" && session.format !== "classique";
  if (energyKind && (isNowToday || isCompleted)) {
    const event = {
      id: assignmentId, energySessionId, status: initialStatus, date: isNowToday ? today : scheduledDate, raw: {},
    } as unknown as UnifiedCalendarEvent;
    return <EnergyDayOverlay event={event} athleteId={athleteId} onClose={onClose} />;
  }

  // — Preview mode —
  const startLabel = !isCompleted
    ? (isNowToday ? "Faire la séance ▶" : "Faire la séance aujourd'hui")
    : undefined;

  const onStartFn = !isCompleted
    ? isNowToday
      // Spécifique : même écran que depuis l'accueil (blocs, minuteur, durée,
      // distance, RPE, douleur). L'ancien parcours n'affichait pas les blocs du
      // format classique et n'enregistrait rien de tout cela.
      ? () => { onClose(); navigate(`/athlete/specific/${assignmentId}`); }
      : () => { onRescheduleToToday(); setIsNowToday(true); }
    : undefined;

  return (
    <>
      <SessionPreviewModal
        session={session}
        athleteId={athleteId}
        onClose={onClose}
        onStart={onStartFn}
        startLabel={startLabel}
        onCancel={isCompleted ? onCancel : undefined}
        onShare={() => setSharing(true)}
      />
      {sharing && <ShareSessionLauncher target={{ kind: "energy", id: assignmentId }} onClose={() => setSharing(false)} />}
    </>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarCheck, Pencil } from "lucide-react";
import { C } from "@/lib/theme";
import { useEnergyAssignment } from "@/features/shared/hooks/useEnergyAssignment";
import { useEnergySession } from "@/features/shared/hooks/useEnergySessions";
import { SessionPreviewModal } from "@/features/coach/components/energy/SessionPreviewModal";
import { buttonStyle } from "@/features/shared/components/seance/seanceUi";

/**
 * Écran d'une activité de montre rattachée à une séance énergie prévue (coach) :
 * le programme prévu et sa modification restent à un clic, puisque le clic sur
 * la séance ouvre désormais directement l'activité réalisée.
 */
export function PlannedSessionActions({ athleteId, assignmentId }: { athleteId: string; assignmentId: string }) {
  const navigate = useNavigate();
  const [previewOpen, setPreviewOpen] = useState(false);
  const { data: assignment } = useEnergyAssignment(athleteId, assignmentId);
  const sessionId = assignment?.energy_session_id ?? null;
  const { data: session } = useEnergySession(previewOpen ? sessionId : null);
  if (!sessionId) return null;

  const edit = () => navigate(`/coach/athletes/${athleteId}/energy/${sessionId}/edit`);
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <span style={{ fontSize: 12, color: C.tx3 }}>Séance prévue :</span>
      <button type="button" style={buttonStyle("ghost")} onClick={() => setPreviewOpen(true)}>
        <CalendarCheck size={14} /> Voir le prévu
      </button>
      <button type="button" style={buttonStyle("ghost")} onClick={edit}>
        <Pencil size={14} /> Modifier la séance
      </button>
      {previewOpen && session && (
        <SessionPreviewModal session={session} athleteId={athleteId} onEdit={edit} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
}

/**
 * Clic sur une séance du Planning (muscu, énergie, spécifique / HYROX) :
 * aperçu centré du contenu, puis « Modifier la séance » dans une fenêtre
 * centrée (décision Hugo 2026-12-07). Une séance faite ou commencée reste en
 * lecture seule (Prévu / Réalisé).
 */
import { useState } from "react";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import { WorkoutRecapModal } from "./day-details/WorkoutRecapModal";
import { EnergyEventPreview } from "./day-details/EnergyEventPreview";
import { WorkoutEditModal } from "./WorkoutEditModal";
import { EnergyEditModal } from "./EnergyEditModal";
import { EnergyQuickEditModal } from "./EnergyQuickEditModal";
import { isEditableFromPlanning } from "@/lib/sessionEditScope";

export function PlanningSessionPreview({ event, athleteId, coachId, onClose }: {
  event: CalEvent;
  athleteId: string;
  coachId: string;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [quick, setQuick] = useState(false);
  const editable = isEditableFromPlanning(event);
  const onEdit = editable ? () => setEditing(true) : undefined;

  if (event.type === "energy") {
    if (editing) return <EnergyEditModal event={event} athleteId={athleteId} onClose={() => setEditing(false)} onSaved={onClose} />;
    if (quick) {
      return (
        <EnergyQuickEditModal
          event={event} athleteId={athleteId}
          onClose={() => setQuick(false)} onSaved={onClose}
          onFullEdit={() => { setQuick(false); setEditing(true); }}
        />
      );
    }
    return <EnergyEventPreview event={event} athleteId={athleteId} onClose={onClose} onEdit={onEdit} onQuickEdit={editable ? () => setQuick(true) : undefined} />;
  }
  return editing
    ? <WorkoutEditModal event={event} athleteId={athleteId} coachId={coachId} onClose={() => setEditing(false)} onSaved={onClose} />
    : <WorkoutRecapModal event={event} athleteId={athleteId} onClose={onClose} onEdit={onEdit} />;
}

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
import type { ActiveChain } from "@shared/domain/sessionChains";
import { SessionChainDialog } from "./chains/SessionChainDialog";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { linkedWatchActivity, watchResultOf } from "@/lib/watchResult";
import { useLocation, useNavigate } from "react-router-dom";
import { coachSeancePath } from "@/lib/linkedActivity";

export function PlanningSessionPreview({ event, athleteId, coachId, dayEvents = [], chain, cycleEnd, onClose }: {
  event: CalEvent;
  athleteId: string;
  coachId: string;
  /** Séances du même jour : « Enchaîner… ». */
  dayEvents?: CalEvent[];
  /** Enchaînement actif qui contient la séance. */
  chain?: ActiveChain;
  cycleEnd?: string | null;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [quick, setQuick] = useState(false);
  const [chaining, setChaining] = useState(false);
  const editable = isEditableFromPlanning(event);
  const onEdit = editable ? () => setEditing(true) : undefined;
  // Une séance à venir s'enchaîne ; un enchaînement existant s'ouvre toujours (délier).
  const onChain = editable || chain ? () => setChaining(true) : undefined;
  // Muscu faite avec une montre : le récap montre aussi le résultat de la montre.
  const { data: watchDays } = usePlannedVsDone(event.type === "workout" ? athleteId : undefined, event.date, event.date);
  const watchAct = event.type === "workout" ? linkedWatchActivity(watchDays?.[0], "workout", event.id) : null;
  const navigate = useNavigate();
  const location = useLocation();
  const watch = watchAct ? {
    result: watchResultOf(watchAct),
    open: () => navigate(coachSeancePath(athleteId, watchAct.id), { state: { back: { to: location.pathname + location.search, label: "Planning" } } }),
  } : undefined;
  const chainLabel = chain ? `Enchaînement (${chain.keys.length})` : "Enchaîner…";

  if (chaining) {
    return (
      <SessionChainDialog
        athleteId={athleteId} event={event} dayEvents={dayEvents} chain={chain} cycleEnd={cycleEnd}
        onClose={() => setChaining(false)} onSaved={onClose}
      />
    );
  }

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
    return <EnergyEventPreview event={event} athleteId={athleteId} onClose={onClose} onEdit={onEdit} onQuickEdit={editable ? () => setQuick(true) : undefined} onChain={onChain} chainLabel={chainLabel} />;
  }
  return editing
    ? <WorkoutEditModal event={event} athleteId={athleteId} coachId={coachId} onClose={() => setEditing(false)} onSaved={onClose} />
    : <WorkoutRecapModal event={event} athleteId={athleteId} onClose={onClose} onEdit={onEdit} onChain={onChain} chainLabel={chainLabel} watch={watch} />;
}

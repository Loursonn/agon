/**
 * WorkoutEditModal
 * « Modifier la séance » depuis l'aperçu du Planning (muscu) : nom et contenu
 * dans une fenêtre centrée ; la portée se choisit en enregistrant :
 * « cette séance uniquement » ou « cette séance et les suivantes ».
 */
import { criterionField } from "@shared/domain/sessionEntry";
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { C } from "@/lib/theme";
import type { CalEvent } from "@/features/shared/hooks/useUnifiedCalendar";
import type { AthleteModifications } from "@/features/shared/types/athlete";
import { SessionBlocEditor } from "@/features/coach/components/programmation/SessionBlocEditor";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import type { Bloc, ProgSession } from "@/features/coach/components/programmation/types";
import { useSessionOccurrence } from "@/features/shared/hooks/useSessionOccurrence";
import { useApplyWorkoutEdit } from "@/features/coach/hooks/useApplySessionEdit";
import type { EditScope } from "@/lib/sessionEditScope";
import { ScopeButtons } from "./ScopeButtons";

interface Props {
  event: CalEvent;
  athleteId: string;
  coachId: string;
  onClose: () => void;
  /** Enregistré : l'aperçu se ferme aussi. */
  onSaved: () => void;
}

export function WorkoutEditModal({ event, athleteId, coachId, onClose, onSaved }: Props) {
  const sessionId = event.raw?.session_id as string | undefined;
  const isProjected = event.raw?.source === "block_plan";
  const override = ((event.raw?.athlete_modifications as AthleteModifications | null) ?? null)?.coachOverride ?? null;

  const { data: sessions, isSuccess, isLoading } = useProgrammation(athleteId);
  const { data: occurrence, isLoading: loadingOcc } = useSessionOccurrence(
    athleteId, isProjected ? undefined : sessionId, isProjected ? undefined : event.date,
  );
  const week = isProjected ? Number(event.raw?.week ?? 1) : (occurrence ?? 1);
  const original = sessions?.find((s) => s.id === sessionId) ?? null;
  const apply = useApplyWorkoutEdit(athleteId);

  // Brouillon : la version de ce jour (adaptation déjà posée) ou le modèle du programme.
  const [draft, setDraft] = useState<ProgSession | null>(null);
  useEffect(() => {
    if (draft || !original || (!isProjected && loadingOcc)) return;
    setDraft(structuredClone({
      ...original,
      name: event.title || original.name,
      ...(override?.blocs?.length
        ? { blocs: override.blocs as Bloc[], fiches: override.fiches, multi_semaine: false, success_criterion: override.success_criterion ?? criterionField(original.success_criterion, week) }
        : {}),
    }));
  }, [draft, original, isProjected, loadingOcc, override, event.title, week]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !apply.isPending) onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, apply.isPending]);

  function save(scope: EditScope) {
    if (!draft || !original) return;
    apply.mutate(
      {
        scope, date: event.date, logId: isProjected ? null : event.id, hadOverride: !!override,
        dayName: event.title || original.name, week, coachId, original, draft,
      },
      { onSuccess: onSaved },
    );
  }

  const loading = isLoading || (!isProjected && loadingOcc) || (isSuccess && !!original && !draft);

  return (
    <>
      <div onClick={() => !apply.isPending && onClose()} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,0.6)" }} />
      <div
        role="dialog"
        aria-label="Modifier la séance"
        style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 81, transform: "translate(-50%, -50%)",
          width: 760, maxWidth: "96vw", maxHeight: "92vh", background: C.bg, borderRadius: 6,
          border: "1px solid " + C.brd, display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid " + C.brd, display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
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

        <div style={{ flex: 1, overflowY: "auto", padding: "12px 20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>Chargement…</div>
          ) : !isSuccess || !draft ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>
              {isSuccess ? "Cette séance n'existe plus dans la programmation de l'athlète." : "Impossible de charger la programmation."}
            </div>
          ) : (
            <>
              <label style={{ display: "block", fontSize: 11, color: C.tx3, marginBottom: 4 }} htmlFor="edit-session-name">
                Nom de la séance
              </label>
              <input
                id="edit-session-name"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                style={{
                  width: "100%", padding: "9px 12px", borderRadius: 4, border: "1px solid " + C.brdL,
                  background: C.s1, color: C.tx, fontSize: 14, fontFamily: "inherit", marginBottom: 14,
                }}
              />
              <SessionBlocEditor session={draft} cycleId={undefined} athleteId={athleteId} onChange={setDraft} initialWeek={week} />
            </>
          )}
        </div>

        <ScopeButtons
          disabled={!draft || apply.isPending}
          pending={apply.isPending}
          onCancel={onClose}
          onApply={save}
        />
      </div>
    </>
  );
}

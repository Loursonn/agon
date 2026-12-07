/**
 * CoachSessionOverrideModal
 * Lets the coach adapt a session for ONE specific day (one workout_log), without
 * touching the shared template or any other occurrence. Reuses SessionBlocEditor;
 * the edited blocs are stored flattened (single week) in
 * workout_logs.athlete_modifications.coachOverride (see useCoachSessionOverride).
 */
import { useState, useEffect, useMemo } from "react";
import { X, RotateCcw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { C, H } from "@/lib/theme";
import { getWorkoutLog } from "@/api/workouts";
import { useProgrammation } from "@/features/coach/components/programmation/hooks/useProgrammation";
import { SessionBlocEditor } from "@/features/coach/components/programmation/SessionBlocEditor";
import { defaultExerciceParams } from "@/features/coach/components/programmation/types";
import type { Bloc, ProgSession } from "@/features/coach/components/programmation/types";
import { useCoachSessionOverride } from "@/features/shared/hooks/useCoachSessionOverride";
import type { AthleteModifications } from "@/features/shared/types/athlete";
import { flattenFichesToWeek } from "@/features/shared/types/fiches";
import { resolveExerciceParams, resolveVideoRequest } from "@/lib/sessionOccurrence";
import { useSessionOccurrence } from "@/features/shared/hooks/useSessionOccurrence";
import { useRenameWorkoutLog } from "@/features/coach/hooks/useRenameSession";

// ── Param flattening ─────────────────────────────────────────────────────────

/** Deep-clones blocs and collapses per-week params to a single flat week. */
function flattenBlocsToWeek(blocs: Bloc[], week: number): Bloc[] {
  return (structuredClone(blocs) as Bloc[]).map((b) => ({
    ...b,
    ...(b.fiches ? { fiches: flattenFichesToWeek(b.fiches, week) } : {}),
    exercices: b.exercices.map((ex) => ({
      ...ex,
      multi_semaine: false,
      params: resolveExerciceParams(ex.params, week) ?? defaultExerciceParams(),
      // Demande de retour vidéo de ce jour, figée
      video_request: (() => {
        const v = resolveVideoRequest(ex, week);
        return v ? { "1": v } : undefined;
      })(),
    })),
  }));
}

interface Props {
  workoutLogId: string;
  athleteId: string;
  onClose: () => void;
}

export function CoachSessionOverrideModal({ workoutLogId, athleteId, onClose }: Props) {
  const { mutate: saveOverride, isPending: savingOverride } = useCoachSessionOverride();
  const renameLog = useRenameWorkoutLog(athleteId);
  const isPending = savingOverride || renameLog.isPending;
  // Nom de ce jour (workout_logs.session_name) et blocs de départ, pour n'écrire que ce qui change
  const [dayName, setDayName] = useState<string | null>(null);
  const [initialBlocs, setInitialBlocs] = useState<string | null>(null);

  // ── Fetch the log (source session + week + existing override) ──────────────
  const { data: wlog, isLoading: loadingLog } = useQuery({
    queryKey: ["coach-override-log", workoutLogId],
    staleTime: 0,
    queryFn: () => getWorkoutLog(workoutLogId),
  });

  const { data: progSessions = [], isLoading: loadingSessions } = useProgrammation(athleteId);
  // Occurrence de ce jour (n-ième fois que la séance est planifiée)
  const { data: occurrence, isLoading: loadingOcc } = useSessionOccurrence(
    athleteId, wlog?.session_id ?? undefined, wlog?.scheduled_date ?? undefined,
  );

  const sourceSession = useMemo<ProgSession | undefined>(
    () => progSessions.find((s) => s.id === wlog?.session_id),
    [progSessions, wlog?.session_id],
  );

  const existingOverride = useMemo(
    () => (wlog?.athlete_modifications as AthleteModifications | null)?.coachOverride ?? null,
    [wlog?.athlete_modifications],
  );

  // ── Local editable session (single week, multi_semaine off) ────────────────
  const [session, setSession] = useState<ProgSession | null>(null);

  useEffect(() => {
    if (session) return; // seed once
    if (loadingLog || loadingSessions || (!!wlog?.session_id && loadingOcc)) return;

    const weekNumber = occurrence ?? 1;
    const name = sourceSession?.name ?? wlog?.session_name ?? "Séance";

    let blocs: Bloc[];
    if (existingOverride?.blocs?.length) {
      blocs = structuredClone(existingOverride.blocs) as Bloc[];
    } else if (sourceSession) {
      blocs = flattenBlocsToWeek(sourceSession.blocs, weekNumber);
    } else {
      blocs = [];
    }

    // Fiches de séance : celles de l'override, sinon celles du modèle pour cette semaine
    const fiches = existingOverride
      ? existingOverride.fiches
      : flattenFichesToWeek(sourceSession?.fiches, weekNumber);

    setDayName(wlog?.session_name ?? name);
    setInitialBlocs(JSON.stringify({ blocs, fiches: fiches ?? null }));
    setSession({
      id: sourceSession?.id ?? wlog?.session_id ?? "override",
      name,
      short: sourceSession?.short ?? name.slice(0, 3).toUpperCase(),
      recurrence: "once",
      multi_semaine: false,
      blocs,
      ...(fiches?.length ? { fiches } : {}),
    });
  }, [session, loadingLog, loadingSessions, loadingOcc, occurrence, wlog, sourceSession, existingOverride]);

  const loading = loadingLog || loadingSessions || !session;
  const canEdit = !!sourceSession || !!existingOverride;

  async function handleSave() {
    if (!session) return;
    const name = (dayName ?? "").trim();
    if (name && name !== wlog?.session_name) {
      try { await renameLog.mutateAsync({ logId: workoutLogId, name }); } catch { return; }
    }
    // Seul le nom a changé : pas d'adaptation créée pour rien
    const contentChanged = JSON.stringify({ blocs: session.blocs, fiches: session.fiches ?? null }) !== initialBlocs;
    if (!contentChanged && !existingOverride) { onClose(); return; }
    saveOverride(
      { workoutLogId, athleteId, override: { blocs: session.blocs, fiches: session.fiches } },
      { onSuccess: onClose },
    );
  }

  function handleReset() {
    saveOverride({ workoutLogId, athleteId, override: null }, { onSuccess: onClose });
  }

  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.6)" }} />
      <div
        style={{
          position: "fixed", top: "50%", left: "50%", zIndex: 71,
          transform: "translate(-50%, -50%)",
          width: 640, maxWidth: "96vw", maxHeight: "92vh",
          background: C.bg, borderRadius: 6, border: "1px solid " + C.brd,
          display: "flex", flexDirection: "column", overflow: "hidden",
        }}
      >
        {/* Header */}
        <div style={{
          padding: "16px 20px", borderBottom: "1px solid " + C.brd,
          display: "flex", alignItems: "center", gap: 10, flexShrink: 0,
        }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: C.tx }}>
              Modifier ce jour seulement
            </div>
            <div style={{ fontSize: 11, color: C.tx3, marginTop: 2 }}>
              Nom, exercices et charges pour cette date uniquement ; le programme ne change pas
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 32, height: 32, borderRadius: 4,
              border: "1px solid " + C.brdL, background: "transparent",
              color: C.tx3, cursor: "pointer", fontFamily: "inherit",
              display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
            }}
          ><X size={15} /></button>
        </div>

        {existingOverride && (
          <div style={{
            padding: "8px 20px", fontSize: 11, color: H.ambre,
            background: `${H.ambre}14`, borderBottom: "1px solid " + C.brd, flexShrink: 0,
          }}>
            Cette séance est déjà adaptée pour ce jour. Modifie ou réinitialise.
          </div>
        )}

        {/* Body */}
        <div style={{ flex: 1, overflowY: "auto", padding: "8px 20px" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>
              Chargement…
            </div>
          ) : !canEdit ? (
            <div style={{ textAlign: "center", padding: "40px 0", color: C.tx3, fontSize: 13 }}>
              Édition indisponible : séance introuvable dans la programmation.
            </div>
          ) : (
            <>
            <label style={{ display: "block", fontSize: 11, color: C.tx3, margin: "6px 0 4px" }} htmlFor="day-session-name">
              Nom de la séance ce jour-là
            </label>
            <input
              id="day-session-name"
              value={dayName ?? ""}
              onChange={(e) => setDayName(e.target.value)}
              style={{
                width: "100%", padding: "9px 12px", borderRadius: 4, border: "1px solid " + C.brdL,
                background: C.s1, color: C.tx, fontSize: 14, fontFamily: "inherit", marginBottom: 12,
              }}
            />
            <SessionBlocEditor
              session={session!}
              cycleId={undefined}
              athleteId={athleteId}
              onChange={setSession}
            />
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{
          padding: "14px 20px", borderTop: "1px solid " + C.brd, flexShrink: 0,
          display: "flex", alignItems: "center", gap: 10,
        }}>
          {existingOverride && (
            <button
              onClick={handleReset}
              disabled={isPending}
              style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "10px 14px", borderRadius: 4,
                border: "1px solid " + C.r + "40", background: "transparent",
                color: C.r, fontSize: 12, fontWeight: 600,
                cursor: isPending ? "default" : "pointer", fontFamily: "inherit",
                opacity: isPending ? 0.5 : 1,
              }}
            >
              <RotateCcw size={13} />
              Réinitialiser
            </button>
          )}
          <div style={{ flex: 1 }} />
          <button
            onClick={onClose}
            disabled={isPending}
            style={{
              padding: "10px 16px", borderRadius: 4,
              border: "1px solid " + C.brdL, background: "transparent",
              color: C.tx3, fontSize: 12, fontWeight: 600,
              cursor: isPending ? "default" : "pointer", fontFamily: "inherit",
            }}
          >
            Annuler
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={isPending || !canEdit}
            style={{
              padding: "10px 18px", borderRadius: 4,
              border: "1px solid " + C.ac + "40", background: C.acS,
              color: C.ac, fontSize: 12, fontWeight: 700,
              cursor: isPending || !canEdit ? "default" : "pointer", fontFamily: "inherit",
              opacity: isPending || !canEdit ? 0.5 : 1,
            }}
          >
            {isPending ? "Enregistrement…" : "Enregistrer pour ce jour"}
          </button>
        </div>
      </div>
    </>
  );
}

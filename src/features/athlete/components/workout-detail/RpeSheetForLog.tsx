import { announceRpeValidation } from "@/lib/rpeValidation";
import { setWorkoutRpe } from "@/api/workouts";
import { RpePicker } from "@/features/athlete/components/session/RpePicker";
import { rpeColor } from "@/lib/rpeScale";
import { ACCENT } from "@/features/athlete/components/workout-detail/workoutDetailConstants";
import { C } from "@/lib/theme";
import { WORKOUT_GONE_MESSAGE } from "@/features/shared/hooks/useUpsertWorkoutRpe";
import { applyOptimisticWorkout } from "@/lib/optimisticWorkout";
import { invalidateWorkouts, isWorkoutNotFound } from "@/api/workouts";
import { notifyQueued, submitWrite } from "@/lib/offline/writes";
import { toast } from "sonner";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { SessionPainQuestion } from "@/features/athlete/components/session/SessionPainQuestion";
import { useSaveSessionPain } from "@/features/shared/hooks/useSessionPain";
import { EMPTY_SESSION_PAIN, sessionPainPayload, type SessionPainAnswer } from "@/lib/sessionPain";

// ── RPE sheet ──────────────────────────────────────────────────────────────────

export function RpeSheetForLog({
  workoutLogId,
  onClose,
}: {
  workoutLogId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const { athleteId } = useAthleteContext();
  const [rpe, setRpe] = useState<number | null>(null);
  // Question douleur de fin de séance (15/11) : Non par défaut, jamais bloquante.
  const [pain, setPain] = useState<SessionPainAnswer>(EMPTY_SESSION_PAIN);
  const painPayload = sessionPainPayload(pain);
  const savePain = useSaveSessionPain();
  const canSave = rpe != null || painPayload != null;

  const { mutate: saveRpe, isPending } = useMutation({
    // Seule source du RPE : `workout_logs.rpe_score` (RPC). L'ancien upsert
    // dans `workout_rpe` échouait au 2e RPE (doublon) et affichait
    // « RPE non enregistré » alors que la note était écrite.
    // Hors ligne : gardé en file (`workout.rpe`), affiché tout de suite.
    mutationFn: async (rpeScore: number) => {
      const res = await submitWrite("workout.rpe", { athleteId, logId: workoutLogId, rpe: rpeScore });
      return { rpeScore, queued: res.status === "queued", row: res.status === "sent" ? res.result : null };
    },
    onSuccess: ({ rpeScore, queued, row }) => {
      if (queued) {
        applyOptimisticWorkout(qc, { athleteId, logId: workoutLogId }, { rpe: rpeScore });
        notifyQueued();
      } else {
        void invalidateWorkouts(qc, { athleteId, logId: workoutLogId });
        announceRpeValidation(row, async () => {
          await setWorkoutRpe(workoutLogId, null);
          await invalidateWorkouts(qc, { athleteId, logId: workoutLogId });
        });
      }
      onClose();
    },
    onError: (err: unknown) => {
      if (isWorkoutNotFound(err)) {
        void invalidateWorkouts(qc, { athleteId, logId: workoutLogId });
        toast.error(WORKOUT_GONE_MESSAGE);
        onClose();
        return;
      }
      toast.error("RPE non enregistré — vérifie ta connexion");
    },
  });

  function handleSave() {
    if (painPayload) {
      savePain.mutate({ target: { kind: "workout", logId: workoutLogId }, athleteId, ...painPayload });
    }
    if (rpe != null) saveRpe(rpe);
    else onClose();
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        zIndex: 50,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 480,
          background: C.bg,
          borderRadius: "6px 6px 0 0",
          padding: "24px 20px 40px",
          maxHeight: "92dvh",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            fontSize: 16,
            fontWeight: 800,
            color: C.tx,
            textAlign: "center",
            marginBottom: 6,
          }}
        >
          Séance terminée !
        </div>
        <div
          style={{
            fontSize: 12,
            color: C.tx3,
            textAlign: "center",
            marginBottom: 16,
          }}
        >
          Effort global perçu ? (RPE)
        </div>
        <div style={{ marginBottom: 16 }}>
          <RpePicker value={rpe} onChange={setRpe} />
        </div>
        <div style={{ marginBottom: 20 }}>
          <SessionPainQuestion value={pain} onChange={setPain} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            onClick={onClose}
            style={{
              flex: 1,
              padding: "12px 0",
              borderRadius: 6,
              border: `1px solid ${C.brdL}`,
              background: "transparent",
              color: C.tx2,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
            }}
          >
            Passer
          </button>
          <button
            onClick={() => canSave && handleSave()}
            disabled={!canSave || isPending}
            style={{
              flex: 2,
              padding: "12px 0",
              borderRadius: 6,
              border: "none",
              background: rpe != null ? rpeColor(rpe) : canSave ? ACCENT : C.s2,
              color: canSave ? C.tx : C.tx3,
              fontSize: 13,
              fontWeight: 700,
              cursor: canSave ? "pointer" : "default",
              fontFamily: "inherit",
            }}
          >
            {isPending ? "Enregistrement…" : "Valider"}
          </button>
        </div>
      </div>
    </div>
  );
}

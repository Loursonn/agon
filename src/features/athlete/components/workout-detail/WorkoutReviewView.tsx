import { useMemo } from "react";
import type { AllSets } from "@/features/athlete/components/workout-detail/workoutDetailTypes";
import type { WorkoutBlocData } from "@/features/shared/hooks/useWorkoutSession";
import { MONO } from "@/features/shared/components/seance/seanceUi";
import { isIsoAt } from "@/lib/formatSetsReps";
import { blocColor } from "@/lib/peps";
import { C } from "@/lib/theme";
import { buildWorkoutReview, formatDuration, formatTonnage } from "@/lib/workoutReview";

/**
 * Relecture d'une séance faite : bilan en tête, puis une ligne de texte par
 * exercice (charges × reps). Lecture seule : rien ne se coche ici.
 */
export function WorkoutReviewView({ blocs, sets, rpe, durationSec, comment }: {
  blocs: WorkoutBlocData[];
  sets: AllSets;
  rpe: number | null;
  durationSec: number | null;
  comment?: string | null;
}) {
  const review = useMemo(
    () => buildWorkoutReview(blocs, sets, (p, i) => isIsoAt(p as Parameters<typeof isIsoAt>[0], i)),
    [blocs, sets],
  );
  const stats: { label: string; value: string }[] = [];
  if (durationSec != null) stats.push({ label: "Durée", value: formatDuration(durationSec) });
  stats.push({ label: "RPE", value: rpe != null ? `${rpe}/10` : "—" });
  if (review.tonnageKg != null) stats.push({ label: "Tonnage", value: formatTonnage(review.tonnageKg) });
  stats.push({ label: "Séries", value: String(review.setsDone) });

  return (
    <div data-testid="workout-review" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div
        aria-label="Bilan de la séance"
        style={{ display: "grid", gridTemplateColumns: `repeat(${stats.length}, 1fr)`, gap: 8, padding: "12px 14px", borderRadius: 14, background: C.s1, border: "1px solid " + C.brd }}
      >
        {stats.map((s) => (
          <div key={s.label} style={{ minWidth: 0 }}>
            <div style={{ ...MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx3 }}>{s.label}</div>
            <div style={{ ...MONO, fontSize: 16, fontWeight: 600, color: C.tx, marginTop: 2, whiteSpace: "nowrap" }}>{s.value}</div>
          </div>
        ))}
      </div>

      {review.blocs.map((b, bi) => (
        <div key={b.letter}>
          <div style={{ ...MONO, fontSize: 11, letterSpacing: "0.12em", textTransform: "uppercase", color: blocColor(blocs[bi]?.color, bi), marginBottom: 6 }}>
            Bloc {b.letter}{blocs[bi]?.name && blocs[bi].name.trim().toUpperCase() !== b.letter ? ` — ${blocs[bi].name}` : ""}
          </div>
          <div style={{ borderRadius: 12, background: C.s1, border: "1px solid " + C.brd, overflow: "hidden" }}>
            {b.exercises.map((ex, i) => (
              <div key={ex.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 14px", borderTop: i === 0 ? "none" : "1px solid " + C.brd }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: C.tx }}>{ex.name}</div>
                  <div style={{ ...MONO, fontSize: 12, color: C.tx2, marginTop: 2, lineHeight: 1.5 }}>
                    {ex.sets.length > 0 ? ex.sets.join(" · ") : ex.done ? "Fait" : "—"}
                    {ex.skipped > 0 && <span style={{ color: C.tx3 }}>{` · ${ex.skipped} passée${ex.skipped > 1 ? "s" : ""}`}</span>}
                  </div>
                </div>
                <span
                  aria-label={ex.done ? "Fait" : "Non fait"}
                  style={{ flex: "none", fontSize: 13, lineHeight: "20px", color: ex.done ? C.g : C.tx3 }}
                >
                  {ex.done ? "✓" : "–"}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}

      {comment && (
        <div style={{ background: C.s1, borderRadius: 12, border: `1px solid ${C.brd}`, padding: "12px 14px" }}>
          <div style={{ ...MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: C.tx3, marginBottom: 6 }}>Commentaire</div>
          <div style={{ fontSize: 13, color: C.tx2 }}>{comment}</div>
        </div>
      )}
    </div>
  );
}

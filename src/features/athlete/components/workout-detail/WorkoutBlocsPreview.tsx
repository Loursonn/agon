import type { WorkoutBlocData } from "@/features/shared/hooks/useWorkoutSession";
import { formatClusterReps } from "@/features/coach/components/programmation/clusterFormat";
import { formatReps, hasIso, isAllIso } from "@/lib/formatSetsReps";
import { blocColor } from "@/lib/peps";
import { cn } from "@/lib/utils";

/**
 * Aperçu d'une séance muscu (lecture seule) : blocs, exercices, prescription.
 * Partagé par la feuille d'aperçu du Programme et l'écran séance avant
 * « Démarrer la séance ».
 */
export function WorkoutBlocsPreview({ blocs }: { blocs: WorkoutBlocData[] }) {
  return (
    <>
      {blocs.map((bloc, blocIdx) => (
        <div key={bloc.id} className="mb-3.5">
          {/* Bloc header */}
          <div className="agon-mono mb-1.5 text-[11px] uppercase tracking-[0.12em] text-agon-tx3">
            <span style={{ color: blocColor(bloc.color, blocIdx) }}>Bloc {String.fromCharCode(65 + blocIdx)}</span>{bloc.name && bloc.name.trim().toUpperCase() !== String.fromCharCode(65 + blocIdx) ? " — " + bloc.name : ""}
          </div>
          <div className="overflow-hidden rounded-xl border border-agon-brd bg-agon-s2">
            {bloc.exercices.map((ex, idx) => {
              // Superset : chaîne d'exercices liés (superset_with_next), comme en séance
              const prevLinked = idx > 0 && !!bloc.exercices[idx - 1].superset_with_next;
              const inSuperset = prevLinked || !!ex.superset_with_next;
              let chainLen = 0;
              if (inSuperset && !prevLinked) {
                chainLen = 1;
                while (bloc.exercices[idx + chainLen - 1]?.superset_with_next && bloc.exercices[idx + chainLen]) chainLen++;
              }
              const nb = ex.params?.nb_series ?? 0;
              const reps = ex.params?.cluster
                ? formatClusterReps(ex.params.cluster)
                : ex.params?.reps?.mode === "global" ? ex.params.reps.value : "?";
              const rir = ex.params?.rir?.mode === "global" ? ex.params.rir.value : null;
              const tempo = ex.params?.tempo?.mode === "global" && ex.params.tempo.value ? ex.params.tempo.value : null;
              return (
                <div key={ex.id}>
                {chainLen > 1 && (
                  <div className={cn(
                    "border-l-[3px] border-l-agon-alerte px-3.5 pb-0 pt-1.5 text-[9px] font-extrabold tracking-[0.5px] text-agon-alerte",
                    idx > 0 ? "border-t border-t-agon-brd" : "border-t-0",
                  )}>
                    SUPERSET ×{chainLen} · ENCHAÎNÉS SANS REPOS
                  </div>
                )}
                <div
                  className={cn(
                    "flex items-center gap-2.5 border-l-[3px] px-3.5 py-2.5",
                    inSuperset ? "border-l-agon-alerte" : "border-l-transparent",
                    idx > 0 && !prevLinked && chainLen <= 1 ? "border-t border-t-agon-brd" : "border-t-0",
                  )}
                >
                  <div
                    className="agon-mono flex size-[22px] shrink-0 items-center justify-center rounded-[6px] text-[11px] font-medium text-agon-ink"
                    style={{ background: blocColor(bloc.color, blocIdx) }}
                  >
                    {String.fromCharCode(65 + blocIdx)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-agon-tx">
                      {ex.exercise_name}
                    </span>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      <span className="agon-mono text-[11.5px] text-agon-tx2">{nb} séries × {ex.params ? formatReps(ex.params) : reps}{ex.params?.cluster || isAllIso(ex.params) ? "" : " reps"}{hasIso(ex.params) ? " · Iso" : ""}</span>
                      {rir != null && (
                        <span className="agon-mono text-[11.5px] text-agon-tx2">· RIR {rir}</span>
                      )}
                      {tempo && (
                        <span className="agon-mono text-[11.5px] text-agon-tx2">· T {tempo}</span>
                      )}
                    </div>
                  </div>
                  {ex.superset_with_next && bloc.exercices[idx + 1] && (
                    <span title="Lié à l'exercice suivant" className="shrink-0 text-[12px] text-agon-alerte">↓</span>
                  )}
                </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

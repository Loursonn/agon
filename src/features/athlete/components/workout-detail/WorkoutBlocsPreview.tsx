import { useMemo, useState } from "react";
import { Play } from "lucide-react";
import type { WorkoutBlocData } from "@/features/shared/hooks/useWorkoutSession";
import { useExerciseVideos } from "@/features/shared/hooks/useExerciseVideos";
import { BlocInstructions } from "@/features/athlete/components/workout-detail/BlocInstructions";
import { ExercisePreviewModal } from "@/features/athlete/components/workout-detail/ExercisePreviewModal";
import { exerciseTitle, flattenExercises, setsRepsText } from "@/lib/exercisePreview";
import { resolveExerciseVideo } from "@shared/domain/youtube";
import { blocColor } from "@/lib/peps";
import { cn } from "@/lib/utils";

/**
 * Aperçu d'une séance muscu (lecture seule) : blocs, exercices, prescription.
 * Partagé par la feuille d'aperçu du Programme et l'écran séance avant
 * « Démarrer la séance ». Un appui sur un exercice ouvre sa fiche (vidéo,
 * prescription, commentaire) sans démarrer la séance.
 */
export function WorkoutBlocsPreview({ blocs }: { blocs: WorkoutBlocData[] }) {
  const items = useMemo(() => flattenExercises(blocs), [blocs]);
  const bankIds = useMemo(
    () => [...new Set(items.map((i) => i.exercise.exercise_id).filter((x): x is string => !!x))],
    [items],
  );
  const { data: videos = {} } = useExerciseVideos(bankIds);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <>
      {blocs.map((bloc, blocIdx) => (
        <div key={bloc.id} className="mb-3.5">
          {/* Bloc header */}
          <div className="agon-mono mb-1.5 text-[11px] uppercase tracking-[0.12em] text-agon-tx3">
            <span style={{ color: blocColor(bloc.color, blocIdx) }}>Bloc {String.fromCharCode(65 + blocIdx)}</span>{bloc.name && bloc.name.trim().toUpperCase() !== String.fromCharCode(65 + blocIdx) ? " — " + bloc.name : ""}
          </div>
          {bloc.instructions?.trim() && <BlocInstructions text={bloc.instructions.trim()} />}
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
              const isLibre = ex.mode === "libre";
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
                <button
                  type="button"
                  onClick={() => setOpenIndex(items.findIndex((i) => i.exercise === ex))}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center gap-2.5 border-0 border-l-[3px] bg-transparent px-3.5 py-2.5 text-left font-[inherit] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-agon-accent",
                    inSuperset ? "border-l-agon-alerte" : "border-l-transparent",
                    idx > 0 && !prevLinked && chainLen <= 1 ? "border-t border-t-agon-brd" : "border-t-0",
                  )}
                >
                  <span
                    className="agon-mono flex size-[22px] shrink-0 items-center justify-center rounded-[6px] text-[11px] font-medium text-agon-ink"
                    style={{ background: blocColor(bloc.color, blocIdx) }}
                  >
                    {String.fromCharCode(65 + blocIdx)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-medium text-agon-tx">
                      {exerciseTitle(ex)}
                    </span>
                    {isLibre ? (
                      ex.libre_text && (
                        <span className="mt-0.5 line-clamp-2 whitespace-pre-wrap text-[12px] text-agon-tx2">{ex.libre_text}</span>
                      )
                    ) : (
                    <span className="mt-0.5 flex flex-wrap gap-1.5">
                      <span className="agon-mono text-[11.5px] text-agon-tx2">{ex.params ? setsRepsText(ex.params) : "—"}</span>
                      {rir != null && (
                        <span className="agon-mono text-[11.5px] text-agon-tx2">· RIR {rir}</span>
                      )}
                      {tempo && (
                        <span className="agon-mono text-[11.5px] text-agon-tx2">· T {tempo}</span>
                      )}
                    </span>
                    )}
                  </span>
                  {resolveExerciseVideo(ex, videos) && (
                    <span className="shrink-0 text-agon-accent">
                      <Play size={13} fill="currentColor" strokeWidth={0} aria-hidden />
                      <span className="sr-only">Vidéo disponible</span>
                    </span>
                  )}
                  {ex.superset_with_next && bloc.exercices[idx + 1] && (
                    <span title="Lié à l'exercice suivant" className="shrink-0 text-[12px] text-agon-alerte">↓</span>
                  )}
                </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {openIndex !== null && items[openIndex] && (
        <ExercisePreviewModal
          items={items}
          index={openIndex}
          videos={videos}
          onIndexChange={setOpenIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}

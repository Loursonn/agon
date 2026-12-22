import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ExerciseVideoModal } from "@/features/athlete/components/workout-detail/ExerciseVideoModal";
import { LinkifiedText } from "@/features/shared/components/LinkifiedText";
import { useBackToClose } from "@/features/shared/hooks/useBackToClose";
import { useIsOnline } from "@/features/shared/hooks/useIsOnline";
import { type PreviewExercise, exerciseTitle, prescriptionRows } from "@/lib/exercisePreview";
import { resolveExerciseVideo } from "@shared/domain/youtube";

const NAV = "flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-agon-brd-l bg-transparent px-3 font-[inherit] text-[13px] font-medium text-agon-tx disabled:cursor-default disabled:opacity-35";

/**
 * Fiche d'un exercice avant de démarrer la séance : vidéo, prescription,
 * commentaire du coach, et parcours de toute la séance. Lecture seule : rien
 * n'est démarré ni enregistré.
 */
export function ExercisePreviewModal({ items, index, videos, onIndexChange, onClose }: {
  items: PreviewExercise[];
  index: number;
  /** exercise_id → youtube_id (banque). */
  videos: Readonly<Record<string, string>>;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}) {
  useBackToClose(onClose);
  const online = useIsOnline();
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) body.current.scrollTop = 0; }, [index]);

  const { exercise: ex, blocLabel } = items[index];
  const video = resolveExerciseVideo(ex, videos);

  return (
    <ExerciseVideoModal
      name={exerciseTitle(ex)}
      youtubeId={online ? video?.youtubeId : null}
      playerKey={String(index)}
      onClose={onClose}
      footer={
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-agon-brd px-3 py-2">
          <button type="button" className={NAV} disabled={index === 0} onClick={() => onIndexChange(index - 1)}>
            <ChevronLeft size={16} aria-hidden /> Précédent
          </button>
          <span className="agon-mono text-[12px] text-agon-tx2" aria-live="polite">
            <span className="sr-only">{exerciseTitle(ex)}, exercice </span>{index + 1}/{items.length}
          </span>
          <button type="button" className={NAV} disabled={index === items.length - 1} onClick={() => onIndexChange(index + 1)}>
            Suivant <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      }
    >
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4 pt-3">
        {video && !online && (
          <p className="mb-3 rounded-lg bg-agon-s2 px-3 py-2.5 text-[12.5px] text-agon-tx2">
            Vidéo indisponible hors ligne.
          </p>
        )}
        <div className="agon-mono mb-2 text-[11px] uppercase tracking-[0.12em] text-agon-tx3">{blocLabel}</div>
        {ex.mode === "libre" ? (
          ex.libre_text && (
            <p className="whitespace-pre-wrap break-words text-[14px] leading-normal text-agon-tx">
              <LinkifiedText text={ex.libre_text} />
            </p>
          )
        ) : (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            {prescriptionRows(ex.params).map((r) => (
              <div key={r.label} className="contents">
                <dt className="text-[13px] text-agon-tx3">{r.label}</dt>
                <dd className="agon-mono m-0 text-[13px] text-agon-tx">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {ex.comment && (
          <div className="mt-4">
            <div className="mb-1 text-[12px] font-semibold text-agon-tx3">Commentaire du coach</div>
            <p className="whitespace-pre-wrap break-words text-[14px] leading-normal text-agon-tx">
              <LinkifiedText text={ex.comment} />
            </p>
          </div>
        )}
      </div>
    </ExerciseVideoModal>
  );
}

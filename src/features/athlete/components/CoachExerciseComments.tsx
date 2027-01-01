import { useCoachExerciseComments } from "@/features/athlete/hooks/useCoachExerciseComments";

/**
 * Mots du coach sur les exercices de la séance, en tête de la séance : c'est
 * ce qu'ouvre la notification « Nouveau retour ». Rien à montrer : rien d'affiché.
 */
export function CoachExerciseComments({ athleteId, workoutLogId }: { athleteId: string | null | undefined; workoutLogId: string | null | undefined }) {
  const { data = [] } = useCoachExerciseComments(athleteId, workoutLogId);
  const comments = data.filter((c) => c.comment?.trim());
  if (comments.length === 0) return null;
  return (
    <section aria-label="Retour du coach" className="relative flex flex-col gap-2.5 overflow-hidden rounded-[14px] border border-agon-brd-l bg-agon-s1 py-3 pl-[17px] pr-3.5">
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-agon-accent" />
      <span className="text-[13px] font-medium text-agon-tx">Retour de ton coach</span>
      {comments.map((c) => (
        <div key={c.id}>
          <div className="text-[12px] text-agon-tx3">{c.exercise_name}</div>
          <p className="m-0 whitespace-pre-wrap break-words text-[13.5px] leading-normal text-agon-tx">{c.comment}</p>
        </div>
      ))}
    </section>
  );
}

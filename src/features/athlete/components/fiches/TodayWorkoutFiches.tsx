/**
 * TodayWorkoutFiches — chips compactes des fiches de la séance du jour
 * (séance + blocs, variante de la semaine) et pastille si une fiche n'a
 * jamais été ouverte. La pastille est sur la ligne des fiches : posée dans le coin
 * de la carte, elle cachait « 5 exercices ».
 */
import { C } from "@/lib/theme";
import { useWorkoutSession } from "@/features/shared/hooks/useWorkoutSession";
import { FicheLinks } from "@/features/shared/components/fiches/FicheLinks";
import { useHasUnseenFiche } from "@/features/shared/hooks/fiches/useHasUnseenFiche";

export function TodayWorkoutFiches({ workoutLogId, athleteId }: { workoutLogId: string; athleteId: string | null | undefined }) {
  const workout = useWorkoutSession(workoutLogId);
  const all = [...workout.sessionFiches, ...workout.blocs.flatMap(b => b.fiches ?? [])];
  const unseen = useHasUnseenFiche(all, workout.weekNumber, athleteId);
  if (all.length === 0) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <FicheLinks compact attachments={all} week={workout.weekNumber} athleteId={athleteId} />
      </div>
      {unseen && (
        <span
          title="Nouvelle fiche"
          aria-label="Nouvelle fiche"
          style={{ flex: "none", width: 10, height: 10, borderRadius: "50%", background: C.ac }}
        />
      )}
    </div>
  );
}

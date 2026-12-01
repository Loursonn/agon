import { useState } from "react";
import { CoachRetourCard } from "@/features/athlete/components/CoachRetourCard";
import { useAthleteRetours } from "@/features/shared/hooks/useWeeklyCoachRetour";

/** Retours de semaine déjà lus (avec une réaction) : les nouveaux sont sur l'accueil. */
export function SeenRetours({ athleteId }: { athleteId: string }) {
  const { data = [] } = useAthleteRetours(athleteId);
  const [all, setAll] = useState(false);
  const seen = data.filter((r) => r.athlete_reaction);
  if (seen.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="mt-1 text-[13px] text-agon-tx2">Ses derniers retours</div>
      {(all ? seen : seen.slice(0, 1)).map((r) => <CoachRetourCard key={r.id} retour={r} />)}
      {seen.length > 1 && (
        <button type="button" onClick={() => setAll((v) => !v)} className="min-h-11 cursor-pointer border-none bg-transparent p-0 text-left font-[inherit] text-[13px] text-agon-tx2 underline">
          {all ? "Masquer les anciens retours" : `Voir les ${seen.length - 1} retours précédents`}
        </button>
      )}
    </div>
  );
}

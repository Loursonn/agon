import { useCoachingStart } from "@/features/shared/hooks/useCoachingStart";

/**
 * « Début du coaching » : rien n'est compté dans l'assiduité avant cette date.
 * Par défaut, la 1re séance prévue après l'activation du compte.
 */
export function CoachingStartField({ athleteId }: { athleteId: string }) {
  const { date, loading, save } = useCoachingStart(athleteId);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-agon-brd pt-3">
      <label htmlFor="coaching-start" className="text-[13px] font-bold text-agon-tx">Début du coaching</label>
      <input
        id="coaching-start"
        type="date"
        // La date saisie n'est envoyée qu'une fois complète (au sortir du champ).
        key={date ?? "none"}
        defaultValue={date ?? ""}
        disabled={loading || save.isPending}
        onBlur={(e) => {
          const next = e.target.value;
          if (next && next !== date) save.mutate(next);
        }}
        className="rounded-[4px] border border-agon-brd-l bg-agon-s2 px-2 py-1.5 font-[inherit] text-[13px] text-agon-tx"
      />
      <button
        type="button"
        onClick={() => save.mutate(null)}
        disabled={save.isPending}
        className="cursor-pointer border-none bg-transparent p-0 font-[inherit] text-[12px] text-agon-coach"
      >
        Date par défaut
      </button>
      <div className="w-full text-[11px] text-agon-tx3">
        Rien n'est compté dans l'assiduité avant cette date. Par défaut : la 1re séance prévue après l'activation du compte.
      </div>
    </div>
  );
}

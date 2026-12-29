import { useCallback, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { clearWeekDay, invalidateWeekDays, listWeekDays, saveWeekDay, weekDayKeys } from "@/api/weekDays";
import { STALE_MS } from "@/lib/queryCache";
import { patchWeekDay, type WeekDayPatch, type WeekTemplateDay } from "@/lib/weekTemplate";

export function useWeekDays(athleteId: string) {
  return useQuery({
    queryKey: weekDayKeys.athlete(athleteId),
    queryFn: () => listWeekDays(athleteId),
    enabled: !!athleteId,
    staleTime: STALE_MS,
  });
}

/**
 * Modifie un jour (`patch`) ou l'efface (`null`). Affiché tout de suite ; les
 * écritures d'un même athlète partent l'une après l'autre (`scope`), et chaque
 * appui part du dernier choix fait (`latest`), même si l'écran n'est pas encore
 * redessiné : deux appuis rapides ne s'effacent pas l'un l'autre.
 */
export function useSaveWeekDay(athleteId: string) {
  const qc = useQueryClient();
  const key = weekDayKeys.athlete(athleteId);
  const latest = useRef(new Map<number, WeekTemplateDay | null>());
  const { mutate } = useMutation<void, Error, { dow: number; day: WeekTemplateDay | null }>({
    mutationKey: key,
    scope: { id: `weekDays:${athleteId}` },
    mutationFn: ({ dow, day }) => (day ? saveWeekDay(day) : clearWeekDay(athleteId, dow)),
    onMutate: async ({ dow, day }) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<WeekTemplateDay[]>(key, (rows = []) =>
        [...rows.filter((r) => r.dow !== dow), ...(day ? [day] : [])].sort((a, b) => a.dow - b.dow));
    },
    onError: (e) => { toast.error(e.message); },
    // Relecture après la dernière écriture seulement : pas de retour en arrière à l'écran.
    onSettled: () => {
      if (qc.isMutating({ mutationKey: key }) !== 1) return;
      latest.current.clear();
      void invalidateWeekDays(qc, athleteId);
    },
  });
  return useCallback((dow: number, patch: WeekDayPatch | null) => {
    const current = latest.current.has(dow)
      ? latest.current.get(dow) ?? undefined
      : qc.getQueryData<WeekTemplateDay[]>(weekDayKeys.athlete(athleteId))?.find((d) => d.dow === dow);
    const day = patch ? patchWeekDay(current, { athlete_id: athleteId, dow }, patch) : null;
    latest.current.set(dow, day);
    mutate({ dow, day });
  }, [qc, athleteId, mutate]);
}

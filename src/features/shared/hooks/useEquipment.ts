import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { clearEquipment, equipmentKeys, invalidateEquipment, listEquipment, saveEquipment } from "@/api/equipment";
import type { EquipmentRow } from "@/lib/equipment";
import { STALE_MS } from "@/lib/queryCache";

export function useEquipment(athleteId: string) {
  return useQuery({
    queryKey: equipmentKeys.athlete(athleteId),
    queryFn: () => listEquipment(athleteId),
    enabled: !!athleteId,
    staleTime: STALE_MS,
  });
}

/** Enregistre un équipement (`row`) ou l'efface (`null`) : même principe que `useSaveWeekDay`. */
export function useSaveEquipment(athleteId: string) {
  const qc = useQueryClient();
  const key = equipmentKeys.athlete(athleteId);
  return useMutation<void, Error, { item: string; row: Omit<EquipmentRow, "athlete_id" | "item"> | null }>({
    mutationKey: key,
    scope: { id: `equipment:${athleteId}` },
    mutationFn: ({ item, row }) => (row ? saveEquipment({ athlete_id: athleteId, item, ...row }) : clearEquipment(athleteId, item)),
    onMutate: async ({ item, row }) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<EquipmentRow[]>(key, (rows = []) =>
        [...rows.filter((r) => r.item !== item), ...(row ? [{ athlete_id: athleteId, item, ...row }] : [])]);
    },
    onError: (e) => { toast.error(e.message); },
    onSettled: () => { if (qc.isMutating({ mutationKey: key }) === 1) void invalidateEquipment(qc, athleteId); },
  });
}

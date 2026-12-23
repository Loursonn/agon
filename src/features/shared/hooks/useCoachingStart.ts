import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { assiduityKeys, getCoachingStart, invalidateAssiduity, setCoachingStart } from "@/api/assiduity";
import type { IsoDay } from "@shared/domain/dates";

/** « Début du coaching » d'un athlète : la date retenue, et son réglage par le coach. */
export function useCoachingStart(athleteId: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: assiduityKeys.coachingStart(athleteId ?? ""),
    enabled: !!athleteId,
    queryFn: () => getCoachingStart(athleteId as string),
  });
  const save = useMutation({
    mutationFn: (date: IsoDay | null) => setCoachingStart(athleteId as string, date),
    onSuccess: () => {
      void invalidateAssiduity(qc, athleteId as string);
      void qc.invalidateQueries({ queryKey: ["micro-stats", athleteId] });
      toast.success("Début du coaching enregistré");
    },
    onError: () => toast.error("Début du coaching non enregistré"),
  });
  return { date: query.data ?? null, loading: query.isLoading, save };
}

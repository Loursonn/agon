import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { localIsoDay, type IsoDay } from "@shared/domain/dates";
import { attendanceOf, type Attendance, type Judged } from "@shared/domain/sessionState";
import { assiduityKeys, getJudgedSessions } from "@/api/assiduity";

export interface AttendanceView {
  /** `null` tant que la lecture n'est pas finie (ou a échoué) : afficher « — ». */
  attendance: Attendance | null;
  judged: Judged[];
}

/** Assiduité d'un athlète sur une période : les mêmes nombres sur tous les écrans. */
export function useAttendance(athleteId: string | null | undefined, from: IsoDay, to: IsoDay): AttendanceView {
  const today = localIsoDay();
  const q = useQuery({
    queryKey: [...assiduityKeys.judged(athleteId ?? "", from, to), today],
    queryFn: () => getJudgedSessions(athleteId!, from, to, today),
    enabled: !!athleteId,
  });
  return useMemo(
    () => ({ attendance: q.data ? attendanceOf(q.data, from, to) : null, judged: q.data ?? [] }),
    [q.data, from, to],
  );
}

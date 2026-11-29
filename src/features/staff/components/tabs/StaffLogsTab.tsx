import { C } from "@/lib/theme";
import { sessionDisplayStatus } from "@/lib/sessionStatus";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { useMemo } from "react";
import { usePlannedVsDone } from "@/features/shared/hooks/usePlannedVsDone";
import { toIsoDay, type IsoDay } from "@shared/domain/dates";
import { useStaffWorkoutLogs } from "../../hooks/useStaffAthleteData";
import { empty, fmtDate, row, tabTitle } from "./staffTabStyles";


/**
 * Séances réalisées (domaine `logs`) — lecture seule.
 * `watchVisible` : le pro a le droit « séances », il voit les rattachements
 * montre (une séance rattachée est « Faite »). Sans ce droit, une séance passée
 * non validée reste neutre (« Passée »), jamais « Manquée ».
 */
export function StaffLogsTab({ athleteId, watchVisible }: { athleteId: string; watchVisible: boolean }) {
  const { data = [], isLoading } = useStaffWorkoutLogs(athleteId, true);
  const days = data.map((l) => toIsoDay(l.scheduled_date)).filter((d): d is IsoDay => !!d).sort();
  const { data: watchDays } = usePlannedVsDone(watchVisible ? athleteId : undefined, days[0], days[days.length - 1]);
  const watchLinked = useMemo(() => new Set((watchDays ?? []).flatMap((d) => d.planned.filter((p) => p.activity && p.kind === "workout").map((p) => p.id))), [watchDays]);
  return (
    <div>
      <h2 style={tabTitle}>60 dernières séances</h2>
      {isLoading ? <div style={empty}>Chargement…</div> : data.length === 0 ? <div style={empty}>Aucune séance enregistrée.</div> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {data.map((l) => {
            return (
              <div key={l.id} style={{ ...row, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ width: 92, fontSize: 11, color: C.tx3, flexShrink: 0 }}>{fmtDate(l.scheduled_date)}</div>
                <div style={{ flex: 1, minWidth: 140 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: C.tx }}>{l.session_name}</div>
                  {l.notes && <div style={{ fontSize: 11, color: C.tx2, marginTop: 2 }}>{l.notes}</div>}
                </div>
                <div style={{ display: "flex", gap: 10, fontSize: 11, color: C.tx2 }}>
                  {l.rpe_score != null && <span>RPE {l.rpe_score}</span>}
                  {l.duration_s != null && <span>{Math.round(l.duration_s / 60)} min</span>}
                  {l.run_distance_km != null && <span>{l.run_distance_km} km</span>}
                </div>
                <SessionStatusBadge status={sessionDisplayStatus({ status: l.status, date: l.scheduled_date, watch_run: watchLinked.has(l.id) ? true : null, watchHidden: !watchVisible })} size="sm" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

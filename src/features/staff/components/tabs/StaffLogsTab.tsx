import { C } from "@/lib/theme";
import { sessionDisplayStatus } from "@/lib/sessionStatus";
import { SessionStatusBadge } from "@/features/shared/components/SessionStatusBadge";
import { useStaffWorkoutLogs } from "../../hooks/useStaffAthleteData";
import { empty, fmtDate, row, tabTitle } from "./staffTabStyles";


/** Séances réalisées (domaine `logs`) — lecture seule. La montre ne change rien en musculation. */
export function StaffLogsTab({ athleteId }: { athleteId: string }) {
  const { data = [], isLoading } = useStaffWorkoutLogs(athleteId, true);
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
                <SessionStatusBadge status={sessionDisplayStatus({ ...l, kind: "workout", date: l.scheduled_date })} reason={l.cancel_reason} size="sm" />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

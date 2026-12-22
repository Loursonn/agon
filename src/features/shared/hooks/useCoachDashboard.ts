import { STALE_MS } from "@/lib/queryCache";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { C } from "@/lib/theme";
import { LIGHT_COLOR, LIGHT_LABEL } from "@/features/shared/components/WellnessLightBadge";
import type { IsoDay } from "@shared/domain/dates";
import { localISO } from "@/lib/date";
import { athleteIdsExceptSelf } from "@/lib/coachRoster";
import { wellnessScore, type WellnessEntry } from "@shared/domain/wellness";
import { listWorkoutLogs, type WorkoutLog } from "@/api/workouts";
import { isUnansweredStatus, sessionDisplayStatus, type SessionDisplayStatus } from "@/lib/sessionStatus";
import { coachKeys, listUpcomingTestSessions } from "@/api/coaches";
import { useWellnessHistories } from "./useWellness";
import { useSavedWellnessLights } from "./useWellnessLight";

export type SessionStatus = "planned" | "in_progress" | "completed" | "missed" | "skipped";

export interface TodaySession {
  id: string;
  sessionName: string | null;
  status: SessionStatus;
  /** État affiché (règle commune, src/lib/sessionStatus). */
  state: SessionDisplayStatus;
  rpeScore: number | null;
}

export interface TodayAthlete {
  athleteId: string;
  athleteName: string;
  sessions: TodaySession[];
  /** Wellness du jour rempli (note calculable) ; sinon, à relancer. */
  hasWellness: boolean;
  /** Score du wellness saisi aujourd'hui (domaine wellness) ; null = pas de saisie ou incomplète. */
  wellnessScore: number | null;
  wellnessColor: string;
  /** Palier (Optimal, Bon, Modéré, Fatigué, Surmenage) ; null sans score. */
  wellnessLabel: string | null;
  /** Réponse « blessé/malade » du wellness d'aujourd'hui ; null sinon. */
  injuryNote: string | null;
}

export interface MissedSession {
  athleteId: string;
  athleteName: string;
  sessionName: string | null;
  date: string;
  /** « missed », ou « to_confirm » : commencée et jamais validée. */
  state: SessionDisplayStatus;
}

const COMMON = { staleTime: STALE_MS } as const;

const stateOf = (l: WorkoutLog, today: string) =>
  sessionDisplayStatus({ ...l, kind: "workout", date: l.scheduled_date }, today);

export function useCoachDashboard() {
  const { athletes, user } = useAuth();
  const athleteIds = useMemo(() => athletes.map((a) => a.id), [athletes]);
  // Tests à venir : ceux des athlètes, pas ceux du coach qui se coache lui-même.
  const testAthleteIds = useMemo(() => athleteIdsExceptSelf(athletes, user?.id), [athletes, user?.id]);

  const today = useMemo(() => localISO(), []);
  const yesterday = useMemo(() => {
    const d = new Date(Date.now() - 86400000);
    return localISO(d);
  }, []);

  // ── 1. Today's workout_logs ─────────────────────────────────────────────────
  const logsQ = useQuery({
    queryKey: coachKeys.dashboardToday(user?.id ?? "", today),
    queryFn: () => listWorkoutLogs({ athleteIds, from: today, to: today, withMods: false, excludeStatuses: ["skipped"] }),
    enabled: !!user && athleteIds.length > 0,
    ...COMMON,
  });

  // ── 2. Wellness du jour (asp:wh + archive, lu par src/api/wellness) ────────
  // Avant : `asp:wellness.date` (compacte "20261107") comparée à "2026-11-07"
  // → le wellness du jour n'apparaissait jamais. Même requête que les alertes.
  const wellQ = useWellnessHistories(athleteIds, { enabled: !!user });
  // Feu du matin enregistré : seul verdict coloré (même requête que les alertes wellness).
  const lightsQ = useSavedWellnessLights(athleteIds, today as IsoDay);

  // ── 3. Yesterday's missed sessions ─────────────────────────────────────────
  const missedQ = useQuery({
    queryKey: coachKeys.dashboardMissed(user?.id ?? "", yesterday),
    queryFn: () => listWorkoutLogs({ athleteIds, from: yesterday, to: yesterday, excludeStatuses: ["skipped"], withMods: false }),
    enabled: !!user && athleteIds.length > 0,
    staleTime: STALE_MS,
  });

  // ── 4. Upcoming test sessions ──────────────────────────────────────────────
  const testsQ = useQuery({
    queryKey: coachKeys.dashboardUpcomingTests(user?.id ?? "", today),
    queryFn: () => listUpcomingTestSessions(testAthleteIds, today),
    enabled: !!user && testAthleteIds.length > 0,
    staleTime: STALE_MS,
  });

  // ── Merge: today's athletes ─────────────────────────────────────────────────
  const logs = logsQ.data;
  const todayAthletes = useMemo<TodayAthlete[]>(() => {
    // Seulement la saisie d'AUJOURD'HUI (jour ISO local) : sinon le score est périmé.
    const wellMap: Record<string, WellnessEntry> = {};
    for (const [aid, h] of Object.entries(wellQ.data ?? {})) {
      if (h[today]) wellMap[aid] = h[today];
    }

    const logsByAthlete: Record<string, NonNullable<typeof logs>[number][]> = {};
    (logs ?? []).forEach((r) => {
      logsByAthlete[r.athlete_id] ??= [];
      logsByAthlete[r.athlete_id].push(r);
    });

    // Tous les athlètes suivis, même sans séance ni wellness aujourd'hui.
    return athletes
      .map((a) => {
        const entry = wellMap[a.id];
        const score = wellnessScore(entry);
        const saved = lightsQ.data?.[a.id];
        return {
          athleteId:     a.id,
          athleteName:   a.full_name,
          sessions:      (logsByAthlete[a.id] ?? []).map((l) => ({
            id:          l.id,
            sessionName: l.session_name,
            status:      l.status,
            state:       stateOf(l, today),
            rpeScore:    l.rpe_score,
          })),
          hasWellness:   score != null,
          wellnessScore: score,
          // Couleur et mot : ceux du feu ; sans feu ce matin, note neutre et « — ».
          wellnessColor: saved ? LIGHT_COLOR[saved.light] : C.tx3,
          wellnessLabel: saved ? LIGHT_LABEL[saved.light] : null,
          injuryNote:    entry?.injuryNote ?? null,
        };
      });
  }, [logs, wellQ.data, lightsQ.data, athletes, today]);

  // ── Missed sessions ─────────────────────────────────────────────────────────
  const missedSessions = useMemo<MissedSession[]>(() => {
    return (missedQ.data ?? []).map((r) => ({ r, state: stateOf(r, today) })).filter((x) => isUnansweredStatus(x.state)).map(({ r, state }) => {
      const athlete = athletes.find((a) => a.id === r.athlete_id);
      return {
        state,
        athleteId:   r.athlete_id,
        athleteName: athlete?.full_name ?? "—",
        sessionName: r.session_name,
        date:        r.scheduled_date,
      };
    });
  }, [missedQ.data, athletes, today]);

  const upcomingTests = useMemo(() => {
    return (testsQ.data ?? []).map((t) => {
      const athlete = athletes.find((a) => a.id === t.athlete_id);
      return { ...t, athleteName: athlete?.full_name ?? "—" };
    });
  }, [testsQ.data, athletes]);

  return {
    todayAthletes,
    missedSessions,
    upcomingTests,
    isLoadingToday:  logsQ.isLoading || wellQ.isLoading,
    isErrorToday:    logsQ.isError || wellQ.isError,
    isLoadingMissed: missedQ.isLoading,
    isLoadingTests:  testsQ.isLoading,
  };
}

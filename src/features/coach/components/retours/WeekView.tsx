import { eachDayOfInterval, startOfWeek, endOfWeek, format } from "date-fns";
import { DayColumn, type DayColumnProps } from "./DayColumn";
import type { DayThemeLike } from "@/lib/dayTheme";
import type { WeeklyRetourData, WellnessDay } from "@/features/shared/types/retours.types";

interface WeekViewProps {
  weekData:     WeeklyRetourData;
  prevWeekData?: WeeklyRetourData | null;
  athleteId?:   string;
  /** Planning : habillage des séances (glisser) et du jour (déposer). */
  renderItem?:  DayColumnProps["renderItem"];
  arrangeItems?: DayColumnProps["arrangeItems"];
  wrapDay?:     (date: string, node: React.ReactElement) => React.ReactNode;
  onDayClick?:  (date: string) => void;
  /** Planning : « + » en bas de chaque jour. */
  onAddSession?: (date: string) => void;
  /** Planning : bandeaux en tête du jour (compétitions, événements de l'athlète). */
  renderDayTop?: (date: string) => React.ReactNode;
  /** Thèmes du jour indexés par date (`indexDayThemesByDate`). */
  dayThemesByDate?: Record<string, DayThemeLike>;
}

export function WeekView({ weekData, prevWeekData, athleteId, renderItem, arrangeItems, wrapDay = (_d, node) => node, onDayClick, onAddSession, renderDayTop, dayThemesByDate }: WeekViewProps) {
  const weekStart = startOfWeek(new Date(weekData.start_date + "T12:00:00"), { weekStartsOn: 1 });
  const weekEnd   = endOfWeek(weekStart, { weekStartsOn: 1 });
  const days      = eachDayOfInterval({ start: weekStart, end: weekEnd });

  // Index by date
  const workoutsByDate: Record<string, typeof weekData.workouts> = {};
  for (const w of weekData.workouts) {
    if (!workoutsByDate[w.scheduled_date]) workoutsByDate[w.scheduled_date] = [];
    workoutsByDate[w.scheduled_date].push(w);
  }

  const energyByDate: Record<string, typeof weekData.energy_sessions> = {};
  for (const e of weekData.energy_sessions) {
    if (!energyByDate[e.date]) energyByDate[e.date] = [];
    energyByDate[e.date].push(e);
  }

  const testsByDate: Record<string, typeof weekData.test_sessions> = {};
  for (const t of weekData.test_sessions) {
    if (!testsByDate[t.date]) testsByDate[t.date] = [];
    testsByDate[t.date].push(t);
  }

  const freeByDate: Record<string, typeof weekData.free_activities> = {};
  for (const f of (weekData.free_activities ?? [])) {
    if (!freeByDate[f.date]) freeByDate[f.date] = [];
    freeByDate[f.date].push(f);
  }

  // Detect rescheduled sessions: same session appears completed on another day
  const completedWorkoutSessionIds = new Set(
    weekData.workouts.filter(w => w.status === "completed").map(w => (w as { session_id?: string }).session_id ?? ""),
  );
  const rescheduledWorkoutIds = new Set(
    weekData.workouts
      .filter(w => w.status !== "completed" && completedWorkoutSessionIds.has((w as { session_id?: string }).session_id ?? ""))
      .map(w => w.id),
  );

  const completedEnergyLabels = new Set(
    weekData.energy_sessions.filter(e => e.status === "completed").map(e => e.session_label),
  );
  const rescheduledEnergyIds = new Set(
    weekData.energy_sessions
      .filter(e => e.status !== "completed" && completedEnergyLabels.has(e.session_label))
      .map(e => e.id),
  );

  const prevWorkouts = prevWeekData?.workouts ?? [];

  return (
    /* Horizontal scroll container */
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[910px] grid-cols-[repeat(7,minmax(130px,1fr))] gap-2">
        {days.map((day) => {
          const dateStr = format(day, "yyyy-MM-dd");
          return wrapDay(dateStr,
            <DayColumn
              key={dateStr}
              date={dateStr}
              workouts={workoutsByDate[dateStr] ?? []}
              energy={energyByDate[dateStr]     ?? []}
              tests={testsByDate[dateStr]        ?? []}
              wellness={(weekData.daily_wellness[dateStr] as WellnessDay | null) ?? null}
              previousWorkouts={prevWorkouts}
              rescheduledWorkoutIds={rescheduledWorkoutIds}
              rescheduledEnergyIds={rescheduledEnergyIds}
              freeActivities={freeByDate[dateStr] ?? []}
              athleteId={athleteId}
              renderItem={renderItem}
              arrangeItems={arrangeItems}
              topSlot={renderDayTop?.(dateStr)}
              onHeaderClick={onDayClick ? () => onDayClick(dateStr) : undefined}
              onAddSession={onAddSession ? () => onAddSession(dateStr) : undefined}
              dayTheme={dayThemesByDate?.[dateStr] ?? null}
            />,
          );
        })}
      </div>
    </div>
  );
}

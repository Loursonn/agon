import { ChevronRight } from "lucide-react";
import type { WeeklySeries } from "@/api/appointments";
import { useAuth } from "@/hooks/useAuth";
import { useWeeklySeries } from "@/features/shared/hooks/useAppointments";
import { openWeekly } from "@/lib/appointmentWindow";
import { dayText, pauseState, rhythmText } from "@/lib/weeklySeries";
import { localISO } from "@/lib/date";
import { firstName } from "./firstName";

/** Paramètres › Rendez-vous : le rythme de chaque athlète, un clic pour le régler. */
export function WeeklyListCard({ coachId }: { coachId: string }) {
  const { athletes, hiddenAthletes } = useAuth();
  const { data, isError } = useWeeklySeries(coachId);
  if (isError) return <p className="m-0 text-[13px] text-agon-alerte">Points hebdo non chargés : vérifie ta connexion.</p>;
  if (!data) return null;
  const all = [...athletes, ...hiddenAthletes];
  const set = new Set(data.map((s) => s.athlete_id));
  const rows: { key: string; athleteId: string; name: string; s: WeeklySeries | null }[] = [
    ...data.map((s) => ({ key: s.id, athleteId: s.athlete_id, name: firstName(all.find((p) => p.id === s.athlete_id)), s })),
    ...athletes.filter((p) => !set.has(p.id) && p.id !== coachId).map((p) => ({ key: p.id, athleteId: p.id, name: firstName(p), s: null })),
  ];
  // Les athlètes qui ont un point hebdo d'abord, puis par prénom.
  rows.sort((x, y) => Number(!x.s) - Number(!y.s) || x.name.localeCompare(y.name));
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[13px] leading-normal text-agon-tx2">Agon propose chaque date tout seul, au rythme de chaque athlète. Sans réponse, le rendez-vous reste en attente.</p>
      {rows.length === 0 ? <p className="m-0 text-[13px] text-agon-tx3">Aucun athlète pour l'instant.</p> : (
        <ul className="m-0 flex list-none flex-col divide-y divide-agon-brd rounded-[12px] border border-agon-brd p-0">
          {rows.map(({ key, athleteId, name, s }) => {
            const paused = s ? pauseState(s, localISO()) : null;
            return (
              <li key={key}>
                <button type="button" onClick={() => openWeekly(athleteId, name)} className="flex min-h-12 w-full cursor-pointer items-center gap-3 border-0 bg-transparent px-3 py-2 text-left font-[inherit]">
                  <span className="min-w-0 flex-1 truncate text-[14px] text-agon-tx">{name}</span>
                  <span className="flex flex-col items-end text-[13px] text-agon-tx2">
                    {s ? rhythmText(s) : <span className="text-agon-accent">Programmer</span>}
                    {paused && <span className="text-[12px] text-agon-alerte">{paused.until ? `En pause, reprise le ${dayText(paused.until)}` : "En pause"}</span>}
                  </span>
                  <ChevronRight size={16} aria-hidden className="flex-none text-agon-tx3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

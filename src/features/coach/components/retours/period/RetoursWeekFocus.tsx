/**
 * Suivi › Performance, vue Semaine : séries par groupe musculaire de LA semaine
 * consultée (fait / prévu, écart vs semaine d'avant). La course a sa propre carte.
 */
import { C, alpha } from "@/lib/theme";
import { useMuscleVolume } from "@/features/coach/components/programmation/hooks/useMuscleVolume";
import { formatSets, rollUpToGroups } from "@/lib/muscleVolume";
import { getMC, mL, MTREE } from "@/lib/muscles";
import { addDaysIso } from "@/lib/retoursPeriod";

const CARD = "rounded-[14px] border border-agon-brd bg-agon-s1 p-4";
const KICK = "agon-mono text-[10.5px] uppercase tracking-[0.14em] text-agon-tx3";

export function RetoursWeekFocus({ athleteId, monday }: {
  athleteId: string | undefined;
  monday: string;
}) {
  const prev = addDaysIso(monday, -7);
  const sunday = addDaysIso(monday, 6);
  const { byWeek, isLoading, isError } = useMuscleVolume(athleteId, prev, sunday);
  const cur = rollUpToGroups(byWeek[monday] ?? {});
  const before = rollUpToGroups(byWeek[prev] ?? {});
  const rows = MTREE.map((g) => g.id).filter((id) => (cur[id]?.planned ?? 0) > 0 || (cur[id]?.done ?? 0) > 0);
  const max = Math.max(1, ...rows.map((id) => Math.max(cur[id]?.planned ?? 0, cur[id]?.done ?? 0)));

  return (
    <div className={CARD} data-testid="retours-week-focus">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className={KICK}>Séries par muscle</span>
          <span className="text-[11.5px] text-agon-tx3">fait / prévu · écart vs semaine d'avant</span>
        </div>
        {isLoading ? (
          <div className="py-4 text-center text-[12px] text-agon-tx3">Calcul du volume…</div>
        ) : isError ? (
          <div className="py-4 text-center text-[12px] text-agon-tx3">Séries faites indisponibles pour le moment.</div>
        ) : rows.length === 0 ? (
          <div className="py-4 text-center text-[12px] text-agon-tx3">Aucune série prévue cette semaine.</div>
        ) : (
          <div className="grid grid-cols-[110px_minmax(0,1fr)_88px_48px] items-center gap-x-3 gap-y-2 text-[13px]">
            {rows.map((id) => {
              const c = cur[id] ?? { planned: 0, done: 0 };
              const d = c.done - (before[id]?.done ?? 0);
              const color = getMC(id);
              return [
                <span key={`${id}-l`} className="truncate" style={{ color }}>{mL(id)}</span>,
                <div key={`${id}-b`} className="relative h-2.5 rounded-full bg-agon-s2" title={`${formatSets(c.done)} faites sur ${formatSets(c.planned)} prévues`}>
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(c.planned / max) * 100}%`, background: alpha(color, 0.25) }} />
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(c.done / max) * 100}%`, background: color }} />
                </div>,
                <span key={`${id}-v`} className="agon-mono whitespace-nowrap text-right tabular-nums">{formatSets(c.done)} / {formatSets(c.planned)}</span>,
                <span key={`${id}-d`} className="text-right text-[12px] tabular-nums" style={{ color: d > 0 ? C.g : d < 0 ? C.o : C.tx3 }}>
                  {d === 0 ? "=" : `${d > 0 ? "+" : "−"}${formatSets(Math.abs(d))}`}
                </span>,
              ];
            })}
          </div>
        )}
    </div>
  );
}

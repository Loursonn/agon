import { zoneColor } from "@/lib/seance";
import { zoneNames } from "@shared/domain/hrZones";
import { fmtZonePace, paceIsEstimated, zonePaces, zoneTag, SIX_MODEL_HR_ZONES } from "@shared/domain/zonePaces";

/**
 * Aperçu des zones : une ligne par zone, pastille de couleur, nom, FC et
 * allure. `bounds` = bornes basses des zones 2..N ; `refs` (VC, VMA) ajoute les
 * allures en 5 et 6 zones, « — » sans VC. Le sprint (Z6) n'a pas de FC.
 */
export function ZoneBoundsBar({ bounds, refs }: { bounds: readonly number[]; refs?: Readonly<Record<string, number>> }) {
  const n = bounds.length + 1;
  const names = zoneNames(n);
  const withPace = !!refs && (n === 5 || n === SIX_MODEL_HR_ZONES);
  const paces = withPace ? zonePaces(n, refs) : null;
  const sprint = paces?.find((p) => p.hrZone === null);
  const pill = "agon-mono rounded-full px-[7px] py-px text-center text-[11px]";
  const paceOf = (zone: number) => {
    const rows = (paces ?? []).filter((p) => p.hrZone === zone);
    if (!rows.length) return "—";
    return rows.map((p) => (rows.length > 1 ? `${p.label} ` : "") + fmtZonePace(p, paceIsEstimated(p, refs))).join(" · ");
  };
  return (
    <div className="flex flex-col gap-1.5">
      <div aria-hidden className="flex h-2 overflow-hidden rounded-[4px]">
        {names.map((_, i) => <span key={i} className="flex-1" style={{ background: zoneColor(i + 1, n) }} />)}
      </div>
      <div className={withPace ? "grid grid-cols-[auto_1fr_auto_auto] items-center gap-x-3 gap-y-1" : "grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1"}>
        {names.map((name, i) => {
          const lo = i === 0 ? null : bounds[i - 1];
          const hi = i === n - 1 ? null : bounds[i] - 1;
          return (
            <div key={i} className="contents">
              <span className={`${pill} text-agon-bg`} style={{ background: zoneColor(i + 1, n) }}>{zoneTag(i + 1, n)}</span>
              <span className="text-[12px] text-agon-tx2">{name}</span>
              <span className="agon-mono text-right text-[12px] text-agon-tx">
                {lo == null ? `< ${bounds[0]}` : hi == null ? `≥ ${lo}` : `${lo}–${hi}`} bpm
              </span>
              {withPace && <span className="agon-mono text-right text-[12px] text-agon-tx">{paceOf(i + 1)}</span>}
            </div>
          );
        })}
        {withPace && n === SIX_MODEL_HR_ZONES && (
          <div className="contents">
            <span className={`${pill} border border-agon-brd-l text-agon-tx2`}>Z6</span>
            <span className="text-[12px] text-agon-tx2">Sprint</span>
            <span className="agon-mono text-right text-[12px] text-agon-tx3">pas de bpm</span>
            <span className="agon-mono text-right text-[12px] text-agon-tx">{sprint ? fmtZonePace(sprint, paceIsEstimated(sprint, refs)) : "—"}</span>
          </div>
        )}
      </div>
      {withPace && (
        <span className="text-[11px] text-agon-tx3">
          {paces ? "Allures en min/km, calculées depuis la vitesse critique (« ≈ » : estimée)." : "Allures : elles s'affichent dès qu'une vitesse critique ou une VMA est connue."}
        </span>
      )}
    </div>
  );
}

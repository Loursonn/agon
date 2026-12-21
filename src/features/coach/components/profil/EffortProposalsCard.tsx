/**
 * Profil sportif : efforts de 3, 6 et 12 min détectés dans les séances de
 * course des 60 derniers jours (montre ou fichier importé). Agon propose,
 * le coach décide : « Compter comme test » crée le résultat « Course N min »
 * (le profil VC se recalcule), « Ignorer » ne le reproposera plus. Rien ne
 * se crée sans clic.
 */
import { C } from "@/lib/theme";
import { formatPace } from "@/lib/activityDisplay";
import { useEffortDecision, useEffortProposals } from "@/features/shared/hooks/useEffortDetection";
import { MONO, ORDI_CARD } from "@/features/shared/components/ordi/OrdiUi";
import type { EffortProposal, MaximalReason } from "@shared/domain/bestEfforts";

const frDay = (d: string) => d.split("-").reverse().join("/");
const fr = (v: number, d: number) => v.toFixed(d).replace(".", ",");

const WHY: Record<MaximalReason, string> = {
  vc: "au niveau de sa VC",
  vma: "proche de sa VMA",
  seance_test: "séance de test",
};

/** Au plus ce nombre de propositions affichées (les plus récentes). */
const MAX_SHOWN = 8;

export function EffortProposalsCard({ athleteId }: { athleteId: string }) {
  const { proposals, isLoading, isError } = useEffortProposals(athleteId);
  const { count, ignore } = useEffortDecision(athleteId);
  if (isLoading || isError || proposals.length === 0) return null;
  const busy = count.isPending || ignore.isPending;
  const shown = proposals.slice(0, MAX_SHOWN);

  return (
    <div style={{ ...ORDI_CARD, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.tx3 }}>Efforts détectés</span>
        <span style={{ fontSize: 11.5, color: C.tx3 }}>60 derniers jours · {proposals.length} à valider</span>
      </div>
      <div style={{ fontSize: 12, color: C.tx2, lineHeight: 1.5 }}>
        Agon a repéré dans ses séances de course des efforts qui ressemblent à un 3, 6 ou 12 min à fond. Compte-les comme test pour
        affiner la VC, ou ignore-les.
      </div>
      <div role="list" aria-label="Efforts détectés" style={{ display: "flex", flexDirection: "column" }}>
        {shown.map((p) => (
          <Row
            key={`${p.activityId}:${p.durationS}`}
            p={p}
            busy={busy}
            onCount={() =>
              count.mutate({ activityId: p.activityId, durationS: p.durationS, day: p.day, distanceM: p.distanceM, title: p.title })
            }
            onIgnore={() => ignore.mutate({ activityId: p.activityId, durationS: p.durationS })}
          />
        ))}
      </div>
      {proposals.length > shown.length && (
        <div style={{ fontSize: 11.5, color: C.tx3 }}>+ {proposals.length - shown.length} plus anciens</div>
      )}
    </div>
  );
}

function Row({ p, busy, onCount, onIgnore }: { p: EffortProposal; busy: boolean; onCount: () => void; onIgnore: () => void }) {
  const kmh = p.speedMs * 3.6;
  const btn = { fontSize: 12, padding: "5px 10px", borderRadius: 6, border: `1px solid ${C.brd}`, cursor: busy ? "default" : "pointer", background: "transparent" } as const;
  return (
    <div
      role="listitem"
      style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", minHeight: 40, borderTop: `1px solid ${C.brd}`, padding: "6px 0", fontSize: 13 }}
    >
      <span style={{ ...MONO, minWidth: 60 }}>{p.durationS / 60} min</span>
      <span style={{ color: C.tx2, minWidth: 74 }}>{frDay(p.day)}</span>
      <span style={{ flex: "1 1 160px", minWidth: 0, color: C.tx2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {p.title?.trim() || "Séance de course"} · <span style={{ color: C.tx3 }}>{WHY[p.reason]}{p.source === "laps" ? " · d'après les tours" : ""}</span>
      </span>
      <span style={MONO}>{Math.round(p.distanceM)} m</span>
      <span style={{ ...MONO, color: C.tx2, minWidth: 110, textAlign: "right" }}>
        {formatPace(3600 / kmh)} · {fr(kmh, 1)} km/h
      </span>
      <button type="button" disabled={busy} onClick={onCount} style={{ ...btn, color: C.tx, fontWeight: 600 }}>
        Compter comme test
      </button>
      <button type="button" disabled={busy} onClick={onIgnore} style={{ ...btn, color: C.tx3 }}>
        Ignorer
      </button>
    </div>
  );
}

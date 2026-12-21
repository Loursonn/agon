/**
 * « Source des valeurs » du panneau Zones FC : pour FC max, FC repos, SV1 et
 * SV2, la valeur utilisée, d'où elle vient (test VC, montre, saisie coach…) et
 * ce qu'elle a écarté. La règle de priorité est dans
 * `@shared/domain/hrSources` (identique à l'écran de l'athlète) ; elle est
 * redite ici en clair.
 */
import { C } from "@/lib/theme";
import { MONO, KICK } from "@/features/shared/components/ordi/OrdiUi";
import type { ActiveReferences } from "@/api/references";
import type { ZoneModelRow } from "@/api/zoneModels";
import {
  HR_ORIGIN_LABEL, HR_RULE_TEXT, referenceOrigin, resolveHrValue, type HrCandidate, type HrMetric,
} from "@shared/domain/hrSources";

const METRICS: Array<{ key: HrMetric; label: string; ref: string }> = [
  { key: "fcmax", label: "FC max", ref: "FCmax" },
  { key: "fcrep", label: "FC repos", ref: "FCrepos" },
  { key: "sv1", label: "SV1", ref: "SV1" },
  { key: "sv2", label: "SV2", ref: "SV2" },
];

const STORE_NOTE = { overridden: "écartée", proposal: "proposée" } as const;

export function HrSourcesBlock({
  athleteId, refs, restingWatch, three, testHrMax,
}: {
  athleteId: string;
  refs: ActiveReferences;
  /** Moyenne des 7 dernières nuits de la montre. */
  restingWatch: number | null;
  /** Modèle « 3 zones » actif (SV1/SV2), s'il y en a un. */
  three: ZoneModelRow | null;
  /** FC max atteinte aux efforts de test VC retenus. */
  testHrMax: number | null;
}) {
  const fromRef = (k: string): HrCandidate | null => {
    const r = refs[k];
    return r ? { store: "reference", origin: referenceOrigin(r, athleteId), value: r.value, day: r.date } : null;
  };
  const fromModel = (i: 0 | 1): HrCandidate | null =>
    three && three.bounds[i] != null
      ? { store: "zone_model", origin: three.origin === "test" ? "test" : "coach", value: three.bounds[i], day: three.validFrom }
      : null;

  const candidates: Record<HrMetric, Array<HrCandidate | null>> = {
    fcmax: [fromRef("FCmax"), testHrMax != null ? { store: "test_vc_proposal", origin: "test_vc", value: testHrMax } : null],
    fcrep: [fromRef("FCrepos"), restingWatch != null ? { store: "watch", origin: "watch", value: restingWatch } : null],
    sv1: [fromModel(0), fromRef("SV1")],
    sv2: [fromModel(1), fromRef("SV2")],
  };

  return (
    <section aria-label="Source des valeurs" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <span style={KICK}>Source des valeurs</span>
      <div role="table" style={{ display: "flex", flexDirection: "column" }}>
        {METRICS.map((m, i) => {
          const r = resolveHrValue(m.key, candidates[m.key]);
          return (
            <div key={m.key} role="row" style={{ padding: "8px 0", borderTop: i ? `1px solid ${C.brd}` : "none", display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ display: "grid", gridTemplateColumns: "70px 90px 1fr", gap: 10, alignItems: "baseline", fontSize: 13 }}>
                <span style={{ color: C.tx2 }}>{m.label}</span>
                <span style={{ ...MONO, color: r.used ? C.tx : C.tx3 }}>{r.used ? `${r.used.value} bpm` : "—"}</span>
                <span style={{ color: C.tx2 }}>
                  {r.used ? HR_ORIGIN_LABEL[r.used.origin] : "Aucune valeur"}
                  {r.used?.day ? <span style={{ color: C.tx3 }}> · {r.used.day.split("-").reverse().join("/")}</span> : null}
                </span>
              </div>
              {r.others.map((o) => (
                <div key={`${o.store}-${o.origin}`} style={{ marginLeft: 80, fontSize: 11.5, color: C.tx3 }}>
                  <span style={MONO}>{o.value} bpm</span> · {HR_ORIGIN_LABEL[o.origin]} ({STORE_NOTE[o.status]})
                </div>
              ))}
              <div style={{ marginLeft: 80, fontSize: 11.5, color: C.tx3, lineHeight: 1.4 }}>{HR_RULE_TEXT[m.key]}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

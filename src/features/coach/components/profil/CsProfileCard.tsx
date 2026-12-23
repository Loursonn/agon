/**
 * Profil sportif : profil de vitesse critique rempli par les tests de course
 * (« Course 3 min », 6, 12 min ou toute durée cochée « effort de vitesse
 * critique » dans la banque). Le coach coche les efforts retenus ; par
 * défaut, le plus récent de chaque test. Dès deux durées, le serveur écrit
 * VC, facteur d'endurance et vitesse au seuil 1 dans les références.
 * C'est aussi d'ici que le coach programme les tests.
 */
import { useState } from "react";
import { C } from "@/lib/theme";
import { csProfile, durationsSpreadEnough } from "@shared/domain/csProfile";
import { formatPace } from "@/lib/activityDisplay";
import { useCsEfforts, useCsEffortsHr, useCsEffortsHrAvg, useSetCsEffortIncluded } from "@/features/shared/hooks/useCsProfile";
import { MONO, ORDI_CARD } from "@/features/shared/components/ordi/OrdiUi";
import { useAuth } from "@/hooks/useAuth";
import { fmtTime } from "@/lib/hyrox/tests/util";
import type { VcPlanMode } from "@/lib/vcTestPlan";
import { Btn } from "@/features/coach/components/hyrox/tests/ui";
import { VcTestDrawer } from "@/features/coach/components/tests/VcTestDrawer";

const fr = (v: number, d: number) => v.toFixed(d).replace(".", ",");
const frDay = (d: string) => d.split("-").reverse().join("/");
const minutes = (s: number) => (s % 60 === 0 ? `${s / 60} min` : fmtTime(s));

export function CsProfileCard({ athleteId }: { athleteId: string }) {
  const { data: efforts = [], isLoading, isError } = useCsEfforts(athleteId);
  const { data: hrMax } = useCsEffortsHr(athleteId);
  const { data: hrAvg } = useCsEffortsHrAvg(athleteId);
  const setIncluded = useSetCsEffortIncluded(athleteId);
  const { profile: me } = useAuth();
  const [plan, setPlan] = useState<{ open: boolean; mode: VcPlanMode }>({ open: false, mode: "vc" });
  if (isLoading) return null;
  if (isError) return <div style={{ fontSize: 12, color: C.tx3 }}>Profil de vitesse critique : lecture impossible.</div>;

  const profile = csProfile(efforts.map((e) => ({ ...e, included: e.used })));
  const canCompute = durationsSpreadEnough(efforts.map((e) => e.durationS));

  return (
    <div style={{ ...ORDI_CARD, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.tx3 }}>Profil VC · tests de course</span>
        {profile && <span style={{ fontSize: 11.5, color: C.tx3 }}>{profile.n} efforts · au {frDay(profile.day)}</span>}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Btn small primary onClick={() => setPlan({ open: true, mode: "vc" })}>Programmer un test VC</Btn>
        <Btn small onClick={() => setPlan({ open: true, mode: "semaine" })}>Semaine de tests endurance</Btn>
      </div>
      <VcTestDrawer open={plan.open} mode={plan.mode} athleteId={athleteId} coachId={me?.id ?? ""} onClose={() => setPlan((p) => ({ ...p, open: false }))} />

      <details style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.55 }}>
        <summary style={{ cursor: "pointer", color: C.tx }}>Comment faire les tests</summary>
        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
          <li>3 à 6 efforts à fond, entre 3 et 12 min : par exemple 3, 6 et 12 min, ou 1 200 m, 6 min et 12 min.</li>
          <li>Un effort par jour, avec au moins un jour facile entre deux.</li>
          <li>20 min d'échauffement, parcours plat et mesuré, toujours le même, sans vent si possible.</li>
          <li>Allure la plus régulière possible, à fond jusqu'au bout.</li>
          <li>Noter la distance ou le temps, la FC moyenne et la FC max.</li>
        </ul>
      </details>

      {efforts.length === 0 ? (
        <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5 }}>
          Aucun effort pour l'instant. Dès deux résultats de durées différentes, la VC, le facteur d'endurance et les allures se calculent seuls.
        </div>
      ) : (
        <>
          {profile ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 10 }}>
              <Stat label="VC" value={`${fr(profile.csKmh, 2)} km/h`} sub={formatPace(3600 / profile.csKmh)} />
              <Stat label="D′" value={`${Math.round(profile.dprimeM)} m`} />
              <Stat label="Facteur d'endurance" value={fr(profile.e, 3)} />
              <Stat label="Seuil 1" value={`${fr(profile.s1Kmh, 2)} km/h`} sub={`VC × ${fr(profile.s1Factor, 2)}`} />
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: C.tx2 }}>
              {canCompute
                ? "Coche au moins deux efforts de durées bien différentes."
                : "Il faut au moins deux efforts de durées bien différentes (le plus long d'au moins 30 % de plus) pour calculer la VC."}
            </div>
          )}
          <div role="list" aria-label="Efforts de vitesse critique" style={{ display: "flex", flexDirection: "column" }}>
            {efforts.map((e) => (
              <label key={e.resultId} role="listitem"
                style={{ display: "grid", gridTemplateColumns: "20px 70px 1fr auto auto", alignItems: "center", gap: 10, minHeight: 34, borderTop: `1px solid ${C.brd}`, fontSize: 13, color: e.used ? C.tx : C.tx3, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={e.used}
                  disabled={setIncluded.isPending}
                  aria-label={`Utiliser l'effort de ${minutes(e.durationS)} du ${frDay(e.day)}`}
                  onChange={(ev) => setIncluded.mutate({ resultId: e.resultId, included: ev.target.checked })}
                />
                <span style={MONO}>{minutes(e.durationS)}</span>
                <span style={{ color: C.tx2 }}>{frDay(e.day)}{e.included == null && e.used ? " · plus récent" : ""}{hrText(hrAvg?.[e.resultId], hrMax?.[e.resultId])}</span>
                <span style={MONO}>{Math.round(e.distanceM)} m</span>
                <span style={{ ...MONO, color: C.tx2, minWidth: 70, textAlign: "right" }}>{formatPace(e.durationS / (e.distanceM / 1000))}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const hrText = (avg?: number, max?: number) =>
  avg && max ? ` · FC ${avg} moy. / ${max} max` : avg ? ` · FC ${avg} moy.` : max ? ` · FC ${max} max` : "";

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: C.tx3 }}>{label}</div>
      <div style={{ ...MONO, fontSize: 16, color: C.tx }}>{value}</div>
      {sub && <div style={{ ...MONO, fontSize: 11.5, color: C.tx2 }}>{sub}</div>}
    </div>
  );
}

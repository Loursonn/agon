/**
 * Profil sportif › « Résultats du test VC » : ce que le coach lit après les
 * efforts — lecture du facteur d'endurance et conseil d'entraînement, zones de
 * vitesse (% VC), zones de FC (% FC max), type de coureur et Vmax estimée.
 * Écran allégé à la demande d'Hugo (2026-12-22) : courbe vitesse / durée, table
 * « % de VC → allure » et domaines d'intensité ne s'affichent plus, leurs
 * calculs restent. Calculs : `@shared/domain/csZones` et `csLocomotor` (purs,
 * testés). Choix des efforts : carte « Profil VC » juste au-dessus.
 */
import type { ReactNode } from "react";
import { C } from "@/lib/theme";
import { formatPace } from "@/lib/activityDisplay";
import { zoneColor } from "@/lib/seance";
import { MONO, ORDI_CARD, KICK } from "@/features/shared/components/ordi/OrdiUi";
import type { ActiveReferences } from "@/api/references";
import { csProfile } from "@shared/domain/csProfile";
import {
  csHrContiguousBounds, csHrZones, csSpeedZones, enduranceAdvice,
  fcMaxForZones, testHrMax,
} from "@shared/domain/csZones";
import { hrThresholdFromAverages } from "@shared/domain/csLocomotor";
import { useCsEfforts, useCsEffortsHr, useCsEffortsHrAvg } from "@/features/shared/hooks/useCsProfile";
import { useAthleteTestResults } from "@/features/shared/hooks/tests/useAthleteTests";
import { SPRINT_100M_ID } from "@/lib/vcTestPlan";
import { LocomotorBlock } from "./LocomotorBlock";

const fr = (v: number, d: number) => v.toFixed(d).replace(".", ",");
const frDay = (d: string) => d.split("-").reverse().join("/");
const pct = (v: number) => `${Math.round(v * 1000) / 10}`.replace(".", ",");
const paceRange = (slowS: number, fastS: number | null) =>
  fastS == null ? `${formatPace(slowS).replace(" /km", "")} et plus vite` : `${formatPace(slowS).replace(" /km", "")} – ${formatPace(fastS).replace(" /km", "")}`;

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 14, borderTop: `1px solid ${C.brd}` }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={KICK}>{title}</span>
        {hint && <span style={{ fontSize: 11.5, color: C.tx3 }}>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

/** Ligne qui passe sur deux niveaux quand la place manque (téléphone). */
const WRAP_ROW: React.CSSProperties = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px 10px", minHeight: 32, padding: "4px 0", boxSizing: "border-box", fontSize: 13, color: C.tx };
const ROW: React.CSSProperties = { display: "grid", alignItems: "center", gap: 10, minHeight: 32, fontSize: 13, color: C.tx };

export function CsResultsCard({ athleteId, refs, saving, onSaveVmax }: {
  athleteId: string; refs: ActiveReferences; saving: boolean; onSaveVmax: (kmh: number) => void;
}) {
  const { data: efforts = [], isLoading } = useCsEfforts(athleteId);
  const { data: hrByResult } = useCsEffortsHr(athleteId);
  const { data: hrAvgByResult } = useCsEffortsHrAvg(athleteId);
  const { data: results = [] } = useAthleteTestResults(athleteId);
  if (isLoading) return null;
  const profile = csProfile(efforts.map((e) => ({ ...e, included: e.used })));
  if (!profile) return null;

  const cs = profile.csKmh;
  const speed = csSpeedZones(cs)!;
  const advice = enduranceAdvice(profile.e, cs);
  const testMax = testHrMax(efforts.map((e) => ({ used: e.used, hrMax: hrByResult?.[e.resultId] })));
  const fcSel = fcMaxForZones(testMax, refs.FCmax?.value);
  const hrZones = fcSel ? csHrZones(fcSel.value) : null;
  const hrBounds = fcSel ? csHrContiguousBounds(fcSel.value) : null;
  const hrThreshold = hrThresholdFromAverages(
    efforts.filter((e) => e.used).map((e) => ({ durationS: e.durationS, hrAvg: hrAvgByResult?.[e.resultId] })),
    fcSel?.value,
  );
  const lastSprint = results
    .filter((r) => r.test_definition_id === SPRINT_100M_ID && Number(r.athlete_test_values?.[0]?.value) > 0)
    .reduce<(typeof results)[number] | null>((best, r) => (!best || r.performed_at > best.performed_at ? r : best), null);
  const sprint = lastSprint ? { timeS: Number(lastSprint.athlete_test_values![0].value), day: lastSprint.performed_at } : null;

  return (
    <div style={{ ...ORDI_CARD, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <span style={KICK}>Résultats du test VC</span>
        <span style={{ fontSize: 11.5, color: C.tx3 }}>
          {profile.n} efforts · au {frDay(profile.day)} · ajustement R² {fr(profile.r2, 3)}
        </span>
      </div>

      {/* VC, D′, facteur d'endurance et seuil 1 sont déjà en tête du « Profil VC » juste au-dessus. */}

      {advice && (
        <Block title="Lecture et conseil">
          <div style={{ padding: "10px 12px", borderRadius: 10, background: C.s2, border: `1px solid ${C.brdL}` }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.tx }}>{advice.title}</div>
            <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5, marginTop: 4 }}>{advice.text}</div>
            <div role="list" aria-label="Séances types" style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {advice.sessions.map((s) => (
                <div key={s.label} role="listitem" style={{ ...WRAP_ROW, minHeight: 28 }}>
                  <span style={{ ...MONO, width: 95 }}>{s.label}</span>
                  <span style={{ color: C.tx2, flex: "1 1 150px" }}>à {pct(s.pctLo)}–{pct(s.pctHi)} % de la VC</span>
                  <span style={{ ...MONO, color: C.tx, marginLeft: "auto" }}>{paceRange(s.slowPaceS, s.fastPaceS)} /km</span>
                </div>
              ))}
            </div>
          </div>
        </Block>
      )}

      <Block title="Zones de vitesse" hint="en % de la VC">
        <div role="table" aria-label="Zones de vitesse">
          {speed.map((z, i) => (
            <div key={z.key} role="row" style={{ ...WRAP_ROW, borderTop: i ? `1px solid ${C.brd}` : "none" }}>
              <span aria-hidden style={{ width: 4, height: 18, borderRadius: 2, background: zoneColor(i + 1, 6) }} />
              <span style={{ width: 100, marginLeft: 6 }}>{z.label}</span>
              <span style={{ ...MONO, color: C.tx3, width: 90 }}>{z.hi == null ? `≥ ${pct(z.lo)} %` : `${pct(z.lo)}–${pct(z.hi)} %`}</span>
              <span style={{ ...MONO, color: C.tx2, flex: "1 1 120px" }}>
                {z.hiKmh == null ? `≥ ${fr(z.loKmh, 1)}` : `${fr(z.loKmh, 1)}–${fr(z.hiKmh, 1)}`} km/h
              </span>
              <span style={{ ...MONO, marginLeft: "auto" }}>{paceRange(z.slowPaceS, z.fastPaceS)} /km</span>
            </div>
          ))}
        </div>
      </Block>

      <Block title="Zones de fréquence cardiaque" hint="en % de la FC max">
        {hrThreshold != null && (
          <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5 }}>
            FC au seuil estimée : <span style={{ ...MONO, color: C.tx }}>≈ {hrThreshold} bpm</span>, d'après la FC moyenne des efforts.
            C'est un repère : les zones ci-dessous restent calculées sur la FC max.
          </div>
        )}
        {hrZones && fcSel ? (
          <>
            <div style={{ fontSize: 12.5, color: C.tx2 }}>
              FC max retenue : <span style={{ ...MONO, color: C.tx }}>{fcSel.value} bpm</span>
              {fcSel.from === "tests" && refs.FCmax ? ` — atteinte aux tests, plus haute que celle du profil (${refs.FCmax.value} bpm).` : null}
              {fcSel.from === "tests" && !refs.FCmax ? " — atteinte aux tests (le profil n'en a pas)." : null}
              {fcSel.from === "profil" && testMax != null ? ` — celle du profil, plus haute que celle des tests (${testMax} bpm).` : null}
              {fcSel.from === "profil" && testMax == null ? " — celle du profil (aucune FC saisie sur les efforts)." : null}
              {fcSel.from === "egal" ? " — identique aux tests et au profil." : null}
            </div>
            <div role="table" aria-label="Zones de fréquence cardiaque">
              {hrZones.map((z, i) => (
                <div key={z.key} role="row" style={{ ...ROW, gridTemplateColumns: "10px 80px 100px 1fr", borderTop: i ? `1px solid ${C.brd}` : "none" }}>
                  <span aria-hidden style={{ width: 4, height: 18, borderRadius: 2, background: zoneColor(i + 1, 5) }} />
                  <span>{z.label}</span>
                  <span style={{ ...MONO, color: C.tx3 }}>{pct(z.loPct)}–{pct(z.hiPct)} %</span>
                  <span style={{ ...MONO }}>{z.loBpm}–{z.hiBpm} bpm</span>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11.5, color: C.tx3, lineHeight: 1.5 }}>
              Dans cette méthode, les zones 2-3 et 3-4 se chevauchent (la limite n'est pas nette).
              {hrBounds ? ` Dans les zones de séance d'Agon, chaque battement n'entre que dans une zone : on coupe au milieu des recouvrements (zone 2 dès ${hrBounds[0]} bpm, zone 3 dès ${hrBounds[1]}, zone 4 dès ${hrBounds[2]}, zone 5 dès ${hrBounds[3]}).` : ""}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 12.5, color: C.tx3 }}>
            — Aucune FC max : renseigne la FC max atteinte à chaque effort de test, ou la FC max du profil.
          </div>
        )}
      </Block>

      <Block title="Type de coureur et vitesse maximale">
        <LocomotorBlock
          key={athleteId} athleteId={athleteId} csKmh={cs} e={profile.e} vmaxKmh={refs.Vmax?.value}
          sprint={sprint} saving={saving} onSaveVmax={onSaveVmax}
        />
      </Block>
    </div>
  );
}

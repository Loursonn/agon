/**
 * Profil locomoteur : vitesse maximale, type de coureur, travail à privilégier. Sans Vmax, elle s'estime depuis un temps
 * sur 100 m (test « Sprint 100 m » ou saisie du coach).
 */
import { useState } from "react";
import { C } from "@/lib/theme";
import { MONO } from "@/features/shared/components/ordi/OrdiUi";
import { Btn } from "@/features/coach/components/hyrox/tests/ui";
import { inputStyle } from "@/features/coach/components/hyrox/tests/format";
import { SPRINT_100M_RANGE, locomotorProfile, vmaxFrom100m } from "@shared/domain/csLocomotor";
import { reserveSpeedKmh } from "@shared/domain/csZones";

const fr = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const frDay = (d: string) => d.slice(0, 10).split("-").reverse().join("/");
const storageKey = (athleteId: string) => `vc_sport_intermittent_${athleteId}`;

function readIntermittent(athleteId: string): boolean {
  try { return localStorage.getItem(storageKey(athleteId)) === "1"; } catch { return false; }
}

interface Props {
  athleteId: string;
  csKmh: number;
  e: number;
  vmaxKmh: number | null | undefined;
  /** Dernier « Sprint 100 m » de l'athlète. */
  sprint: { timeS: number; day: string } | null;
  saving: boolean;
  onSaveVmax: (kmh: number) => void;
}

export function LocomotorBlock({ athleteId, csKmh, e, vmaxKmh, sprint, saving, onSaveVmax }: Props) {
  const [intermittent, setIntermittent] = useState(() => readIntermittent(athleteId));
  const [draft, setDraft] = useState("");
  const typed = draft.trim() ? Number(draft.replace(",", ".")) : null;
  const time = typed ?? sprint?.timeS ?? null;
  const estimate = vmaxFrom100m(time);
  // Vmax sous la VC : valeur fausse, pas de profil.
  const profile = reserveSpeedKmh(vmaxKmh, csKmh) != null ? locomotorProfile(e, vmaxKmh, intermittent) : null;

  const toggle = (on: boolean) => {
    setIntermittent(on);
    try { localStorage.setItem(storageKey(athleteId), on ? "1" : "0"); } catch { /* navigation privée : choix gardé le temps de la page */ }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {profile && vmaxKmh ? (
        <>
          <div style={{ fontSize: 13, color: C.tx2 }}>Vmax : <span style={{ ...MONO, color: C.tx }}>{fr(vmaxKmh)} km/h</span></div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, color: C.tx, cursor: "pointer" }}>
            <input type="checkbox" checked={intermittent} onChange={(ev) => toggle(ev.target.checked)} />
            Sport intermittent (football, rugby, basket…)
          </label>
          <div style={{ padding: "10px 12px", borderRadius: 10, background: C.s2, border: `1px solid ${C.brdL}` }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: C.tx }}>{profile.label} → {profile.recommendation}</div>
            <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5, marginTop: 4 }}>{profile.meaning} {profile.detail}</div>
          </div>
        </>
      ) : vmaxKmh ? (
        <div style={{ fontSize: 12.5, color: C.o, lineHeight: 1.5 }}>
          La Vmax enregistrée ({fr(vmaxKmh)} km/h) n'est pas plus haute que la VC ({fr(csKmh)} km/h) : c'est impossible.
          Corrige « Vitesse max (sprint) » dans les références, programme un « Sprint 100 m », ou entre un temps sur 100 m ci-dessous.
        </div>
      ) : (
        <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5 }}>
          Il manque la vitesse maximale (Vmax). Programme un « Sprint 100 m », ou entre un temps sur 100 m ci-dessous.
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 12.5, color: C.tx2 }}>
        <label htmlFor="sprint-100m">Estimer la Vmax depuis un 100 m</label>
        <input
          id="sprint-100m" inputMode="decimal" value={draft} onChange={(ev) => setDraft(ev.target.value.replace(/[^\d.,]/g, ""))}
          placeholder={sprint ? fr(sprint.timeS) : "13,5"} style={{ ...inputStyle, width: 72 }}
        />
        <span>s</span>
        {estimate != null ? (
          <>
            <span style={{ ...MONO, color: C.tx }}>≈ {fr(estimate)} km/h</span>
            {typed == null && sprint && <span style={{ color: C.tx3 }}>test du {frDay(sprint.day)}</span>}
            {estimate !== vmaxKmh && <Btn small disabled={saving} onClick={() => onSaveVmax(estimate)}>Utiliser comme Vmax</Btn>}
          </>
        ) : typed != null ? (
          <span style={{ color: C.o }}>Temps attendu entre {fr(SPRINT_100M_RANGE[0])} et {SPRINT_100M_RANGE[1]} s</span>
        ) : null}
      </div>
    </div>
  );
}

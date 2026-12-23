import type { ReactNode } from "react";
import { C, alpha } from "@/lib/theme";
import type { PlannedField } from "@shared/domain/sessionEntry";
import { LABEL } from "@/features/shared/components/seance/seanceUi";
import { ConfirmTag } from "@/features/shared/components/seance/ConfirmTag";
import { ACTIVITY_LABEL, type ActivityType } from "@/features/shared/components/runDistance";
import { stepMinutes } from "@/lib/energy/energyLog";
import {
  confirmAll, stepKm, visibleUnconfirmed, withDuration, withKm, withSport, type DeclaredValues,
} from "@/lib/energy/declaredValues";
import { StepperField } from "./StepperField";

/**
 * Durée, distance, sport d'une séance d'endurance : le prévu est proposé et
 * marqué « prévu, non confirmé » ; changer une valeur ou « C'est bien ça » la
 * confirme. Jamais bloquant.
 */
export function DeclaredValuesFields({ values, onChange, plannedMin = 0, durationHint, idPrefix = "energy-log" }: {
  values: DeclaredValues;
  onChange: (v: DeclaredValues) => void;
  plannedMin?: number;
  durationHint?: string;
  /** Plusieurs séances sur la même page : identifiants distincts. */
  idPrefix?: string;
}) {
  const left = visibleUnconfirmed(values);
  const sportLeft = left.includes("sport");
  const head = (f: PlannedField, filled: boolean, label: ReactNode) => (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 22 }}>
      {label}
      {filled && <ConfirmTag confirmed={!left.includes(f)} />}
    </div>
  );
  return (
    <>
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {head("duree", values.duration !== "", <label htmlFor={`${idPrefix}-duration`} style={LABEL}>Durée</label>)}
        <StepperField
          id={`${idPrefix}-duration`} value={values.duration} unit="min" dashed={left.includes("duree")}
          onChange={(raw) => onChange(withDuration(values, raw))}
          onStep={(d) => onChange(withDuration(values, stepMinutes(values.duration, 5 * d, plannedMin)))}
          minusLabel="Retirer 5 minutes" plusLabel="Ajouter 5 minutes"
        />
        {durationHint && <span style={{ fontSize: 12, color: C.tx3 }}>{durationHint}</span>}
      </section>

      {values.runDist.activity === "course" && (
        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {head("distance", values.runDist.km !== "", <label htmlFor={`${idPrefix}-km`} style={LABEL}>Distance courue</label>)}
          <StepperField
            id={`${idPrefix}-km`} value={values.runDist.km} unit="km" decimal dashed={left.includes("distance")}
            onChange={(raw) => onChange(withKm(values, raw))}
            onStep={(d) => onChange(withKm(values, stepKm(values.runDist.km, 0.5 * d)))}
            minusLabel="Retirer 500 mètres" plusLabel="Ajouter 500 mètres"
          />
        </section>
      )}

      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {head("sport", true, <span style={LABEL}>Sport</span>)}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(Object.keys(ACTIVITY_LABEL) as ActivityType[]).map((a) => {
            const on = values.runDist.activity === a;
            return (
              <button key={a} type="button" aria-pressed={on} onClick={() => onChange(withSport(values, a))} style={{
                height: 40, padding: "0 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontSize: 13.5,
                border: on ? (sportLeft ? `1px dashed ${C.o}` : `1px solid ${C.ac}`) : `1px solid ${C.brdL}`,
                background: on ? alpha(C.ac, 0.14) : "transparent", color: on ? C.ac : C.tx2, fontWeight: on ? 600 : 400,
              }}>{ACTIVITY_LABEL[a]}</button>
            );
          })}
        </div>
      </section>

      {left.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button type="button" onClick={() => onChange(confirmAll(values))} style={{
            width: "100%", height: 48, borderRadius: 12, border: `1px solid ${C.ac}`, background: "transparent", color: C.ac,
            fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
          }}>C'est bien ça</button>
          <span style={{ fontSize: 12.5, color: C.tx3, textAlign: "center" }}>
            {left.length > 1 ? "Confirme tout d'un coup. Changer une valeur la confirme." : "Changer la valeur la confirme aussi."}
          </span>
        </div>
      )}
    </>
  );
}

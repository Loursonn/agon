import { C } from "@/lib/theme";
import { LABEL } from "@/features/shared/components/seance/seanceUi";

/**
 * « Séance validée si… » : le critère du coach et la réponse de l'athlète.
 * Facultatif : retoucher la réponse choisie la retire.
 */
export function CriterionCard({ text, value, onChange }: {
  text: string | null | undefined;
  value: boolean | null;
  onChange: (v: boolean | null) => void;
}) {
  if (!text) return null;
  const choice = (v: boolean, label: string) => {
    const on = value === v;
    const color = v ? C.g : C.o;
    return (
      <button
        type="button" role="radio" aria-checked={on} onClick={() => onChange(on ? null : v)}
        style={{
          flex: 1, height: 48, borderRadius: 12, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: on ? 700 : 500,
          border: `1px solid ${on ? color : C.brdL}`, background: on ? color : "transparent", color: on ? C.ink : C.tx,
        }}
      >{label}</button>
    );
  };
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 14, background: C.s1, border: `1px solid ${C.brdL}` }}>
      <span style={LABEL}>Séance validée si</span>
      <span style={{ fontSize: 15.5, fontWeight: 600, lineHeight: 1.35, color: C.tx, overflowWrap: "anywhere" }}>{text}</span>
      <div role="radiogroup" aria-label={`Séance validée si ${text}`} style={{ display: "flex", gap: 8 }}>
        {choice(true, "Oui")}
        {choice(false, "Non")}
      </div>
    </section>
  );
}

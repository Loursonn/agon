/**
 * Profil sportif › les 7 allures de course de l'athlète (EF → VMA / sprint),
 * calculées par `@shared/domain/namedPaces` depuis le seuil 1, la VC et la
 * VMA. Le coach peut en fixer une à la main (référence « Allure SV1 »…) ;
 * la croix la rend au calcul.
 * Téléphone : chaque ligne passe sur deux niveaux (nom et crayon, puis allure
 * et km/h ; en édition, le champ prend tout le second niveau).
 */
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { C } from "@/lib/theme";
import { MONO, ORDI_CARD } from "@/features/shared/components/ordi/OrdiUi";
import { frDate } from "@/features/shared/components/ordi/ordiStyles";
import { useIsPhone } from "@/hooks/useIsPhone";
import { fmtPace } from "@/lib/energy/energyRun";
import { parseClock } from "@/lib/energy/blockCards";
import type { ActiveReferences } from "@/api/references";
import { useAthleteCriticalSpeed } from "@/features/shared/hooks/useCriticalSpeed";
import { namedPaceInputsFromRefs, namedPaces, NAMED_PACES, type NamedPace, type NamedPaceDef } from "@shared/domain/namedPaces";

const kmhStr = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Fourchette d'allure : vitesse lente → rapide, soit « 5:56–5:19 ». */
function paceRange(p: NamedPace): string {
  const slow = fmtPace(3600 / p.minKmh);
  const fast = fmtPace(3600 / p.maxKmh);
  return slow === fast ? slow : `${slow}–${fast}`;
}

function speedRange(p: NamedPace): string {
  const a = kmhStr(p.minKmh);
  const b = kmhStr(p.maxKmh);
  return a === b ? a : `${a}–${b}`;
}

/** « 4:45 » ou « 4'45 » → km/h ; null hors 2:00–15:00 /km. */
function kmhFromPaceText(text: string): number | null {
  const s = parseClock(text.trim());
  if (s == null || s < 120 || s > 900) return null;
  return Math.round((3600 / s) * 100) / 100;
}

const ROW_ORDI: CSSProperties = { gridTemplateColumns: "minmax(0,1fr) auto 110px 48px", gap: 12, minHeight: 46, padding: "0 18px" };
const ROW_PHONE: CSSProperties = { gridTemplateColumns: "minmax(0,1fr) auto", gap: "6px 12px", padding: "10px 18px" };

function PaceEditor({ initial, onSave, onCancel, saving, phone }: {
  initial: string; onSave: (kmh: number) => void; onCancel: () => void; saving?: boolean; phone: boolean;
}) {
  const [draft, setDraft] = useState(initial);
  const commit = () => {
    const kmh = kmhFromPaceText(draft);
    if (!kmh) { toast.error("Allure invalide : écris par exemple 4:45"); return; }
    onSave(kmh);
  };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <input
        autoFocus
        value={draft}
        placeholder="4:45"
        aria-label="Allure en min/km"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") onCancel(); }}
        style={{ width: 70, height: 32, boxSizing: "border-box", padding: "0 8px", borderRadius: 8, border: `1px solid ${C.ac}`, background: C.bg, color: C.tx, ...MONO, fontSize: phone ? 16 : 14 /* sous 16 px, iOS zoome sur le champ */, textAlign: "right", outline: "none" }}
      />
      <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}>/km</span>
      <button onClick={commit} disabled={saving} style={{ height: 32, padding: "0 10px", borderRadius: 8, border: "none", background: C.ac, color: C.bg, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>OK</button>
      <button onClick={onCancel} style={{ height: 32, padding: "0 6px", background: "none", border: "none", color: C.tx3, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>Annuler</button>
    </span>
  );
}

function Row({ def, pace, fixedDate, editing, onEdit, onCancel, onSave, onClear, saving, phone }: {
  def: NamedPaceDef;
  pace: NamedPace | undefined;
  fixedDate: string | null;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (kmh: number) => void;
  onClear: (() => void) | null;
  saving?: boolean;
  phone: boolean;
}) {
  const btn = phone ? 32 : 24;
  /** Place de chaque bloc sur téléphone ; sur ordinateur, l'ordre du DOM suffit. */
  const at = (row: number, column: number | string): CSSProperties => (phone ? { gridRow: row, gridColumn: column } : {});
  return (
    <div style={{ display: "grid", alignItems: "center", borderTop: `1px solid ${C.brd}`, ...(phone ? ROW_PHONE : ROW_ORDI) }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0, ...at(1, 1) }}>
        <span style={{ fontSize: 13, color: C.tx }}>{def.label}</span>
        <span style={{ fontSize: 11.5, color: pace?.source === "coach" ? C.ac : C.tx3 }}>
          {pace ? (pace.source === "coach" ? `Fixée par le coach${fixedDate ? ` · ${frDate(fixedDate)}` : ""}` : pace.rule) : "VMA ou VC à renseigner"}
        </span>
      </div>
      <span style={{ textAlign: phone ? "left" : "right", whiteSpace: "nowrap", ...at(2, editing ? "1 / -1" : 1) }}>
        {editing ? (
          <PaceEditor initial={pace ? fmtPace(3600 / ((pace.minKmh + pace.maxKmh) / 2)) : ""} onSave={onSave} onCancel={onCancel} saving={saving} phone={phone} />
        ) : (
          <>
            <span style={{ ...MONO, fontSize: 15, color: pace ? C.tx : C.tx3 }}>{pace ? paceRange(pace) : "—"}</span>
            {pace && <span style={{ ...MONO, fontSize: 11, color: C.tx3 }}> /km</span>}
          </>
        )}
      </span>
      {!(phone && editing) && (
        <span style={{ ...MONO, fontSize: 11.5, color: C.tx2, textAlign: "right", whiteSpace: "nowrap", ...at(2, 2) }}>
          {pace && !editing ? `${speedRange(pace)} km/h` : ""}
        </span>
      )}
      <span style={{ display: "flex", gap: 2, justifyContent: "flex-end", marginRight: phone ? -8 : 0, ...at(1, 2) }}>
        {!editing && (
          <button onClick={onEdit} title={`Fixer l'allure ${def.label}`} aria-label={`Fixer l'allure ${def.label}`} style={{ width: btn, height: btn, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={C.tx3} strokeWidth={1.5} strokeLinecap="square"><path d="M4 20H8L19 9L15 5L4 16Z" /></svg>
          </button>
        )}
        {onClear && !editing && (
          <button onClick={onClear} title="Revenir au calcul" aria-label={`Revenir au calcul pour ${def.label}`} style={{ width: btn, height: btn, background: "none", border: "none", color: C.tx3, cursor: "pointer", fontSize: 15, padding: 0 }}>×</button>
        )}
      </span>
    </div>
  );
}

export function NamedPacesTable({ athleteId, refs, onSetPace, onClearPace, saving }: {
  athleteId: string;
  refs: ActiveReferences;
  /** Enregistre la référence « Allure … » (km/h). */
  onSetPace: (refName: string, kmh: number) => void;
  /** Supprime la référence (id de la mesure). */
  onClearPace: (measurementId: string) => void;
  saving?: boolean;
}) {
  const { data: cs } = useAthleteCriticalSpeed(athleteId);
  const [editing, setEditing] = useState<string | null>(null);
  const phone = useIsPhone();
  const values = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.value]));
  const paces = namedPaces(namedPaceInputsFromRefs(values, { csKmh: cs?.current?.csKmh ?? null, s1Kmh: cs?.s1Kmh ?? null }));
  const byKey = new Map(paces.map((p) => [p.key, p]));

  return (
    <div style={{ ...ORDI_CARD, overflow: "hidden" }}>
      <div style={{ padding: "12px 18px 8px", display: "flex", justifyContent: "space-between", ...(phone ? { flexDirection: "column", gap: 4 } : { alignItems: "baseline", gap: 12 }) }}>
        <span style={{ ...MONO, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: C.tx3 }}>Les 7 allures</span>
        <span style={{ fontSize: 11.5, color: C.tx3 }}>Seuil 1 et VC, VMA pour VO2max et sprint · crayon pour fixer</span>
      </div>
      {NAMED_PACES.map((def) => {
        const ref = refs[def.refName];
        return (
          <Row
            key={def.key}
            def={def}
            pace={byKey.get(def.key)}
            fixedDate={ref?.date ?? null}
            editing={editing === def.key}
            onEdit={() => setEditing(def.key)}
            onCancel={() => setEditing(null)}
            onSave={(kmh) => { onSetPace(def.refName, kmh); setEditing(null); }}
            onClear={ref ? () => onClearPace(ref.id) : null}
            saving={saving}
            phone={phone}
          />
        );
      })}
    </div>
  );
}

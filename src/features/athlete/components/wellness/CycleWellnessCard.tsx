/**
 * Questions du cycle du wellness du matin (suivi de la femme, activé par le
 * coach). Facultatives : le wellness s'enregistre même sans réponse.
 * Aucune phase du cycle n'est affichée : seulement le jour depuis le début
 * des dernières règles, comme repère.
 */
import { localIsoDay } from "@shared/domain/dates";
import {
  BLEEDING_LABEL, CYCLE_TAGS, CYCLE_TAG_LABEL, cycleDayNumber, lastPeriodStart, periodEpisodes, type Bleeding, type CycleDay, type CycleTag,
} from "@shared/domain/cycle";
import type { CycleAnswer } from "@/api/femaleHealth";
import { useCycleDays, useFemaleIntake } from "@/features/shared/hooks/useFemaleHealth";

const MONO = { fontFamily: "var(--agon-font-data)", fontVariantNumeric: "tabular-nums" } as const;
const KICK = { ...MONO, fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "var(--agon-terracotta-clair)" } as const;
const SCALE5 = ["var(--agon-rouge)", "var(--agon-corail-vif)", "var(--agon-ocre-vif)", "var(--agon-h-vert-lime)", "var(--agon-vert-vif)"];
const CYCLE_C = "var(--agon-terracotta-vif)";
const OFF = { border: "1px solid rgba(231,211,168,0.18)", background: "var(--agon-s2)", color: "var(--agon-tx2)" } as const;

export const EMPTY_CYCLE: CycleAnswer = { bleeding: null, symptoms: null, tags: [] };

function frDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function CycleWellnessCard({ athleteId, value, onChange }: {
  athleteId: string | null | undefined;
  value: CycleAnswer;
  onChange: (v: CycleAnswer) => void;
}) {
  const { data: days } = useCycleDays(athleteId);
  const { data: intake } = useFemaleIntake(athleteId);
  const today = localIsoDay();
  // Aujourd'hui en règles (au moins « léger ») : le début est aujourd'hui ou avant.
  const history = (days ?? []).filter((d) => d.day < today);
  const withToday: CycleDay[] = value.bleeding != null && value.bleeding >= 2 ? [...history, { day: today, bleeding: value.bleeding as Bleeding, symptoms: null, tags: [] }] : history;
  const start = lastPeriodStart(periodEpisodes(withToday), intake ?? null);
  const dayN = cycleDayNumber(today, start);
  const toggle = (t: CycleTag) => onChange({ ...value, tags: value.tags.includes(t) ? value.tags.filter((x) => x !== t) : [...value.tags, t] });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: 14, borderRadius: 14, background: "rgba(255,90,51,0.10)", border: "1px solid rgba(255,90,51,0.40)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span style={KICK}>Cycle</span>
        {dayN != null && dayN <= 60 && start && (
          <span style={{ ...MONO, fontSize: 11, color: "var(--agon-tx2)" }}>J{dayN} · règles depuis le {frDay(start)}</span>
        )}
      </div>

      <div role="group" aria-label="Règles aujourd'hui" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: "var(--agon-tx)" }}>Règles aujourd'hui</span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
          {BLEEDING_LABEL.map((label, i) => {
            const on = value.bleeding === i;
            return (
              <button
                key={label} type="button" aria-pressed={on}
                onClick={() => onChange({ ...value, bleeding: on ? null : i })}
                style={{ height: 44, padding: 0, borderRadius: 10, fontSize: 11.5, whiteSpace: "nowrap", overflow: "hidden", fontFamily: "inherit", cursor: "pointer", ...(on ? { border: `1px solid ${CYCLE_C}`, background: CYCLE_C, color: "var(--agon-bg)", fontWeight: 600 } : OFF) }}
              >{label}</button>
            );
          })}
        </div>
      </div>

      <div role="group" aria-label="Symptômes du cycle" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: "var(--agon-tx)" }}>Symptômes du cycle</span>
          <span style={{ fontSize: 11, color: "var(--agon-tx3)", whiteSpace: "nowrap" }}>1 très gênants · 5 aucun</span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const on = value.symptoms === n;
            const c = SCALE5[n - 1];
            return (
              <button
                key={n} type="button" aria-pressed={on} aria-label={`Symptômes ${n} sur 5`}
                onClick={() => onChange({
                  ...value,
                  symptoms: on ? null : n,
                  // « 5 aucun » : les symptômes cochés n'ont plus de sens (la fuite reste).
                  tags: !on && n === 5 ? value.tags.filter((t) => t === "leak") : value.tags,
                })}
                style={{ height: 44, borderRadius: 10, ...MONO, fontSize: 16, cursor: "pointer", ...(on ? { border: `1px solid ${c}`, background: c, color: "var(--agon-bg)", fontWeight: 500 } : { ...OFF, color: c }) }}
              >{n}</button>
            );
          })}
        </div>
      </div>

      {value.symptoms != null && value.symptoms < 5 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <span style={{ fontSize: 12, color: "var(--agon-tx2)" }}>Lesquels ? (facultatif)</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {CYCLE_TAGS.filter((t) => t !== "leak").map((t) => <Tag key={t} on={value.tags.includes(t)} label={CYCLE_TAG_LABEL[t]} onClick={() => toggle(t)} />)}
          </div>
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <Tag on={value.tags.includes("leak")} label={CYCLE_TAG_LABEL.leak} onClick={() => toggle("leak")} />
      </div>
      <div style={{ fontSize: 11, color: "var(--agon-tx3)", lineHeight: 1.45 }}>Facultatif. Visible par toi et ton coach seulement, jamais envoyé à l'IA.</div>
    </div>
  );
}

function Tag({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button" aria-pressed={on} onClick={onClick}
      style={{ padding: "8px 12px", borderRadius: 999, fontSize: 12, fontFamily: "inherit", cursor: "pointer", ...(on ? { border: "1px solid var(--agon-corail-vif)", background: "var(--agon-corail-vif)", color: "var(--agon-bg)", fontWeight: 500 } : OFF) }}
    >{label}</button>
  );
}

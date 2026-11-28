/**
 * Bilan d'entrée du suivi de la femme (athlète, 2 min). Le minimum utile pour
 * lire le cycle et orienter (décisions d'Hugo du 2026-11-28, hors champ HDS) :
 * ni type de contraception, ni grossesses, ni accouchement.
 */
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { localIsoDay } from "@shared/domain/dates";
import type { Leaks, Regularity } from "@shared/domain/cycle";
import type { IntakeAnswers } from "@/api/femaleHealth";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { AthletePageHeader } from "@/features/athlete/components/AthletePageHeader";
import { useFemaleIntake, useFemaleTracking, useSaveFemaleIntake } from "@/features/shared/hooks/useFemaleHealth";

const MONO = { fontFamily: "var(--agon-font-data)", fontVariantNumeric: "tabular-nums" } as const;
const CARD = "flex flex-col gap-2.5 rounded-[14px] border border-agon-brd bg-agon-s1 px-3.5 py-3";
const KICK = "agon-mono text-[11px] uppercase tracking-[0.14em] text-agon-tx3";

type Draft = Omit<IntakeAnswers, "hormonal" | "regularity"> & { hormonal: boolean | null; regularity: Regularity | null };

const EMPTY: Draft = {
  hormonal: null, regularity: null, lastPeriodStart: null, usualCycleDays: null,
  painfulPeriods: false, heavyBleeding: false, intermenstrual: false, urinaryLeaks: "never", pelvicHeaviness: false,
};

function Choice<T extends string | boolean>({ options, value, onPick, label }: {
  options: { v: T; label: string }[]; value: T | null; onPick: (v: T) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button
            key={String(o.v)} type="button" aria-pressed={on} onClick={() => onPick(o.v)}
            className="min-h-[44px] cursor-pointer rounded-full px-3.5 font-[inherit] text-[13px]"
            style={on ? { background: "var(--agon-or-vif)", color: "var(--agon-bg)", fontWeight: 600, border: "1px solid var(--agon-or-vif)" } : { background: "var(--agon-s2)", color: "var(--agon-tx2)", border: "1px solid rgba(231,211,168,0.18)" }}
          >{o.label}</button>
        );
      })}
    </div>
  );
}

function YesNoRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-[13px] text-agon-tx2">{label}</span>
      <Choice label={label} options={[{ v: false, label: "Non" }, { v: true, label: "Oui" }]} value={value} onPick={onChange} />
    </div>
  );
}

function Block({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className={CARD}>
      <span className="text-[14px] font-medium text-agon-tx">{title}</span>
      {children}
      {hint && <span className="text-[11.5px] leading-[1.45] text-agon-tx3">{hint}</span>}
    </div>
  );
}

export default function CycleBilanPage() {
  const { athleteId } = useAthleteContext();
  const navigate = useNavigate();
  const { data: on, isLoading: loadingOn } = useFemaleTracking(athleteId);
  const { data: intake, isLoading } = useFemaleIntake(athleteId, { enabled: on === true });
  const save = useSaveFemaleIntake(athleteId);
  const [d, setD] = useState<Draft>(EMPTY);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || intake === undefined) return;
    if (intake) {
      setD({
        hormonal: intake.hormonal, regularity: intake.regularity, lastPeriodStart: intake.lastPeriodStart,
        usualCycleDays: intake.usualCycleDays, painfulPeriods: intake.painfulPeriods, heavyBleeding: intake.heavyBleeding,
        intermenstrual: intake.intermenstrual, urinaryLeaks: intake.urinaryLeaks, pelvicHeaviness: intake.pelvicHeaviness,
      });
    }
    setLoaded(true);
  }, [intake, loaded]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  if (loadingOn || (on === true && isLoading)) return null;
  if (on !== true) {
    return (
      <div className="px-5 pb-8">
        <AthletePageHeader title="Suivi du cycle" />
        <div className="text-[13px] text-agon-tx2">Ton coach n'a pas activé le suivi du cycle.</div>
      </div>
    );
  }

  const complete = d.hormonal !== null && d.regularity !== null;
  const signs = d.painfulPeriods || d.heavyBleeding || d.intermenstrual;
  const leaks = d.urinaryLeaks !== "never" || d.pelvicHeaviness;
  const today = localIsoDay();

  const submit = () => {
    if (!complete || save.isPending) return;
    save.mutate({ ...d, hormonal: d.hormonal!, regularity: d.regularity! }, {
      onSuccess: () => { toast.success("Bilan enregistré."); navigate("/athlete"); },
      onError: () => toast.error("Bilan non enregistré : réessaie dans un instant."),
    });
  };

  return (
    <div className="flex flex-col gap-3 px-5 pb-10">
      <AthletePageHeader title="Ton cycle" padding="56px 0 18px" />
      <div className="text-[13px] leading-[1.55] text-agon-tx2">
        Ton coach a ajouté le suivi du cycle. Il adapte ta séance du jour à ce que tu ressens, sans programme calqué sur des phases.
        Visible par toi et ton coach seulement, jamais envoyé à l'IA.
      </div>

      <span className={KICK}>01 — Ton cycle</span>
      <Block
        title="Contraception hormonale ?"
        hint="Pilule, implant, stérilet hormonal, anneau, patch, injection. Le stérilet au cuivre n'est pas hormonal. On ne te demande pas lequel."
      >
        <Choice label="Contraception hormonale" options={[{ v: false, label: "Non" }, { v: true, label: "Oui" }]} value={d.hormonal} onPick={(v) => set("hormonal", v)} />
      </Block>
      <Block title="Tes règles, en ce moment">
        <Choice<Regularity>
          label="Régularité des règles"
          options={[{ v: "regular", label: "Régulières" }, { v: "irregular", label: "Irrégulières" }, { v: "none", label: "Pas de règles depuis 3 mois ou plus" }]}
          value={d.regularity} onPick={(v) => set("regularity", v)}
        />
      </Block>
      {d.regularity !== "none" && (
        <Block title="Dernières règles" hint="Facultatif. Le suivi du wellness prendra le relais.">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 rounded-[10px] bg-agon-s2 px-3 py-2">
              <span className="text-[11px] text-agon-tx3">1ᵉʳ jour</span>
              <input
                type="date" max={today} value={d.lastPeriodStart ?? ""}
                onChange={(e) => set("lastPeriodStart", e.target.value || null)}
                className="border-none bg-transparent p-0 text-[15px] text-agon-tx outline-none" style={MONO}
              />
            </label>
            <label className="flex flex-col gap-1 rounded-[10px] bg-agon-s2 px-3 py-2">
              <span className="text-[11px] text-agon-tx3">Cycle habituel (jours)</span>
              <input
                type="text" inputMode="numeric" placeholder="—" value={d.usualCycleDays ?? ""}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, "").slice(0, 2));
                  set("usualCycleDays", e.target.value === "" || !n ? null : n);
                }}
                className="border-none bg-transparent p-0 text-[15px] text-agon-tx outline-none" style={MONO}
              />
            </label>
          </div>
        </Block>
      )}

      <span className={KICK}>02 — Ces derniers mois</span>
      <Block title="As-tu eu :">
        <YesNoRow label="Des règles qui t'empêchent de t'entraîner ou de travailler" value={d.painfulPeriods} onChange={(v) => set("painfulPeriods", v)} />
        <YesNoRow label="Une protection à changer en moins de 2 h" value={d.heavyBleeding} onChange={(v) => set("heavyBleeding", v)} />
        <YesNoRow label="Des saignements entre les règles" value={d.intermenstrual} onChange={(v) => set("intermenstrual", v)} />
      </Block>
      {signs && (
        <div className="rounded-[14px] border px-3.5 py-3 text-[12.5px] leading-[1.5] text-agon-tx2" style={{ borderColor: "rgba(51,181,255,0.40)", background: "rgba(51,181,255,0.12)" }}>
          <span className="font-medium text-agon-tx">À montrer à un médecin, une gynécologue ou une sage-femme.</span> Ce n'est pas forcément grave, mais ça se soigne. Ton coach en tiendra compte d'ici là.
        </div>
      )}
      <Block title="Fuites urinaires (saut, course, charge, toux)">
        <Choice<Leaks>
          label="Fuites urinaires"
          options={[{ v: "never", label: "Jamais" }, { v: "sometimes", label: "Parfois" }, { v: "often", label: "Souvent" }]}
          value={d.urinaryLeaks} onPick={(v) => set("urinaryLeaks", v)}
        />
        <YesNoRow label="Une sensation de pesanteur dans le bas-ventre" value={d.pelvicHeaviness} onChange={(v) => set("pelvicHeaviness", v)} />
      </Block>
      {leaks && (
        <div className="rounded-[14px] border px-3.5 py-3 text-[12.5px] leading-[1.5] text-agon-tx2" style={{ borderColor: "rgba(51,181,255,0.40)", background: "rgba(51,181,255,0.12)" }}>
          <span className="font-medium text-agon-tx">C'est fréquent chez les sportives, et ça se rééduque.</span> Une kiné ou une sage-femme spécialisée du périnée peut faire le point. Ton coach adaptera les sauts, la course et les charges lourdes en attendant.
        </div>
      )}

      <button
        type="button" disabled={!complete || save.isPending} onClick={submit}
        className="mt-2 h-[52px] rounded-[10px] border-none font-[inherit] text-[15px] font-semibold"
        style={{ background: complete ? "var(--agon-or-vif)" : "var(--agon-s2)", color: complete ? "var(--agon-bg)" : "var(--agon-tx3)", cursor: complete ? "pointer" : "default" }}
      >
        {!complete ? "Réponds aux deux premières questions" : save.isPending ? "Enregistrement…" : intake ? "Mettre à jour mon bilan" : "Enregistrer mon bilan"}
      </button>
    </div>
  );
}

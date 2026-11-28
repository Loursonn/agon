/**
 * Profil Général (coach) : réglage du suivi de la femme et résumé du bilan
 * d'entrée rempli par l'athlète. Décisions d'Hugo du 2026-11-28
 * (docs/SUIVI_FEMME.md).
 */
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useFemaleIntake, useFemaleTracking, useSetFemaleTracking } from "@/features/shared/hooks/useFemaleHealth";
import type { FemaleIntake } from "@shared/domain/cycle";

const SWITCH = "relative h-[26px] w-[46px] shrink-0 rounded-[13px] border-2 outline-none [transition:all_0.2s]";
const KNOB = "absolute top-0.5 size-[18px] rounded-full bg-agon-tx [transition:left_0.2s]";

const REGULARITY: Record<FemaleIntake["regularity"], string> = {
  regular: "Règles régulières",
  irregular: "Règles irrégulières",
  none: "Pas de règles depuis 3 mois ou plus",
};

function frDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function Tile({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-[4px] bg-agon-s2 px-3 py-2">
      <span className="text-[10px] font-bold uppercase tracking-[0.4px] text-agon-tx3">{label}</span>
      <span className={cn("text-[13px] font-semibold", warn ? "text-agon-alerte" : "text-agon-tx")}>{value}</span>
    </div>
  );
}

export function FemaleTrackingBody({ athleteId }: { athleteId: string | null | undefined }) {
  const { data: enabled = false, isLoading } = useFemaleTracking(athleteId);
  const setTracking = useSetFemaleTracking(athleteId);
  const { data: intake } = useFemaleIntake(athleteId, { enabled });
  const busy = isLoading || setTracking.isPending;

  const toggle = () => {
    if (busy) return;
    setTracking.mutate(!enabled, {
      onError: () => toast.error("Réglage non enregistré : réessaie dans un instant."),
    });
  };

  const signs = intake ? [
    intake.painfulPeriods ? "règles qui l'empêchent de s'entraîner" : null,
    intake.heavyBleeding ? "protection changée en moins de 2 h" : null,
    intake.intermenstrual ? "saignements entre les règles" : null,
  ].filter((s): s is string => s !== null) : [];
  const perinee = intake ? [
    intake.urinaryLeaks === "often" ? "fuites souvent" : intake.urinaryLeaks === "sometimes" ? "fuites parfois" : null,
    intake.pelvicHeaviness ? "pesanteur" : null,
  ].filter((s): s is string => s !== null) : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="text-[13px] font-bold text-agon-tx">Activer pour cette athlète</div>
          <div className="mt-0.5 text-[11px] text-agon-tx3">Ajoute 2 questions sur le cycle au wellness et un bilan d'entrée de 2 min</div>
        </div>
        <button
          type="button" role="switch" aria-checked={enabled} aria-label="Suivi de la femme"
          disabled={busy} onClick={toggle}
          className={cn(SWITCH, enabled ? "border-agon-accent bg-agon-accent" : "border-agon-brd-l bg-agon-s2", busy ? "cursor-default opacity-60" : "cursor-pointer")}
        >
          <div className={cn(KNOB, enabled ? "left-6" : "left-0.5")} />
        </button>
      </div>

      {enabled && !intake && (
        <div className="text-[12px] text-agon-tx2">Bilan d'entrée pas encore rempli : elle le voit sur son accueil.</div>
      )}
      {enabled && intake && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Tile label="Contraception hormonale" value={intake.hormonal ? "Oui" : "Non"} />
            <Tile label="Règles" value={REGULARITY[intake.regularity]} warn={intake.regularity === "none" && !intake.hormonal} />
            <Tile label="Dernières règles (bilan)" value={intake.lastPeriodStart ? frDate(intake.lastPeriodStart) : "—"} />
            <Tile label="Cycle habituel" value={intake.usualCycleDays ? `${intake.usualCycleDays} j` : "—"} />
            <Tile label="Signes à montrer à un médecin" value={signs.length ? signs.join(", ") : "Aucun"} warn={signs.length > 0} />
            <Tile label="Périnée" value={perinee.length ? perinee.join(", ") : "Rien de signalé"} warn={perinee.length > 0} />
          </div>
          {perinee.length > 0 && (
            <div className="text-[12px] text-agon-tx2">Vigilance technique : sauts, course, charges lourdes.</div>
          )}
          <div className="text-[11px] text-agon-tx3">Bilan du {frDate(intake.createdAt.slice(0, 10))}, à revoir par elle tous les 3 mois. Type de contraception, grossesses : à aborder de vive voix, rien n'est enregistré.</div>
        </>
      )}
      <div className="text-[11px] leading-[1.5] text-agon-tx3">
        Jamais de phase du cycle ni de programme par phase : l'adaptation se fait le jour même (séance B moins de volume, C moins d'intensité).
        Visible par elle, toi et son co-coach. Ni le staff ni l'IA n'y ont accès.
      </div>
    </div>
  );
}

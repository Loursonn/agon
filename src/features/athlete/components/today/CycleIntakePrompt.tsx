import { Link } from "react-router-dom";
import { useFemaleIntake, useFemaleTracking } from "@/features/shared/hooks/useFemaleHealth";

/** Bilan à revoir au bout de 3 mois (contraception, régularité peuvent changer). */
export const INTAKE_REFRESH_DAYS = 90;

export function intakeIsStale(createdAt: string, now: Date = new Date()): boolean {
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && now.getTime() - t > INTAKE_REFRESH_DAYS * 86_400_000;
}

/**
 * Suivi de la femme activé par le coach : invite à remplir le bilan d'entrée
 * (2 min), puis à le revoir tous les 3 mois. Rien sinon.
 */
export function CycleIntakePrompt({ athleteId }: { athleteId: string | null | undefined }) {
  const { data: on } = useFemaleTracking(athleteId);
  const { data: intake, isLoading } = useFemaleIntake(athleteId, { enabled: on === true });
  if (on !== true || isLoading || intake === undefined) return null;
  const stale = intake !== null && intakeIsStale(intake.createdAt);
  if (intake !== null && !stale) return null;
  return (
    <Link
      to="/athlete/cycle-bilan"
      className="mt-2.5 flex items-center gap-3 rounded-[14px] border px-3.5 py-3 no-underline"
      style={{ borderColor: "rgba(255,90,51,0.40)", background: "rgba(255,90,51,0.10)" }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="agon-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: "var(--agon-terracotta-clair)" }}>Suivi du cycle</span>
        <span className="text-[14px] font-medium text-agon-tx">{stale ? "Ton bilan a 3 mois : toujours à jour ?" : "Ton bilan d'entrée, 2 min"}</span>
        <span className="text-[12px] text-agon-tx2">{stale ? "Contraception, régularité : vérifie que rien n'a changé." : "Ton coach a ajouté le suivi du cycle. Quelques questions pour adapter tes séances."}</span>
      </div>
      <span aria-hidden className="text-agon-accent">›</span>
    </Link>
  );
}

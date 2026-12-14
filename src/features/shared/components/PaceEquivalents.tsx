/**
 * Ligne d'équivalences d'allure, affichée sous une cible de vitesse.
 *
 *   « 23 km/h · 2'37/km · 400 m en 1'03 · tour de piste 1'03 · 105 % VMA »
 *
 * L'unité choisie par le coach passe en tête et en gras ; une zone d'allure ou
 * un % VC devient l'allure de l'athlète. Rien ne s'affiche si la cible
 * n'exprime pas une allure.
 */
import type { EnergyTarget } from "@/types/energy";
import { targetPaceEquivalents } from "@/lib/energy/paceEquivalents";
import { targetNamedPaceHint } from "@/lib/energy/energyRun";
import { paceOfRelativeTarget } from "@/lib/energy/paceCompat";
import { H } from "@/lib/theme";

interface Props {
  target: EnergyTarget | null | undefined;
  /** Distance de la répétition en mètres, pour l'équivalence « 400 m en 1'03 ». */
  repDistanceM?: number | null;
  /** VMA de l'athlète en km/h — sans elle, pas de « % VMA ». */
  vma?: number | null;
  /** Masque l'unité déjà affichée par la cible elle-même. */
  omitPrimary?: boolean;
  /** Références de l'athlète : ajoute « ≈ allure SV1 » (ses 7 allures). */
  refs?: Record<string, number> | null;
  align?: "left" | "center";
  fontSize?: number;
}

export function PaceEquivalents({
  target, repDistanceM, vma, omitPrimary, refs, align = "left", fontSize = 11,
}: Props) {
  // « Allure EF », « 60–70 % VC » : l'allure de l'athlète passe en tête (la cible ne la montre pas).
  const relative = paceOfRelativeTarget(target, refs);
  const all = targetPaceEquivalents(relative ?? target, { repDistanceM, vma });
  const parts = omitPrimary && !relative ? all.filter((p) => !p.primary) : all;
  const hint = targetNamedPaceHint(target, refs);
  if (parts.length === 0 && !hint) return null;

  return (
    <div
      style={{
        fontSize, lineHeight: 1.4, color: H.grisClair,
        textAlign: align, width: "100%",
      }}
    >
      {hint && <span style={{ fontWeight: 600 }}>{hint}</span>}
      {parts.map((p, i) => (
        <span key={p.unit}>
          {(i > 0 || hint) && <span style={{ opacity: 0.5 }}> · </span>}
          <span style={{ fontWeight: p.primary ? 700 : 400 }}>{p.text}</span>
        </span>
      ))}
    </div>
  );
}

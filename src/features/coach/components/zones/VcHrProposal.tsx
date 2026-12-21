/**
 * « Calculer depuis les tests VC » : propose la FC max atteinte aux efforts de
 * vitesse critique retenus, et les zones en % de FC max pour le modèle choisi.
 * Rien n'est écrit avant que le coach valide.
 *
 * Les seuils SV1 / SV2 en bpm ne se déduisent PAS des efforts de VC (on n'y
 * mesure pas la FC au seuil) : ils restent à saisir ou à prendre d'un test de
 * seuil (proposition ci-dessus, « Proposé par le test »).
 */
import { useState } from "react";
import { toast } from "sonner";
import { C } from "@/lib/theme";
import { Button } from "@/ui/Button";
import { MONO } from "@/features/shared/components/ordi/OrdiUi";
import type { ActiveReferences } from "@/api/references";
import { useSaveFcZones } from "@/features/shared/hooks/useReferences";
import { useApplyCsHrMax, useVcHrMax } from "@/features/shared/hooks/useCsProfile";
import { csHrFiveZoneMaxes, fcMaxForZones } from "@shared/domain/csZones";
import { sevenZoneBounds } from "@shared/domain/hrZones";

export function VcHrProposal({
  athleteId, refs, choice, fcrep, onSevenBounds,
}: {
  athleteId: string;
  refs: ActiveReferences;
  choice: 3 | 5 | 7;
  fcrep: number | null;
  /** 7 zones : remplit les champs avec les bornes calculées (enregistrées par « Enregistrer »). */
  onSevenBounds: (bounds: number[]) => void;
}) {
  const testMax = useVcHrMax(athleteId);
  const apply = useApplyCsHrMax(athleteId);
  const saveZones = useSaveFcZones(athleteId);
  const [open, setOpen] = useState(false);
  const profileMax = refs.FCmax?.value ?? null;
  const sel = fcMaxForZones(testMax, profileMax);

  if (!open) {
    return (
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)} style={{ alignSelf: "flex-start" }}>
        Calculer depuis les tests VC
      </Button>
    );
  }

  const close = <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>Fermer</Button>;
  const box = { padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.brdL}`, background: C.s2, display: "flex", flexDirection: "column", gap: 8, fontSize: 13, color: C.tx2 } as const;

  if (testMax == null || !sel) {
    return (
      <div style={box}>
        <span>Aucune FC max saisie sur les efforts de test VC retenus : rien à calculer. Renseigne la FC max atteinte à chaque test (résultat du test), ou la FC max du profil.</span>
        <div>{close}</div>
      </div>
    );
  }

  const fcMax = sel.value;
  const newer = profileMax == null || testMax > profileMax;
  const fiveMaxes = choice === 5 ? csHrFiveZoneMaxes(fcMax) : null;

  async function validate() {
    try {
      if (newer) await apply.mutateAsync(testMax!);
      if (choice === 5 && fiveMaxes) {
        const z: Record<string, number> = {};
        fiveMaxes.forEach((v, i) => { z[`FCzone_Z${i + 1}_max`] = v; });
        await saveZones.mutateAsync(z);
      }
      if (choice === 7) {
        const b = sevenZoneBounds(fcMax, fcrep);
        if (b) onSevenBounds(b);
      }
      toast.success(choice === 7 ? "FC max adoptée : vérifie les bornes puis enregistre" : "Valeurs des tests VC adoptées");
      setOpen(false);
    } catch {
      toast.error("Valeurs non adoptées");
    }
  }

  return (
    <div style={box}>
      <div>
        FC max atteinte aux tests : <span style={{ ...MONO, color: C.tx }}>{testMax} bpm</span>
        {profileMax != null && <> · profil : <span style={{ ...MONO, color: C.tx }}>{profileMax} bpm</span></>}
      </div>
      <div style={{ fontSize: 12, color: C.tx3, lineHeight: 1.5 }}>
        {newer
          ? "La FC max des tests devient la FC max du profil (source « Test VC »)."
          : "La FC max du profil est plus haute : elle est gardée, seules les zones sont recalculées."}
        {choice === 5 && fiveMaxes && ` Zones 1 à 4 jusqu'à ${fiveMaxes.slice(0, 4).join(", ")} bpm, zone 5 jusqu'à ${fiveMaxes[4]}.`}
        {choice === 7 && " Les 6 bornes sont recalculées depuis la FC max (à enregistrer ensuite)."}
        {choice === 3 && " SV1 et SV2 ne se déduisent pas des tests VC : saisis-les ou prends ceux d'un test de seuil. Seule la FC max est adoptée."}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button size="sm" onClick={validate} disabled={apply.isPending || saveZones.isPending}>Adopter ces valeurs</Button>
        {close}
      </div>
    </div>
  );
}

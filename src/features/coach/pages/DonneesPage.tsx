import { useState } from "react";
import { HistoriqueTab } from "@/features/coach/components/donnees/HistoriqueTab";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import {
  ProviderActivityList,
  ProviderActivitySummary,
} from "@/features/shared/components/ProviderActivityList";
import { ActivityFileImport } from "@/features/shared/components/ActivityFileImport";

/**
 * Dossier › Historique d'entraînement (simplifié le 16/12) : d'abord les
 * cycles (ce qui était programmé et fait), puis les sorties de la montre (ce
 * que l'athlète a enregistré). Deux blocs séparés : ils ne mesurent pas la
 * même chose. L'import de fichiers est replié derrière un bouton.
 */
export default function DonneesPage() {
  const { athleteId } = useAthleteContext();
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6 px-4 pb-10 pt-4 md:px-6">
      <section>
        <h2 className="mb-1 text-[15px] font-semibold text-agon-tx">Séances programmées</h2>
        <p className="mb-3 text-[12px] text-agon-tx2">Par cycle, le plus récent en haut.</p>
        <HistoriqueTab />
      </section>

      {athleteId && (
        <section>
          <h2 className="mb-1 text-[15px] font-semibold text-agon-tx">Sorties de la montre</h2>
          <p className="mb-3 text-[12px] text-agon-tx2">Ce que la montre a enregistré, programmé ou non.</p>
          <div className="flex flex-col gap-3 rounded-[6px] border border-agon-brd bg-agon-s1 px-4 py-3.5">
            <ProviderActivitySummary athleteId={athleteId} />
            <ProviderActivityList athleteId={athleteId} limit={30} />
            {importOpen ? (
              <ActivityFileImport athleteId={athleteId} forCoach />
            ) : (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="self-start cursor-pointer rounded-[8px] border border-agon-brd-l bg-transparent px-3 py-1.5 text-[12px] text-agon-tx2"
              >
                Importer d'anciennes sorties…
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

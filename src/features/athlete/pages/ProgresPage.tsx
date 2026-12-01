import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { AthletePageHeader } from "@/features/athlete/components/AthletePageHeader";
import { TendancesView } from "@/features/athlete/components/progres/TendancesView";
import { useAthleteContext } from "@/features/shared/context/AthleteContext";
import { progresView, type ProgresView } from "@/lib/athleteTabs";

const TestsView = lazy(() => import("@/features/athlete/components/progres/TestsView"));
const HyroxView = lazy(() => import("@/features/athlete/components/progres/HyroxView"));

/**
 * Progrès : tendances, tests et HYROX réunis (chantier 4 de l'audit). Les
 * anciennes pages Tests et HYROX renvoient ici (`?onglet=tests|hyrox`).
 */
export default function ProgresPage() {
  const { athleteProfile } = useAthleteContext();
  const hyrox = !!athleteProfile?.is_hyrox_athlete;
  const [params, setParams] = useSearchParams();
  const view = progresView(params.get("onglet"), hyrox);

  const tabs: Array<{ key: ProgresView; label: string }> = [
    { key: "tendances", label: "Tendances" },
    { key: "tests", label: "Tests" },
    ...(hyrox ? [{ key: "hyrox" as const, label: "HYROX" }] : []),
  ];
  // Changer d'onglet repart d'une adresse propre (course ou test ouvert refermé).
  const header = (
    <AthletePageHeader
      title="Progrès"
      tabs={tabs}
      activeTab={view}
      onTab={(k) => setParams({ onglet: k }, { replace: true })}
      padding="56px 20px 24px"
    />
  );

  return (
    <div className="mx-auto w-full max-w-[480px] font-ui text-agon-tx lg:max-w-[1248px]">
      {view === "tendances" ? (
        <>
          {header}
          <div className="px-5 pb-10 pt-6"><TendancesView /></div>
        </>
      ) : (
        <Suspense fallback={header}>
          {view === "tests" ? <TestsView header={header} /> : <HyroxView header={header} />}
        </Suspense>
      )}
    </div>
  );
}

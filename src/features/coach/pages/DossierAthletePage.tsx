/**
 * DossierAthletePage — onglet « Dossier » de la fiche athlète (route `dossier`),
 * rangé à droite de la barre (ergo 16/12) : tout ce qui n'est pas le sportif.
 * Sous-vues (?view=) : Fiches · Coachs & staff · Historique d'entraînement ·
 * Historique wellness. Les sous-vues s'affichent dans la barre du haut.
 */
import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { dossierView } from "@/lib/coachAthleteTabs";
import { WellnessHistory } from "@/features/coach/components/donnees/HistoriqueTab";

const AthleteFichesPage = lazy(() => import("./AthleteFichesPage"));
const CoachStaffPage = lazy(() => import("@/features/staff/pages/CoachStaffPage"));
const DonneesPage = lazy(() => import("./DonneesPage"));

export default function DossierAthletePage() {
  const [searchParams] = useSearchParams();
  const view = dossierView(searchParams.get("view"));
  return (
    <Suspense fallback={null}>
      {view === "fiches" && <AthleteFichesPage />}
      {view === "staff" && <CoachStaffPage />}
      {view === "entrainements" && <DonneesPage />}
      {view === "wellness" && <div className="px-4 pb-10 pt-4 md:px-6"><WellnessHistory /></div>}
    </Suspense>
  );
}

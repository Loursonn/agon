/**
 * ProfilAthletePage — onglet « Profil » de la fiche athlète (route `profil`).
 * Sous-vues (?view=), les mêmes sur ordinateur et téléphone :
 *   - sportif  : Profil sportif actuel
 *   - general  : Profil général (profil + blessures + stratégie)
 *   - testing  : Tests (suivi des tests ; écran téléphone dédié)
 *   - fiches   : Fiches de l'athlète
 *   - staff    : Coachs & staff
 *   - historique : séances, sorties de montre et wellness (venu de Suivi, chantier ergo 1)
 */
import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { useIsPhone } from "@/hooks/useIsPhone";
import { profilView, type ProfilView } from "@/lib/coachAthleteTabs";
import ProfilSportifPage from "./ProfilSportifPage";
import { ProfilGeneralTab } from "@/features/coach/components/donnees/ProfilGeneralTab";
import { WellnessHistory } from "@/features/coach/components/donnees/HistoriqueTab";

const TestPage = lazy(() => import("./TestPage"));
const AthleteFichesPage = lazy(() => import("./AthleteFichesPage"));
const CoachStaffPage = lazy(() => import("@/features/staff/pages/CoachStaffPage"));
const CoachPhoneTests = lazy(() => import("../phone/CoachPhoneTests"));
const DonneesPage = lazy(() => import("./DonneesPage"));

const HEADERS: Partial<Record<ProfilView, { title: string; subtitle: string }>> = {
  general: {
    title: "Profil général",
    subtitle: "Informations personnelles, blessures et stratégie de suivi.",
  },
  testing: {
    title: "Tests",
    subtitle: "Tests à remplir, évolution par catégorie et historique des résultats.",
  },
};

export default function ProfilAthletePage() {
  const [searchParams] = useSearchParams();
  const view = profilView(searchParams.get("view"));
  const isPhone = useIsPhone();

  // Écrans complets, avec leur propre en-tête.
  if (view === "fiches") return <Suspense fallback={null}><AthleteFichesPage /></Suspense>;
  if (view === "staff") return <Suspense fallback={null}><CoachStaffPage /></Suspense>;
  if (view === "historique") return (
    <Suspense fallback={null}>
      <DonneesPage />
      <div className="px-4 pb-10"><WellnessHistory /></div>
    </Suspense>
  );
  if (view === "testing" && isPhone) return <Suspense fallback={null}><CoachPhoneTests /></Suspense>;

  const header = HEADERS[view];
  return (
    <div className="px-4 pb-[60px] md:px-6">
      {/* « Profil sportif » a son propre titre (planche). */}
      {header && <div className="pb-4 pt-5">
        <div className="text-[20px] font-extrabold text-agon-tx">{header.title}</div>
        <div className="mt-1 text-[12px] text-agon-tx3">{header.subtitle}</div>
      </div>}

      {view === "sportif" && <div className="pt-6"><ProfilSportifPage /></div>}
      {view === "general" && <ProfilGeneralTab />}
      {view === "testing" && <Suspense fallback={null}><TestPage embedded /></Suspense>}
    </div>
  );
}

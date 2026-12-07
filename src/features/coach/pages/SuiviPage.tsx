/**
 * Onglet « Suivi » de la fiche athlète (route `suivi`, sous-vue `?view=`) :
 * Retours, Wellness, Santé, Historique, Bilan de la semaine. Même découpage
 * sur ordinateur et sur téléphone ; seul l'écran de chaque sous-vue change.
 * Le retour hebdo du coach s'écrit à un seul endroit : Retours, sous la semaine.
 */
import { lazy, Suspense, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { useIsPhone } from "@/hooks/useIsPhone";
import { suiviView } from "@/lib/coachAthleteTabs";
import { WellnessHistory } from "@/features/coach/components/donnees/HistoriqueTab";

const RetoursPage = lazy(() => import("./RetoursPage"));
const DonneesPage = lazy(() => import("./DonneesPage"));
const CoachAthleteReviewPage = lazy(() => import("./CoachAthleteReviewPage"));
const CoachPhoneRetours = lazy(() => import("../phone/CoachPhoneRetours"));
const CoachPhoneWellness = lazy(() => import("../phone/CoachPhoneWellness"));
const CoachPhoneSante = lazy(() => import("../phone/CoachPhoneSante"));

export default function SuiviPage() {
  const [params] = useSearchParams();
  const view = suiviView(params.get("view"));
  const isPhone = useIsPhone();

  let body: ReactNode;
  switch (view) {
    case "retours":
      body = isPhone ? <CoachPhoneRetours /> : <RetoursPage section="retours" />;
      break;
    case "wellness":
      body = isPhone ? (
        <>
          <CoachPhoneWellness />
          {/* L'historique wellness (avec suppression d'une saisie) vit ici, plus dans Historique. */}
          <div className="px-4 pb-10"><WellnessHistory /></div>
        </>
      ) : <RetoursPage section="wellness" />;
      break;
    case "sante":
      body = isPhone ? <CoachPhoneSante /> : <RetoursPage section="sante" />;
      break;
    case "historique":
      body = <DonneesPage />;
      break;
    case "bilan":
      body = <CoachAthleteReviewPage />;
      break;
  }

  return <Suspense fallback={null}>{body}</Suspense>;
}

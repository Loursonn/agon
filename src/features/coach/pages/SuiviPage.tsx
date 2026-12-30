/**
 * Onglet « Suivi » de la fiche athlète (route `suivi`, sous-vue `?view=`) :
 * Retours, Wellness, Santé, Historique, Bilan de la semaine, Bilan 4 semaines. Même découpage
 * sur ordinateur et sur téléphone ; seul l'écran de chaque sous-vue change.
 * Le retour hebdo du coach s'écrit à un seul endroit : Retours, sous la semaine.
 */
import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useIsPhone } from "@/hooks/useIsPhone";
import { suiviView } from "@/lib/coachAthleteTabs";

const RetoursPage = lazy(() => import("./RetoursPage"));
const HyroxPage = lazy(() => import("./HyroxPage"));
const BilanPeriodePage = lazy(() => import("./BilanPeriodePage"));
const CoachAthleteReviewPage = lazy(() => import("./CoachAthleteReviewPage"));
const CoachPhoneRetours = lazy(() => import("../phone/CoachPhoneRetours"));
const CoachPhoneWellness = lazy(() => import("../phone/CoachPhoneWellness"));
const CoachPhoneSante = lazy(() => import("../phone/CoachPhoneSante"));
const PhoneSanteInjuries = lazy(() => import("../phone/PhoneInjuries").then((m) => ({ default: m.PhoneSanteInjuries })));

export default function SuiviPage() {
  const [params] = useSearchParams();
  const { athleteId = "" } = useParams<{ athleteId: string }>();
  const view = suiviView(params.get("view"));
  const isPhone = useIsPhone();

  // Historique a rejoint Profil (chantier ergo 1, 13/12).
  if (params.get("view") === "historique") return <Navigate to="../dossier?view=entrainements" relative="path" replace />;
  // Calendrier unique (16/12) : Retours est passé dans Planning (ordinateur) ; le téléphone garde le sien.
  if (params.get("view") === "retours" && !isPhone) {
    const rest = new URLSearchParams(params);
    rest.delete("view");
    const q = rest.toString();
    return <Navigate to={`../planning${q ? `?${q}` : ""}`} relative="path" replace />;
  }
  // Wellness a fusionné dans Santé.
  if (params.get("view") === "wellness") return <Navigate to="?view=sante" replace />;

  let body: ReactNode;
  if (params.get("view") === "retours") {
    body = <CoachPhoneRetours />;
  } else switch (view) {
    case "sante":
      // Wellness et Santé fusionnés : le matin en haut, les tendances en dessous.
      body = isPhone ? (
        <>
          <PhoneSanteInjuries athleteId={athleteId} slot="top" />
          <CoachPhoneWellness />
          <CoachPhoneSante />
          <PhoneSanteInjuries athleteId={athleteId} slot="bottom" />
        </>
      ) : <RetoursPage section="sante" />;
      break;
    case "performance":
      // Volume muscu et course, performances à valider (sortis du calendrier, 16/12).
      body = <RetoursPage section="performance" />;
      break;
    case "hyrox":
      body = <HyroxPage embedded />;
      break;
    case "bilan":
      body = <CoachAthleteReviewPage />;
      break;
    case "periode":
      body = <BilanPeriodePage />;
      break;
  }

  return <Suspense fallback={null}>{body}</Suspense>;
}

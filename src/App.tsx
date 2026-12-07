import { Fragment, lazy, Suspense, useEffect, type ComponentType, type ReactNode } from "react";
import { MutationCache, onlineManager, QueryClient } from "@tanstack/react-query";
import { makeProbe, startConnectivityCheck } from "@/lib/offline/connectivity";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner, toast as sonnerToast } from "sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import ProtectedRoute, { RoleRedirect } from "@/components/ProtectedRoute";
import { OfflineQueryProvider } from "@/features/shared/components/OfflineQueryProvider";
import UpdatePrompt from "@/features/shared/components/UpdatePrompt";
import ClientBuildReporter from "@/features/shared/components/ClientBuildReporter";
import { OFFLINE_CACHE_MAX_AGE_MS, readOfflineProfile, readStoredAuthUser } from "@/lib/offline/offlineCache";
import { progresRedirect } from "@/lib/athleteTabs";
import { arrivalChunks, type ArrivalChunk } from "@/lib/arrivalChunks";
import { PHONE_QUERY } from "@/hooks/useIsPhone";
import { startOfflinePersistence } from "@/lib/offline/offlinePersistence";
import { pendingWrites, startWriteQueue } from "@/lib/offline/writes";

// Connexion : chargée immédiatement (premier écran sans session).
import Login from "./pages/Login.tsx";
import NotFound from "./pages/NotFound.tsx";
// Liens reçus par e-mail (mot de passe, invitation staff, compte pré-créé) :
// rares, hors du démarrage.
const ResetPassword     = lazy(() => import("./pages/ResetPassword.tsx"));
const StaffInviteAccept = lazy(() => import("./features/staff/pages/StaffInviteAccept.tsx"));
const ClaimAthlete      = lazy(() => import("./pages/ClaimAthlete.tsx"));
import PhoneOr from "./features/coach/phone/PhoneOr.tsx";
import { STALE_MS, refetchOnFocusIfOld } from "@/lib/queryCache";

// Pages légales publiques (lazy — rarement ouvertes, mais doivent rester
// accessibles sans authentification : les programmes partenaires Garmin et
// COROS exigent une URL de politique de confidentialité consultable par leur
// équipe de validation, qui n'a pas de compte).
const PrivacyPolicy = lazy(() => import("./pages/legal/PrivacyPolicy.tsx"));
const Terms         = lazy(() => import("./pages/legal/Terms.tsx"));
const LegalNotice   = lazy(() => import("./pages/legal/LegalNotice.tsx"));
const AccountDeletion = lazy(() => import("./pages/legal/AccountDeletion.tsx"));

// Morceaux de l'écran d'arrivée : partagés entre `lazy()` et le préchargement
// du démarrage (src/lib/arrivalChunks.ts), même fonction d'import.
const CHUNKS: Record<ArrivalChunk, () => Promise<{ default: ComponentType }>> = {
  AthleteApp: () => import("./pages/athlete/AthleteApp.tsx"),
  TodayPage: () => import("./features/athlete/pages/TodayPage.tsx"),
  CoachShell: () => import("./features/coach/CoachShell.tsx"),
  CoachHomePage: () => import("./features/coach/pages/CoachHomePage.tsx"),
  CoachPhoneHome: () => import("./features/coach/phone/CoachPhoneHome.tsx"),
  AthletesListPage: () => import("./features/coach/pages/AthletesListPage.tsx"),
  CoachPhoneAthletes: () => import("./features/coach/phone/CoachPhoneAthletes.tsx"),
  CoachAthleteArea: () => import("./pages/coach/CoachAthleteArea.tsx"),
  PlanningPage: () => import("./features/coach/pages/PlanningPage.tsx"),
  CoachPhonePlanning: () => import("./features/coach/phone/CoachPhonePlanning.tsx"),
};

// Ouverture avec une session : on télécharge tout de suite le layout et la
// page d'arrivée, pendant que useAuth lit la session et le profil (avant :
// l'un après l'autre). Sans session (page de connexion) : rien.
function preloadChunks(role: string | null) {
  const isPhone = !!window.matchMedia?.(PHONE_QUERY).matches;
  for (const c of arrivalChunks(window.location.pathname, role, isPhone)) {
    CHUNKS[c]().catch(() => { /* réessayé par lazy() à l'affichage */ });
  }
}
function preloadArrival() {
  try {
    const user = readStoredAuthUser(localStorage, import.meta.env.VITE_SUPABASE_URL);
    if (!user) return;
    preloadChunks(readOfflineProfile<{ role?: string }>(localStorage, user.id)?.role ?? null);
  } catch { /* stockage indisponible : chargement normal */ }
}
if (typeof window !== "undefined") preloadArrival();

/**
 * Première ouverture sur l'appareil (aucune fiche gardée) : le rôle n'est
 * connu qu'à l'arrivée du profil ; on précharge à ce moment-là, sans attendre
 * que la redirection et le layout soient affichés.
 */
function ArrivalPreloader() {
  const role = useAuth().profile?.role ?? null;
  useEffect(() => { if (role) preloadChunks(role); }, [role]);
  return null;
}

// Layouts (lazy — chargés après auth)
const AthleteApp       = lazy(CHUNKS.AthleteApp);
const CoachShell       = lazy(CHUNKS.CoachShell);
const CoachAthleteArea = lazy(CHUNKS.CoachAthleteArea);
const StaffApp         = lazy(() => import("./features/staff/StaffApp.tsx"));
const StaffHomePage    = lazy(() => import("./features/staff/pages/StaffHomePage.tsx"));
const StaffAthleteArea = lazy(() => import("./features/staff/pages/StaffAthleteArea.tsx"));

// Pages athlète (lazy)
const TodayPage          = lazy(CHUNKS.TodayPage);
const ProgramPage        = lazy(() => import("./features/athlete/pages/ProgramPage.tsx"));
const WorkoutDetailPage  = lazy(() => import("./features/athlete/pages/WorkoutDetailPage.tsx"));
const ProfilPage         = lazy(() => import("./features/athlete/pages/ProfilPage.tsx"));
const ActivitySeancePage = lazy(() => import("./features/athlete/pages/ActivitySeancePage.tsx"));
// Legacy pages still accessible via direct navigation
const LogSeancePage   = lazy(() => import("./features/athlete/pages/LogSeancePage.tsx"));
const AlimPage        = lazy(() => import("./features/athlete/pages/AlimPage.tsx"));
const ProgresPage     = lazy(() => import("./features/athlete/pages/ProgresPage.tsx"));
const AthleteZonesPage = lazy(() => import("./features/athlete/pages/AthleteZonesPage.tsx"));
const WeeklyReviewPage = lazy(() => import("./features/athlete/pages/WeeklyReviewPage.tsx"));
const AthleteSantePage = lazy(() => import("./features/athlete/pages/AthleteSantePage.tsx"));
const CycleBilanPage = lazy(() => import("./features/athlete/pages/CycleBilanPage.tsx"));
const AthleteMontresPage = lazy(() => import("./features/athlete/pages/AthleteMontresPage.tsx"));
const SpecificExecutionPage = lazy(() => import("./features/athlete/pages/SpecificExecutionPage.tsx"));

// Pages coach globales (lazy)
const CoachHomePage      = lazy(CHUNKS.CoachHomePage);
const AthletesListPage   = lazy(CHUNKS.AthletesListPage);
const LibraryPage        = lazy(() => import("./features/coach/pages/LibraryPage.tsx"));
const CoachTestsBankPage = lazy(() => import("./features/coach/pages/CoachTestsBankPage.tsx"));
const CoachesListPage    = lazy(() => import("./features/coach/pages/CoachesListPage.tsx"));
const SettingsPage       = lazy(() => import("./features/coach/pages/SettingsPage.tsx"));
const AthleteFeedbackPage = lazy(() => import("./features/coach/pages/AthleteFeedbackPage.tsx"));

// Pages coach par athlète (lazy)
const PlanningPage      = lazy(CHUNKS.PlanningPage);
const ProgrammationPage = lazy(() => import("./features/coach/pages/ProgrammationPage.tsx"));
const DonneesPage       = lazy(() => import("./features/coach/pages/DonneesPage.tsx"));
const RetoursPage       = lazy(() => import("./features/coach/pages/RetoursPage.tsx"));
const CoachReviewsPage = lazy(() => import("./features/coach/pages/CoachReviewsPage.tsx"));
const CoachAthleteReviewPage = lazy(() => import("./features/coach/pages/CoachAthleteReviewPage.tsx"));
const AthleteViewPage           = lazy(() => import("./features/coach/pages/AthleteViewPage.tsx"));
const EnergySessionEditorPage   = lazy(() => import("./features/coach/pages/EnergySessionEditorPage.tsx"));
const ProfilAthletePage         = lazy(() => import("./features/coach/pages/ProfilAthletePage.tsx"));
const EnergyLibraryPage         = lazy(() => import("./features/coach/pages/EnergyLibraryPage.tsx"));
const CoachHyroxPage            = lazy(() => import("./features/coach/pages/HyroxPage.tsx"));
const FichesPage                = lazy(() => import("./features/coach/pages/FichesPage.tsx"));
const CoachUpdatesPage          = lazy(() => import("./features/coach/pages/CoachUpdatesPage.tsx"));
const AthleteFichesPage         = lazy(() => import("./features/coach/pages/AthleteFichesPage.tsx"));
const CoachStaffPage            = lazy(() => import("./features/staff/pages/CoachStaffPage.tsx"));
const CoachSeancePage           = lazy(() => import("./features/coach/pages/SeancePage.tsx"));
// Coach sur téléphone (planches « Coach tél. ») : écrans à part, même route
const CoachPhoneHome     = lazy(CHUNKS.CoachPhoneHome);
const CoachPhoneAthletes = lazy(CHUNKS.CoachPhoneAthletes);
const CoachPhonePlus     = lazy(() => import("./features/coach/phone/CoachPhonePlus.tsx"));
const CoachPhonePlanning = lazy(CHUNKS.CoachPhonePlanning);
const CoachPhoneRetours  = lazy(() => import("./features/coach/phone/CoachPhoneRetours.tsx"));
const CoachPhoneWellness = lazy(() => import("./features/coach/phone/CoachPhoneWellness.tsx"));
const CoachPhoneSante    = lazy(() => import("./features/coach/phone/CoachPhoneSante.tsx"));
const CoachPhoneTests    = lazy(() => import("./features/coach/phone/CoachPhoneTests.tsx"));
const CoachPhoneProgrammation = lazy(() => import("./features/coach/phone/CoachPhoneProgrammation.tsx"));
const CoachPhoneFiches   = lazy(() => import("./features/coach/phone/CoachPhoneFiches.tsx"));
const CoachPhoneBanque   = lazy(() => import("./features/coach/phone/CoachPhoneBanque.tsx"));

// staleTime : une donnée lue il y a moins de 5 min n'est pas re-téléchargée à
// chaque ouverture de page (les mutations invalident explicitement leurs clés ;
// durées et contrepartie : src/lib/queryCache.ts). Retour sur l'onglet : seules
// les données de plus de 5 min sont relues. Rechargement de la page : tout est
// relu (cache restauré marqué périmé, persistenceController).
// Hors ligne (src/lib/offline) :
// - gcTime = durée du cache persisté (7 j) : une requête inactive doit rester
//   en mémoire pour être recopiée dans IndexedDB ;
// - networkMode "online" (valeur par défaut de React Query, écrite pour être
//   explicite) et non "offlineFirst" : hors ligne, la requête ne part pas du
//   tout et l'écran garde les données restaurées. Avec "offlineFirst" elle
//   partirait une fois ; or beaucoup de queryFn héritées avalent l'erreur
//   réseau et renvoient `[]` / `null` (audit §3) : le cache serait remplacé par
//   du vide. À reconsidérer quand toutes les lectures passeront par src/api/ ;
// - mutations : networkMode "always". Hors ligne, une mutation part tout de
//   suite : les saisies athlète passent par la file `src/lib/offline/writes.ts`
//   (gardées sur le téléphone, envoyées au retour du réseau) ; les autres
//   (coach…) échouent aussitôt avec leur message d'erreur et annulent leur
//   affichage optimiste, au lieu d'attendre en pause et d'être perdues à la
//   fermeture de l'onglet.
// - tant que des saisies attendent d'être envoyées, pas de rechargement
//   automatique (retour du réseau, retour sur l'app, écran remonté) : il
//   remplacerait leur affichage optimiste par l'état du serveur qui ne les a
//   pas encore. La file rafraîchit tout une fois vidée.
const noPendingWrites = () => pendingWrites() === 0;
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: STALE_MS, gcTime: OFFLINE_CACHE_MAX_AGE_MS, networkMode: "online",
      refetchOnReconnect: noPendingWrites, refetchOnWindowFocus: refetchOnFocusIfOld(noPendingWrites), refetchOnMount: noPendingWrites,
    },
    mutations: { networkMode: "always" },
  },
  // Modification échouée hors ligne sans message à elle : on dit pourquoi.
  mutationCache: new MutationCache({
    onError: (_err, _vars, _ctx, mutation) => {
      if (!mutation.options.onError && !onlineManager.isOnline()) {
        sonnerToast.error("Pas de réseau : modification non enregistrée.", { id: "offline-mutation" });
      }
    },
  }),
});

// React Query v5 se croit en ligne au démarrage et n'écoute ensuite que les
// événements online/offline : une app ouverte sans réseau ne le saurait pas.
if (typeof navigator !== "undefined" && navigator.onLine === false) onlineManager.setOnline(false);
// Le navigateur peut se croire hors ligne à tort (VPN, réveil de veille) :
// on vérifie auprès du serveur et on repasse en ligne s'il répond.
if (typeof window !== "undefined") {
  startConnectivityCheck({
    isOnline: () => onlineManager.isOnline(),
    setOnline: (o) => onlineManager.setOnline(o),
    subscribe: (cb) => onlineManager.subscribe(cb),
    probe: makeProbe(import.meta.env.VITE_SUPABASE_URL),
    onReturn: (cb) => {
      window.addEventListener("focus", cb);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) cb(); });
    },
    setInterval: (cb, ms) => window.setInterval(cb, ms),
  });
}

const offlinePersistence = startOfflinePersistence(queryClient);
startWriteQueue(queryClient);

// Fallback minimal pendant le chargement des chunks
function PageLoader() {
  return (
    <div style={{ minHeight: "100vh", background: "#0E0C0A", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 28, height: 28, border: "2.5px solid rgba(231,211,168,0.2)", borderTopColor: "#FFC933", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Chargement d'une page à l'intérieur d'un layout : le layout (sidebar, barre
// d'onglets) reste affiché.
function InlineLoader() {
  return (
    <div style={{ minHeight: "40vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 24, height: 24, border: "2.5px solid rgba(231,211,168,0.2)", borderTopColor: "#FFC933", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/**
 * Page (feuille de route) : remontée à chaque changement d'URL, comme avant,
 * mais SANS remonter les layouts ni leurs providers (AthleteProvider…).
 * Auparavant toute l'app était remontée à chaque navigation, ce qui relançait
 * tout le chargement des données.
 */
function Page({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Suspense fallback={<InlineLoader />}>
      <Fragment key={pathname}>{children}</Fragment>
    </Suspense>
  );
}

/** Anciennes pages Tests et HYROX : renvoyées dans Progrès, paramètres gardés. */
function ProgresRedirect({ view }: { view: "tests" | "hyrox" }) {
  const { search } = useLocation();
  return <Navigate to={progresRedirect(view, search)} replace />;
}

/** Layout lié à un athlète : remonté seulement quand l'athlète change. */
function AthleteScoped({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const athleteId = pathname.match(/\/athletes\/([^/]+)/)?.[1] ?? "";
  return <Fragment key={athleteId}>{children}</Fragment>;
}

function AppRoutes() {
  return (
        <Routes>
          {/* Pages publiques */}
          <Route path="/login" element={<Page><Login /></Page>} />
          <Route path="/reset-password" element={<Page><ResetPassword /></Page>} />
          {/* Anciens liens d'invitation coach (supprimés, décision 6) : rejoindre un coach = son code. */}
          <Route path="/invite/:token" element={<Navigate to="/login" replace />} />
          <Route path="/coach-invite/:token" element={<Page><Login /></Page>} />
          <Route path="/staff-invite/:token" element={<Page><StaffInviteAccept /></Page>} />
          <Route path="/claim/:token" element={<Page><ClaimAthlete /></Page>} />

          {/* Documents légaux — publics par obligation */}
          <Route path="/confidentialite"  element={<Page><PrivacyPolicy /></Page>} />
          <Route path="/cgu"              element={<Page><Terms /></Page>} />
          <Route path="/mentions-legales" element={<Page><LegalNotice /></Page>} />
          <Route path="/suppression-compte" element={<Page><AccountDeletion /></Page>} />
          {/* Alias anglais : les formulaires partenaires et les robots les attendent souvent */}
          <Route path="/privacy" element={<Navigate to="/confidentialite" replace />} />
          <Route path="/terms"   element={<Navigate to="/cgu" replace />} />
          <Route path="/delete-account" element={<Navigate to="/suppression-compte" replace />} />

          {/* Redirection selon le rôle */}
          <Route path="/" element={<ProtectedRoute><RoleRedirect /></ProtectedRoute>} />

          {/* Vue athlète (layout + sous-routes) */}
          <Route path="/athlete" element={<ProtectedRoute><AthleteApp /></ProtectedRoute>}>
            <Route index element={<Page><TodayPage /></Page>} />
            <Route path="program" element={<Page><ProgramPage /></Page>} />
            <Route path="program/workout/:id" element={<Page><WorkoutDetailPage /></Page>} />
            <Route path="program/activity/:activityId" element={<Page><ActivitySeancePage /></Page>} />
            <Route path="profil" element={<Page><ProfilPage /></Page>} />
            {/* Legacy routes kept for backward compat */}
            <Route path="log" element={<Page><LogSeancePage /></Page>} />
            <Route path="alim" element={<Page><AlimPage /></Page>} />
            <Route path="progres" element={<Page><ProgresPage /></Page>} />
            <Route path="test" element={<ProgresRedirect view="tests" />} />
            <Route path="zones" element={<Page><AthleteZonesPage /></Page>} />
            <Route path="review" element={<Page><WeeklyReviewPage /></Page>} />
            <Route path="montres" element={<Page><AthleteMontresPage /></Page>} />
            <Route path="sante" element={<Page><AthleteSantePage /></Page>} />
            <Route path="cycle-bilan" element={<Page><CycleBilanPage /></Page>} />
            <Route path="hyrox" element={<ProgresRedirect view="hyrox" />} />
            <Route path="specific/:assignmentId" element={<Page><SpecificExecutionPage /></Page>} />
          </Route>

          {/* Espace professionnel (staff) — kiné, ostéo, coach adjoint… */}
          <Route path="/staff" element={<ProtectedRoute><StaffApp /></ProtectedRoute>}>
            <Route index element={<Page><StaffHomePage /></Page>} />
            <Route path="athletes/:athleteId" element={<Page><StaffAthleteArea /></Page>} />
          </Route>

          {/* Vue coach — sidebar + toutes sous-routes */}
          <Route path="/coach" element={<ProtectedRoute><CoachShell /></ProtectedRoute>}>
            {/* Page d'accueil coach */}
            <Route index element={<Page><PhoneOr phone={<CoachPhoneHome />} desktop={<CoachHomePage />} /></Page>} />

            {/* Pages globales */}
            <Route path="reviews"  element={<Page><CoachReviewsPage /></Page>} />
            <Route path="athletes" element={<Page><PhoneOr phone={<CoachPhoneAthletes />} desktop={<AthletesListPage />} /></Page>} />
            <Route path="plus"     element={<Page><PhoneOr phone={<CoachPhonePlus />} desktop={<Navigate to="/coach/settings" replace />} /></Page>} />
            <Route path="library"  element={<Page><PhoneOr phone={<CoachPhoneBanque />} desktop={<LibraryPage />} /></Page>} />
            <Route path="tests"    element={<Page><CoachTestsBankPage /></Page>} />
            <Route path="fiches"   element={<Page><PhoneOr phone={<CoachPhoneFiches />} desktop={<FichesPage />} /></Page>} />
            <Route path="nouveautes" element={<Page><CoachUpdatesPage /></Page>} />
            <Route path="coaches"  element={<Page><CoachesListPage /></Page>} />
            <Route path="roadmap"  element={<Navigate to="/coach" replace />} />
            <Route path="avis"     element={<Page><AthleteFeedbackPage /></Page>} />
            <Route path="settings"     element={<Page><SettingsPage /></Page>} />
{/* Banque séances énergie (sans contexte athlète) */}
            <Route path="energy-library"                  element={<Page><EnergyLibraryPage /></Page>} />
            <Route path="energy-library/new"              element={<Page><EnergySessionEditorPage /></Page>} />
            <Route path="energy-library/:sessionId/edit"  element={<Page><EnergySessionEditorPage /></Page>} />

            {/* Vue par athlète (ContextBar + AthleteProvider) */}
            <Route path="athletes/:athleteId" element={<AthleteScoped><CoachAthleteArea /></AthleteScoped>}>
              <Route index element={<Navigate to="planning" replace />} />
              <Route path="planning"       element={<Page><PhoneOr phone={<CoachPhonePlanning />} desktop={<PlanningPage />} /></Page>} />
              <Route path="programmation"  element={<Page><PhoneOr phone={<CoachPhoneProgrammation />} desktop={<ProgrammationPage />} /></Page>} />
              <Route path="profil-sportif" element={<Page><ProfilAthletePage /></Page>} />
              <Route path="donnees"       element={<Page><DonneesPage /></Page>} />
              <Route path="review"        element={<Page><CoachAthleteReviewPage /></Page>} />
              <Route path="retours"       element={<Page><PhoneOr phone={<CoachPhoneRetours />} desktop={<RetoursPage />} /></Page>} />
              {/* Téléphone : onglet Wellness à part (ordinateur : dans Retours) */}
              <Route path="wellness"      element={<Page><PhoneOr phone={<CoachPhoneWellness />} desktop={<Navigate to="../retours?vue=wellness" replace />} /></Page>} />
              {/* Legacy : Tests vit maintenant dans Profil athlète → Suivi Testing */}
              <Route path="tests"         element={<Page><PhoneOr phone={<CoachPhoneTests />} desktop={<Navigate to="../profil-sportif?view=testing" replace />} /></Page>} />
              <Route path="sante"         element={<Page><PhoneOr phone={<CoachPhoneSante />} desktop={<Navigate to="../donnees" replace />} /></Page>} />
              <Route path="hyrox"         element={<Page><CoachHyroxPage /></Page>} />
              <Route path="fiches"        element={<Page><AthleteFichesPage /></Page>} />
              <Route path="staff"         element={<Page><CoachStaffPage /></Page>} />
              <Route path="athlete-view"  element={<Page><AthleteViewPage /></Page>} />
              <Route path="seance/:activityId" element={<Page><CoachSeancePage /></Page>} />
            </Route>

            {/* Éditeur séances énergie par athlète (hors ContextBar) */}
            <Route path="athletes/:athleteId/energy/new"              element={<Page><EnergySessionEditorPage /></Page>} />
            <Route path="athletes/:athleteId/energy/:sessionId/edit"  element={<Page><EnergySessionEditorPage /></Page>} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<Page><NotFound /></Page>} />
        </Routes>
  );
}

const App = () => (
  <OfflineQueryProvider client={queryClient} persistence={offlinePersistence}>
    <TooltipProvider>
      <Toaster />
      <UpdatePrompt />
      {/* Desktop coach: bottom-right / Mobile athlete: top-center via richColors */}
      <Sonner
        position="bottom-right"
        theme="dark"
        richColors
        toastOptions={{ duration: 3000 }}
      />
      <BrowserRouter>
        <AuthProvider>
          <ClientBuildReporter />
          <ArrivalPreloader />
          <Suspense fallback={<PageLoader />}>
            <AppRoutes />
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </OfflineQueryProvider>
);

export default App;

import { lazy, Suspense, useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth, type RolPermissies } from "@/hooks/useAuth";
import { ProfileProvider } from "@/hooks/useProfile";
import { ActiveMedewerkerProvider } from "@/hooks/useActiveMedewerker";
import { NavBadgesProvider } from "@/hooks/useNavBadges";
import { AppErrorBoundary, RouteErrorBoundary } from "@/components/AppErrorBoundary";
import { Spinner } from "@/components/ui/Spinner";
import { InstallPrompt } from "@/components/InstallPrompt";
import { UpdateMelding } from "@/components/UpdateMelding";
import { SyncProvider } from "@/hooks/useSync";
import { VersionFooter } from "@/components/VersionFooter";
import { ROUTE_ACCESS } from "@/lib/routeAccess";
import { useMonteurStijl } from "@/hooks/useMonteurData";
import { useProfile } from "@/hooks/useProfile";
import { useActiveMedewerker } from "@/hooks/useActiveMedewerker";
import { isMonteurStijl, onthoudenStijlIsMonteur, zetStijlWens } from "@/lib/monteurStijl";
import { Laden } from "@/components/monteur/MonteurUI";
import AccountNietActief from "./pages/monteur/AccountNietActief";

// Critical pages — loaded eagerly
// Index removed: monteur landing now redirects to /planning
import Auth from "./pages/Auth";
import Setup from "./pages/Setup";
import ResetPassword from "./pages/ResetPassword";
import AuthCallback from "./pages/AuthCallback";
import Onboarding from "./pages/Onboarding";
import NotFound from "./pages/NotFound";

// Lazy-loaded pages
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Goedkeuring = lazy(() => import("./pages/Goedkeuring"));
const Rapportage = lazy(() => import("./pages/Rapportage"));
const Projecten = lazy(() => import("./pages/Projecten"));
const Opdrachtgevers = lazy(() => import("./pages/Opdrachtgevers"));
const Planning = lazy(() => import("./pages/Planning"));
const ManagerPlanning = lazy(() => import("./pages/ManagerPlanning"));
const Mededelingen = lazy(() => import("./pages/Mededelingen"));
const Profiel = lazy(() => import("./pages/Profiel"));
const ProjectPlanning = lazy(() => import("./pages/ProjectPlanning"));
const Overuren = lazy(() => import("./pages/Overuren"));
const Medewerkers = lazy(() => import("./pages/Medewerkers"));
const Onderaannemers = lazy(() => import("./pages/Onderaannemers"));
const IntakeRegelBeheer = lazy(() => import("./pages/IntakeRegelBeheer"));
const TarievenBeheer = lazy(() => import("./pages/TarievenBeheer"));
const Financien = lazy(() => import("./pages/Financien"));
const Inkooporders = lazy(() => import("./pages/Inkooporders"));
const MijnOrders = lazy(() => import("./pages/MijnOrders"));
const BedrijfsgegevensBeheer = lazy(() => import("./pages/BedrijfsgegevensBeheer"));
const PlannerKoppeling = lazy(() => import("./pages/PlannerKoppeling"));
const Kandidaten = lazy(() => import("./pages/Kandidaten"));
const ContractAanmaken = lazy(() => import("./pages/ContractAanmaken"));
const ContractOndertekenen = lazy(() => import("./pages/ContractOndertekenen"));
const OnboardingWelkom = lazy(() => import("./pages/OnboardingWelkom"));
const ZiekMelden = lazy(() => import("./pages/ZiekMelden"));
const VerlofAanvragen = lazy(() => import("./pages/VerlofAanvragen"));
const DagbonProef = lazy(() => import("./pages/DagbonProef"));
const Vandaag = lazy(() => import("./pages/monteur/Vandaag"));
const MonteurUren = lazy(() => import("./pages/monteur/MonteurUren"));
const StukwerkDoorgeven = lazy(() => import("./pages/monteur/StukwerkDoorgeven"));
const MijnWeekproductie = lazy(() => import("./pages/monteur/MijnWeekproductie"));
const StukwerkKantoor = lazy(() => import("./pages/StukwerkKantoor"));
const MonteurPlanningMaand = lazy(() => import("./pages/monteur/MonteurPlanningMaand"));
const MonteurBerichten = lazy(() => import("./pages/monteur/MonteurBerichten"));
const MonteurZiekMelden = lazy(() => import("./pages/monteur/MonteurZiekMelden"));
const MonteurVrijAanvragen = lazy(() => import("./pages/monteur/MonteurVrijAanvragen"));
const MonteurOrders = lazy(() => import("./pages/monteur/MonteurOrders"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 3,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30000),
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 1,
    },
  },
});

/** Laadscherm bij het opstarten: donker op toestellen waar de monteursstijl het laatst gold (of nog niets bekend is). */
function LoadingSpinner() {
  if (onthoudenStijlIsMonteur()) return <div className="monteur-dark min-h-screen flex items-center justify-center"><Laden /></div>;
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg-base)" }}>
      <Spinner center={false} />
    </div>
  );
}

function PageLoader() {
  if (typeof document !== "undefined" && document.body.classList.contains("monteur-dark")) {
    return <div className="monteur-dark min-h-screen flex items-center justify-center"><Laden /></div>;
  }
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Spinner center={false} />
    </div>
  );
}

/** Houdt de ondergrond (body, statusbalk, meldingen) in de stijl van het account: donker voor iedereen behalve kantoor. */
function StijlBewaker() {
  const { session, loading, isManager, isUitvoerder } = useAuth();
  useEffect(() => {
    if (loading) { zetStijlWens(onthoudenStijlIsMonteur(), false); return; }
    if (!session) { zetStijlWens(true, false); return; }
    zetStijlWens(isMonteurStijl({ isManager, isUitvoerder }));
  }, [session, loading, isManager, isUitvoerder]);
  return null;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RoleRoute({ children, check }: { children: React.ReactNode; check: (p: RolPermissies) => boolean }) {
  const { permissies, loading, session } = useAuth();
  if (loading) return <LoadingSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (!check(permissies)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { session, loading, permissies } = useAuth();
  if (loading) return null;
  if (session) return <Navigate to={permissies.zietDashboard ? "/dashboard" : "/"} replace />;
  return <>{children}</>;
}

const RB = ({ children }: { children: React.ReactNode }) => (
  <RouteErrorBoundary>{children}</RouteErrorBoundary>
);

const L = ({ children }: { children: React.ReactNode }) => (
  <RB><Suspense fallback={<PageLoader />}>{children}</Suspense></RB>
);



/** Iedereen behalve manager en uitvoerder krijgt het donkere monteurscherm, op elk schermformaat. */
function MonteurOf({ monteur, kantoor }: { monteur: React.ReactNode; kantoor: React.ReactNode }) {
  return <>{useMonteurStijl() ? monteur : kantoor}</>;
}

/**
 * Planning, Vandaag en Uren in de monteursapp.
 * Onboarding-accounts zien "Account nog niet actief"; onderaannemers hebben alleen Planning.
 */
function MonteurTab({ titel, alleenMonteur, children }: { titel: string; alleenMonteur?: boolean; children: React.ReactNode }) {
  const { profile, loading } = useProfile();
  const { isOnderaannemer, loading: ploegLaden } = useActiveMedewerker();
  if (loading || ploegLaden) return <PageLoader />;
  if (profile?.account_status === "onboarding") return <AccountNietActief titel={titel} />;
  if (alleenMonteur && isOnderaannemer) return <Navigate to="/planning" replace />;
  return <>{children}</>;
}

function Start() {
  const { isOnderaannemer, loading } = useActiveMedewerker();
  const monteur = useMonteurStijl();
  if (!monteur) return <Navigate to="/planning" replace />;
  if (loading) return <PageLoader />;
  return <Navigate to={isOnderaannemer ? "/planning" : "/vandaag"} replace />;
}

/** Alle routes; los van de providers zodat de routetest ze met eigen gegevens kan tonen. */
export function AppRoutes() {
  return (
    <Routes>
      {/* Public — eager */}
      <Route path="/login" element={<PublicRoute><RB><Auth /></RB></PublicRoute>} />
      <Route path="/setup" element={<RB><Setup /></RB>} />
      <Route path="/reset-password" element={<RB><ResetPassword /></RB>} />
      <Route path="/auth/callback" element={<RB><AuthCallback /></RB>} />
      <Route path="/onboarding" element={<ProtectedRoute><RB><Onboarding /></RB></ProtectedRoute>} />
      <Route path="/onboarding-welkom" element={<ProtectedRoute><L><OnboardingWelkom /></L></ProtectedRoute>} />

      {/* Index — monteur start page redirects to planning */}
      <Route path="/" element={<ProtectedRoute><Start /></ProtectedRoute>} />

      {/* Lazy routes */}
      <Route path="/planning" element={<RoleRoute check={ROUTE_ACCESS["/planning"]}><L><MonteurOf monteur={<MonteurTab titel="Planning"><MonteurPlanningMaand /></MonteurTab>} kantoor={<Planning />} /></L></RoleRoute>} />
      <Route path="/vandaag" element={<RoleRoute check={ROUTE_ACCESS["/vandaag"]}><L><MonteurOf monteur={<MonteurTab titel="Vandaag" alleenMonteur><Vandaag /></MonteurTab>} kantoor={<Navigate to="/planning" replace />} /></L></RoleRoute>} />
      <Route path="/uren" element={<RoleRoute check={ROUTE_ACCESS["/uren"]}><L><MonteurOf monteur={<MonteurTab titel="Uren" alleenMonteur><MonteurUren /></MonteurTab>} kantoor={<Navigate to="/planning" replace />} /></L></RoleRoute>} />
      <Route path="/stukwerk/:planningId" element={<RoleRoute check={ROUTE_ACCESS["/stukwerk/:planningId"]}><L><StukwerkDoorgeven /></L></RoleRoute>} />
      <Route path="/mijn-weekproductie" element={<RoleRoute check={ROUTE_ACCESS["/mijn-weekproductie"]}><L><MijnWeekproductie /></L></RoleRoute>} />
      <Route path="/stukwerk" element={<RoleRoute check={ROUTE_ACCESS["/stukwerk"]}><L><StukwerkKantoor /></L></RoleRoute>} />
      <Route path="/mededelingen" element={<RoleRoute check={ROUTE_ACCESS["/mededelingen"]}><L><MonteurOf monteur={<MonteurBerichten />} kantoor={<Mededelingen />} /></L></RoleRoute>} />
      <Route path="/profiel" element={<ProtectedRoute><L><Profiel /></L></ProtectedRoute>} />
      <Route path="/mijn-orders" element={<RoleRoute check={ROUTE_ACCESS["/mijn-orders"]}><L><MonteurOf monteur={<MonteurOrders />} kantoor={<MijnOrders />} /></L></RoleRoute>} />
      <Route path="/ziek-melden" element={<ProtectedRoute><L><MonteurOf monteur={<MonteurZiekMelden />} kantoor={<ZiekMelden />} /></L></ProtectedRoute>} />
      <Route path="/verlof-aanvragen" element={<ProtectedRoute><L><MonteurOf monteur={<MonteurVrijAanvragen />} kantoor={<VerlofAanvragen />} /></L></ProtectedRoute>} />

      <Route path="/dashboard" element={<RoleRoute check={ROUTE_ACCESS["/dashboard"]}><L><Dashboard /></L></RoleRoute>} />
      <Route path="/goedkeuring" element={<RoleRoute check={ROUTE_ACCESS["/goedkeuring"]}><L><Goedkeuring /></L></RoleRoute>} />
      <Route path="/overuren" element={<RoleRoute check={ROUTE_ACCESS["/overuren"]}><L><Overuren /></L></RoleRoute>} />
      <Route path="/rapportage" element={<RoleRoute check={ROUTE_ACCESS["/rapportage"]}><L><Rapportage /></L></RoleRoute>} />
      <Route path="/manager-planning" element={<RoleRoute check={ROUTE_ACCESS["/manager-planning"]}><L><ManagerPlanning /></L></RoleRoute>} />
      <Route path="/financien" element={<RoleRoute check={ROUTE_ACCESS["/financien"]}><L><Financien /></L></RoleRoute>} />
      <Route path="/projecten" element={<RoleRoute check={ROUTE_ACCESS["/projecten"]}><L><Projecten /></L></RoleRoute>} />
      <Route path="/projecten/:projectId/planning" element={<RoleRoute check={ROUTE_ACCESS["/projecten/:projectId/planning"]}><L><ProjectPlanning /></L></RoleRoute>} />
      <Route path="/opdrachtgevers" element={<RoleRoute check={ROUTE_ACCESS["/opdrachtgevers"]}><L><Opdrachtgevers /></L></RoleRoute>} />
      <Route path="/medewerkers" element={<RoleRoute check={ROUTE_ACCESS["/medewerkers"]}><L><Medewerkers /></L></RoleRoute>} />
      <Route path="/onderaannemers" element={<RoleRoute check={ROUTE_ACCESS["/onderaannemers"]}><L><Onderaannemers /></L></RoleRoute>} />
      <Route path="/inkooporders" element={<RoleRoute check={ROUTE_ACCESS["/inkooporders"]}><L><Inkooporders /></L></RoleRoute>} />

      <Route path="/beheer/intake-regels" element={<RoleRoute check={ROUTE_ACCESS["/beheer/intake-regels"]}><L><IntakeRegelBeheer /></L></RoleRoute>} />
      <Route path="/beheer/tarieven" element={<RoleRoute check={ROUTE_ACCESS["/beheer/tarieven"]}><L><TarievenBeheer /></L></RoleRoute>} />
      <Route path="/beheer/bedrijf" element={<RoleRoute check={ROUTE_ACCESS["/beheer/bedrijf"]}><L><BedrijfsgegevensBeheer /></L></RoleRoute>} />
      <Route path="/beheer/planner-koppeling" element={<RoleRoute check={ROUTE_ACCESS["/beheer/planner-koppeling"]}><L><PlannerKoppeling /></L></RoleRoute>} />

      <Route path="/kandidaten" element={<RoleRoute check={ROUTE_ACCESS["/kandidaten"]}><L><Kandidaten /></L></RoleRoute>} />
      <Route path="/kandidaten/:kandidaatId/contract" element={<RoleRoute check={ROUTE_ACCESS["/kandidaten/:kandidaatId/contract"]}><L><ContractAanmaken /></L></RoleRoute>} />
      <Route path="/contract/ondertekenen/:token" element={<RB><Suspense fallback={<PageLoader />}><ContractOndertekenen /></Suspense></RB>} />

      <Route path="/proef/dagbon" element={<RoleRoute check={ROUTE_ACCESS["/proef/dagbon"]}><L><DagbonProef /></L></RoleRoute>} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <AppErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <InstallPrompt />
        <UpdateMelding />
        <VersionFooter />
        <BrowserRouter>
          <AuthProvider>
            <ProfileProvider>
            <ActiveMedewerkerProvider>
            <SyncProvider>
            <NavBadgesProvider>
            <StijlBewaker />
            <AppRoutes />
            </NavBadgesProvider>
            </SyncProvider>
            </ActiveMedewerkerProvider>
            </ProfileProvider>
          </AuthProvider>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </AppErrorBoundary>
);

export default App;

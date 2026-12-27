import { lazy, Suspense, useEffect } from "react";
import { Loader2, Clock, XCircle } from "lucide-react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { Analytics } from "@vercel/analytics/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HelmetProvider } from "react-helmet-async";
import { AuthProvider } from "@/contexts/auth";
import { DriverStatusProvider, useDriverStatus } from "@/contexts/driverStatus";
import { AuthGuard } from "@/components/layout/AuthGuard";
import NotFound from "@/pages/not-found";
import { trackPage } from "@/lib/analytics";
import { lazyPage } from "@/lib/lazyPage";
import { withoutSecrets } from "@/lib/privateUrl";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { ErrorBoundary } from "@/components/ErrorBoundary";

// Pages
import Home from "@/pages/home";
import { useTr } from "@/lib/i18n";
const AirportFLL = lazyPage("/airports/fll", () => import("@/pages/airports/fll"));
const AirportMIA = lazyPage("/airports/mia", () => import("@/pages/airports/mia"));
const AirportPBI = lazyPage("/airports/pbi", () => import("@/pages/airports/pbi"));
const Fleet = lazyPage("/fleet", () => import("@/pages/fleet"));
const Book = lazyPage("/book", () => import("@/pages/book"));
const BookingConfirmation = lazy(() => import("@/pages/booking-confirmation"));
const PayPage = lazy(() => import("@/pages/pay"));
const Track = lazy(() => import("@/pages/track"));
const About = lazyPage("/about", () => import("@/pages/about"));
const Services = lazyPage("/services", () => import("@/pages/services"));
const AirportTransfers = lazyPage("/services/airport-transfers", () => import("@/pages/services/airport-transfers"));
const HourlyChauffeur = lazyPage("/services/hourly-chauffeur", () => import("@/pages/services/hourly-chauffeur"));
const Corporate = lazyPage("/services/corporate", () => import("@/pages/services/corporate"));
const Events = lazyPage("/services/events", () => import("@/pages/services/events"));
const Contact = lazyPage("/contact", () => import("@/pages/contact"));
const FAQ = lazyPage("/faq", () => import("@/pages/faq"));
const Terms = lazyPage("/terms", () => import("@/pages/terms"));
const Privacy = lazyPage("/privacy", () => import("@/pages/privacy"));
const Pricing = lazyPage("/pricing", () => import("@/pages/pricing"));

// Auth
const Login = lazy(() => import("@/pages/auth/login"));
const Signup = lazy(() => import("@/pages/auth/signup"));
const ResetPassword = lazy(() => import("@/pages/auth/reset-password"));
const VerifyEmail = lazy(() => import("@/pages/auth/verify-email"));

// Passenger Portal
const PassengerDashboard = lazy(() => import("@/pages/passenger/dashboard"));
const PassengerRides = lazy(() => import("@/pages/passenger/rides"));
const PassengerRideDetail = lazy(() => import("@/pages/passenger/ride-detail"));
const PassengerAddresses = lazy(() => import("@/pages/passenger/addresses"));
const PassengerProfile = lazy(() => import("@/pages/passenger/profile"));
const PassengerSupport = lazy(() => import("@/pages/passenger/support"));
const PassengerReports = lazy(() => import("@/pages/passenger/reports"));

// Driver Portal
const DriverOnboarding = lazyPage("/driver/onboarding", () => import("@/pages/driver/onboarding"));
const DriverDashboard = lazy(() => import("@/pages/driver/dashboard"));
const DriverHistory = lazy(() => import("@/pages/driver/history"));
const DriverEarnings = lazy(() => import("@/pages/driver/earnings"));
const DriverStats = lazy(() => import("@/pages/driver/stats"));
const DriverProfile = lazy(() => import("@/pages/driver/profile"));
const DriverPayout = lazy(() => import("@/pages/driver/payout"));
const DriverAgreement = lazyPage("/driver-agreement", () => import("@/pages/driver-agreement"));
const DriverApp = lazyPage("/driver-app", () => import("@/pages/driver-app"));
const DriverDocuments = lazy(() => import("@/pages/driver/documents"));
const DriverVehicles = lazy(() => import("@/pages/driver/vehicles"));

// Corporate Portal
const CorporateDashboard = lazy(() => import("@/pages/corporate/dashboard"));
const CorporateBook = lazy(() => import("@/pages/corporate/book"));
const CorporateBookings = lazy(() => import("@/pages/corporate/bookings"));
const CorporateBookingDetail = lazy(() => import("@/pages/corporate/booking-detail"));
const CorporateProfile = lazy(() => import("@/pages/corporate/profile"));

// Admin Portal
const AdminDashboard = lazy(() => import("@/pages/admin"));
const AdminBookings = lazy(() => import("@/pages/admin/bookings"));
const AdminPassengers = lazy(() => import("@/pages/admin/passengers"));
const AdminDrivers = lazy(() => import("@/pages/admin/drivers"));
const AdminFleet = lazy(() => import("@/pages/admin/fleet"));
const AdminDispatch = lazy(() => import("@/pages/admin/dispatch"));
const AdminDriverApp = lazy(() => import("@/pages/admin/driver-app"));
const AdminPricing = lazy(() => import("@/pages/admin/pricing"));
const AdminPromos = lazy(() => import("@/pages/admin/promos"));
const AdminLeads = lazy(() => import("@/pages/admin/leads"));
const AdminExtras = lazy(() => import("@/pages/admin/extras"));
const AdminAffiliates = lazy(() => import("@/pages/admin/affiliates"));
const AdminCorporateAccounts = lazy(() => import("@/pages/admin/corporate-accounts"));
const AdminSupport = lazy(() => import("@/pages/admin/support"));
const AdminReports = lazy(() => import("@/pages/admin/reports"));
const AdminSettings = lazy(() => import("@/pages/admin/settings"));
const AdminPayouts = lazy(() => import("@/pages/admin/payouts"));
const AdminGeoZones = lazy(() => import("@/pages/admin/geo-zones"));

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

/** Keeps the menu on screen while the next page's code arrives. */
function PageSlot({ children }: { children: React.ReactNode }) {
  const tr = useTr();
  return <Suspense fallback={<div role="status" className="min-h-screen grid place-items-center">{tr("Loading…")}</div>}>{children}</Suspense>;
}

function PageViews() {
  const [path] = useLocation();
  useEffect(() => trackPage(path), [path]);
  return null;
}

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-foreground flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 pt-24"><PageSlot>{children}</PageSlot></main>
      <Footer />
    </div>
  );
}

function PortalWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-black text-foreground font-sans">
      <Navbar />
      <main className="pt-20"><PageSlot>{children}</PageSlot></main>
    </div>
  );
}

function AdminRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <PortalWrapper>
      <AuthGuard requiredRole="admin">
        <Component />
      </AuthGuard>
    </PortalWrapper>
  );
}

function DriverApprovalGate({ children }: { children: React.ReactNode }) {
  const tr = useTr();
  const { driverRecord, isLoading } = useDriverStatus();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (driverRecord?.approvalStatus === "rejected") {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <div className="w-14 h-14 border border-red-900/30 bg-red-900/10 flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-7 h-7 text-red-500" />
          </div>
          <h2 className="text-2xl font-serif text-white mb-3">{tr("Application Not Approved")}</h2>
          <p className="text-gray-400 text-sm leading-relaxed mb-4">
            {tr("We reviewed your application but were unable to approve it at this time.")}
          </p>
          {driverRecord.rejectionReason && (
            <div className="bg-red-900/10 border border-red-900/30 p-4 text-left mb-6">
              <p className="text-xs uppercase tracking-widest text-red-500 mb-1">{tr("Reason")}</p>
              <p className="text-sm text-gray-300">{tr(driverRecord.rejectionReason)}</p>
            </div>
          )}
          <p className="text-xs text-gray-400">{tr("Contact support@royalmidnight.com for assistance.")}</p>
        </div>
      </div>
    );
  }

  if (!driverRecord || driverRecord.approvalStatus === "pending") {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <div className="w-14 h-14 border border-primary/30 bg-primary/10 flex items-center justify-center mx-auto mb-6">
            <Clock className="w-7 h-7 text-primary" />
          </div>
          <h2 className="text-2xl font-serif text-white mb-3">{tr("Application Under Review")}</h2>
          <p className="text-gray-400 text-sm leading-relaxed mb-6">
            {tr("Your application is being reviewed by our fleet team. This typically takes 1–2 business days.")}
          </p>
          <div className="bg-primary/5 border border-primary/20 p-4 mb-6 text-left">
            <p className="text-xs uppercase tracking-widest text-primary mb-1">{tr("Billing & Payment")}</p>
            <p className="text-sm text-gray-400 leading-relaxed">
              {tr("Once approved, you will receive an email with instructions for setting up your payment and billing information.")}
            </p>
          </div>
          <p className="text-xs text-gray-400">{tr("Questions? Contact support@royalmidnight.com")}</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function DriverRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <PortalWrapper>
      <AuthGuard requiredRole="driver">
        <DriverApprovalGate>
          <Component />
        </DriverApprovalGate>
      </AuthGuard>
    </PortalWrapper>
  );
}

function CorporateRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <PortalWrapper>
      <AuthGuard requiredRole="corporate">
        <Component />
      </AuthGuard>
    </PortalWrapper>
  );
}

function PassengerRoute({ component: Component }: { component: React.ComponentType }) {
  return (
    <PortalWrapper>
      <AuthGuard requiredRole="passenger">
        <Component />
      </AuthGuard>
    </PortalWrapper>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/auth/verify-email"><PortalWrapper><VerifyEmail /></PortalWrapper></Route>
      {/* Auth (no footer, minimal layout) */}
      <Route path="/auth/login">
        <PortalWrapper><Login /></PortalWrapper>
      </Route>
      <Route path="/auth/signup">
        <PortalWrapper><Signup /></PortalWrapper>
      </Route>
      <Route path="/auth/reset-password">
        <PortalWrapper><ResetPassword /></PortalWrapper>
      </Route>

      {/* Passenger Portal */}
      <Route path="/passenger/dashboard">
        <PassengerRoute component={PassengerDashboard} />
      </Route>
      <Route path="/passenger/rides/:id">
        <PassengerRoute component={PassengerRideDetail} />
      </Route>
      <Route path="/passenger/rides">
        <PassengerRoute component={PassengerRides} />
      </Route>
      <Route path="/passenger/addresses">
        <PassengerRoute component={PassengerAddresses} />
      </Route>
      <Route path="/passenger/profile">
        <PassengerRoute component={PassengerProfile} />
      </Route>
      <Route path="/passenger/support">
        <PassengerRoute component={PassengerSupport} />
      </Route>
      <Route path="/passenger/reports">
        <PassengerRoute component={PassengerReports} />
      </Route>

      {/* Corporate Portal */}
      <Route path="/corporate/book">
        <CorporateRoute component={CorporateBook} />
      </Route>
      <Route path="/corporate/bookings">
        <CorporateRoute component={CorporateBookings} />
      </Route>
      <Route path="/corporate/bookings/:id">
        <CorporateRoute component={CorporateBookingDetail} />
      </Route>
      <Route path="/corporate/profile">
        <CorporateRoute component={CorporateProfile} />
      </Route>
      <Route path="/corporate/dashboard">
        <CorporateRoute component={CorporateDashboard} />
      </Route>
      <Route path="/corporate">
        <CorporateRoute component={CorporateDashboard} />
      </Route>

      {/* Driver Portal */}
      <Route path="/driver/onboarding">
        <PortalWrapper><DriverOnboarding /></PortalWrapper>
      </Route>
      <Route path="/driver/earnings">
        <DriverRoute component={DriverEarnings} />
      </Route>
      <Route path="/driver/history">
        <DriverRoute component={DriverHistory} />
      </Route>
      <Route path="/driver/profile">
        <DriverRoute component={DriverProfile} />
      </Route>
      <Route path="/driver/payout">
        <DriverRoute component={DriverPayout} />
      </Route>
      <Route path="/driver/stats">
        <DriverRoute component={DriverStats} />
      </Route>
      <Route path="/driver/documents">
        <DriverRoute component={DriverDocuments} />
      </Route>
      <Route path="/driver/vehicles">
        <DriverRoute component={DriverVehicles} />
      </Route>
      <Route path="/driver/dashboard">
        <DriverRoute component={DriverDashboard} />
      </Route>
      <Route path="/driver">
        <DriverRoute component={DriverDashboard} />
      </Route>

      {/* Admin Portal */}
      <Route path="/admin/bookings">
        <AdminRoute component={AdminBookings} />
      </Route>
      <Route path="/admin/passengers">
        <AdminRoute component={AdminPassengers} />
      </Route>
      <Route path="/admin/drivers">
        <AdminRoute component={AdminDrivers} />
      </Route>
      <Route path="/admin/fleet">
        <AdminRoute component={AdminFleet} />
      </Route>
      <Route path="/admin/dispatch">
        <AdminRoute component={AdminDispatch} />
      </Route>
      <Route path="/admin/driver-app">
        <AdminRoute component={AdminDriverApp} />
      </Route>
      <Route path="/admin/pricing">
        <AdminRoute component={AdminPricing} />
      </Route>
      <Route path="/admin/promos">
        <AdminRoute component={AdminPromos} />
      </Route>
      <Route path="/admin/leads">
        <AdminRoute component={AdminLeads} />
      </Route>
      <Route path="/admin/extras">
        <AdminRoute component={AdminExtras} />
      </Route>
      <Route path="/admin/affiliates">
        <AdminRoute component={AdminAffiliates} />
      </Route>
      <Route path="/admin/corporate-accounts">
        <AdminRoute component={AdminCorporateAccounts} />
      </Route>
      <Route path="/admin/support">
        <AdminRoute component={AdminSupport} />
      </Route>
      <Route path="/admin/reports">
        <AdminRoute component={AdminReports} />
      </Route>
      <Route path="/admin/settings">
        <AdminRoute component={AdminSettings} />
      </Route>
      <Route path="/admin/payouts">
        <AdminRoute component={AdminPayouts} />
      </Route>
      <Route path="/admin/geo-zones">
        <AdminRoute component={AdminGeoZones} />
      </Route>
      <Route path="/admin">
        <AdminRoute component={AdminDashboard} />
      </Route>

      {/* Public Marketing + Booking */}
      <Route path="/">
        <Layout><Home /></Layout>
      </Route>
      <Route path="/about">
        <Layout><About /></Layout>
      </Route>
      <Route path="/services/airport-transfers">
        <Layout><AirportTransfers /></Layout>
      </Route>
      <Route path="/services/hourly-chauffeur">
        <Layout><HourlyChauffeur /></Layout>
      </Route>
      <Route path="/services/corporate">
        <Layout><Corporate /></Layout>
      </Route>
      <Route path="/services/events">
        <Layout><Events /></Layout>
      </Route>
      <Route path="/services">
        <Layout><Services /></Layout>
      </Route>
      <Route path="/airports/fll">
        <Layout><AirportFLL /></Layout>
      </Route>
      <Route path="/airports/mia">
        <Layout><AirportMIA /></Layout>
      </Route>
      <Route path="/airports/pbi">
        <Layout><AirportPBI /></Layout>
      </Route>
      <Route path="/fleet">
        <Layout><Fleet /></Layout>
      </Route>
      <Route path="/contact">
        <Layout><Contact /></Layout>
      </Route>
      <Route path="/faq">
        <Layout><FAQ /></Layout>
      </Route>
      <Route path="/terms">
        <Layout><Terms /></Layout>
      </Route>
      {/* Public: a chauffeur must be able to read it before signing up, and to
          re-read it afterwards from the footer. */}
      <Route path="/driver-agreement">
        <Layout><DriverAgreement /></Layout>
      </Route>
      {/* Public: chauffeurs open it on their phone to download the Android app. */}
      <Route path="/driver-app">
        <Layout><DriverApp /></Layout>
      </Route>
      <Route path="/privacy">
        <Layout><Privacy /></Layout>
      </Route>
      <Route path="/pricing">
        <Layout><Pricing /></Layout>
      </Route>
      <Route path="/book">
        <Layout><Book /></Layout>
      </Route>
      {/* Addressed by the booking's tracking token, never its id — see CN-005. */}
      {/* Payment link for an unpaid web checkout (sent from Checkout Leads). */}
      <Route path="/pay/:token">
        <Layout><PayPage /></Layout>
      </Route>
      <Route path="/booking-confirmation/:token">
        <Layout><BookingConfirmation /></Layout>
      </Route>
      <Route path="/track/:token">
        <Layout><Track /></Layout>
      </Route>

      <Route>
        <Layout><NotFound /></Layout>
      </Route>
    </Switch>
  );
}

interface AppProps {
  ssrPath?: string;
}

function App({ ssrPath }: AppProps = {}) {
  return (
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <DriverStatusProvider>
            <TooltipProvider>
              <ErrorBoundary>
                <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")} ssrPath={ssrPath}>
                  <PageViews />
                  <Router />
                </WouterRouter>
              </ErrorBoundary>
              <Toaster />
              <Analytics
                // Some links carry a secret token; keep it out of analytics.
                beforeSend={(event) => ({
                  ...event,
                  url: withoutSecrets(event.url),
                })}
              />
            </TooltipProvider>
          </DriverStatusProvider>
        </AuthProvider>
      </QueryClientProvider>
    </HelmetProvider>
  );
}

export default App;

import React, { useState, useEffect, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { OfficialPrintLetterhead } from './components/common/Logos';
import { OfflineSyncBanner } from './components/common/OfflineSyncBanner';
import { PwaInstallBanner } from './components/common/PwaInstallBanner';
import { PwaUpdateBanner } from './components/common/PwaUpdateBanner';
import { RoleSwitcher } from './components/common/RoleSwitcher';
import { ScrollProgressBar, KineticGlowCursor } from './components/common/MotionPrimitives';
import { PublicPortal } from './components/public/PublicPortal';
import { ProjectDetailModal } from './components/public/ProjectDetailModal';
import { SignUpPage } from './components/auth/SignUpPage';
import { SignInPage } from './components/auth/SignInPage';
import { ForgotPasswordPage } from './components/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './components/auth/ResetPasswordPage';
import { AccessPendingPage } from './components/auth/AccessPendingPage';
import { HCDActivity } from './types';

const LgaDashboard = lazy(() =>
  import('./components/lga/LgaDashboard').then((m) => ({ default: m.LgaDashboard }))
);
const ExecutivePanel = lazy(() =>
  import('./components/executive/ExecutivePanel').then((m) => ({ default: m.ExecutivePanel }))
);
const AccessRequestsPanel = lazy(() =>
  import('./components/executive/AccessRequestsPanel').then((m) => ({
    default: m.AccessRequestsPanel,
  }))
);
const ReportingWizardModal = lazy(() =>
  import('./components/lga/ReportingWizardModal').then((m) => ({
    default: m.ReportingWizardModal,
  }))
);
const ActivityDraftEditorModal = lazy(() =>
  import('./components/lga/ActivityDraftEditorModal').then((m) => ({
    default: m.ActivityDraftEditorModal,
  }))
);
const ReportExportModal = lazy(() =>
  import('./components/executive/ReportExportModal').then((m) => ({
    default: m.ReportExportModal,
  }))
);
const LgaReportExportCentre = lazy(() =>
  import('./components/reports/LgaReportExportCentre').then((m) => ({
    default: m.LgaReportExportCentre,
  }))
);
const PillarDetailPage = lazy(() =>
  import('./components/pillars/PillarDetailPage').then((m) => ({
    default: m.PillarDetailPage,
  }))
);

type TabType = 'public' | 'lga' | 'executive' | 'ptr' | 'requests' | 'targets' | 'state-activities';

const parsePillarRoute = (route: string): string | null => {
  const match = /^\/public\/pillars\/([^/]+)$/.exec(route);
  return match ? decodeURIComponent(match[1]) : null;
};

const KNOWN_ROUTES = new Set([
  '/',
  '/sign-up',
  '/sign-in',
  '/forgot-password',
  '/reset-password',
  '/access-pending',
  '/lga',
  '/executive',
  '/executive/requests',
  '/executive/targets',
  '/executive/state-activities',
  '/reports',
]);

const PROTECTED_ROUTES = new Set([
  '/lga',
  '/executive',
  '/executive/requests',
  '/executive/targets',
  '/executive/state-activities',
]);

const resolveInitialRoute = (): string => {
  if (typeof window === 'undefined') return '/';
  const rawPath = window.location.pathname || '/';
  const path = rawPath.length > 1 && rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
  const hash = window.location.hash || '';
  const search = window.location.search || '';

  // Supabase password recovery link detection (including expired token redirects)
  if (
    hash.includes('type=recovery') ||
    search.includes('type=recovery') ||
    (hash.includes('error=') && (hash.includes('otp_expired') || hash.includes('recovery')))
  ) {
    return '/reset-password';
  }

  return path || '/';
};

const getQueryParam = (name: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
};

function AppContent() {
  const { currentUser, authLoading, switchLga, isPasswordRecovery } = useAuth();
  const { activities } = useData();

  const [currentRoute, setCurrentRoute] = useState<string>(resolveInitialRoute);
  const [currentTab, setCurrentTab] = useState<TabType>(() => {
    const init = resolveInitialRoute();
    if (init === '/lga') return 'lga';
    if (init === '/executive') return 'executive';
    if (init === '/executive/requests') return 'requests';
    if (init === '/executive/targets') return 'targets';
    if (init === '/executive/state-activities') return 'state-activities';
    return 'public';
  });

  const [isRoleSwitcherOpen, setIsRoleSwitcherOpen] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [isReportExportOpen, setIsReportExportOpen] = useState(false);
  const [inspectedActivity, setInspectedActivity] = useState<HCDActivity | null>(null);
  const [deepLinkActivityId, setDeepLinkActivityId] = useState<string | null>(() => getQueryParam('activity'));
  const [deepLinkStateActivityId, setDeepLinkStateActivityId] = useState<string | null>(() =>
    getQueryParam('state-activity')
  );
  const [editingDraftActivityId, setEditingDraftActivityId] = useState<string | null>(null);
  const [editingDraftSection, setEditingDraftSection] = useState<'evidence' | undefined>(undefined);
  const [focusedPublicLgaId, setFocusedPublicLgaId] = useState<string | null>(null);
  const [publicSearchQuery, setPublicSearchQuery] = useState<string>('');
  const [persistedPortalFilters, setPersistedPortalFilters] = useState<{
    selectedPillar: string;
    districtFilter: string;
    selectedLgaId: string | null;
    spotlightPillarCode: string;
  }>({
    selectedPillar: 'all',
    districtFilter: 'all',
    selectedLgaId: null,
    spotlightPillarCode: 'education',
  });

  const editingDraftActivity = editingDraftActivityId
    ? activities.find((a) => a.id === editingDraftActivityId) || null
    : null;

  // Resolve ?activity=<id> deep links as soon as dataset is hydrated
  useEffect(() => {
    if (!deepLinkActivityId || activities.length === 0) return;
    const match = activities.find((a) => a.id === deepLinkActivityId);
    if (match) {
      setInspectedActivity(match);
      setDeepLinkActivityId(null);
    }
  }, [deepLinkActivityId, activities]);

  // Sync route on popstate (browser back/forward navigation)
  useEffect(() => {
    const handlePopState = () => {
      const nextRoute = resolveInitialRoute();
      setCurrentRoute(nextRoute);
      if (nextRoute === '/lga') setCurrentTab('lga');
      else if (nextRoute === '/executive') setCurrentTab('executive');
      else if (nextRoute === '/executive/requests') setCurrentTab('requests');
      else if (nextRoute === '/executive/targets') setCurrentTab('targets');
      else if (nextRoute === '/executive/state-activities') setCurrentTab('state-activities');
      else if (nextRoute === '/') setCurrentTab('public');
      setDeepLinkActivityId(getQueryParam('activity'));
      setDeepLinkStateActivityId(getQueryParam('state-activity'));
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // When password recovery flow is active, navigate to /reset-password
  useEffect(() => {
    if (isPasswordRecovery && currentRoute !== '/reset-password') {
      handleNavigate('/reset-password');
    }
  }, [isPasswordRecovery, currentRoute]);

  const handleNavigate = (route: string, scrollAnchorId?: string) => {
    if (typeof window !== 'undefined' && window.location.pathname !== route) {
      window.history.pushState({}, '', route);
    }
    setCurrentRoute(route);

    if (route === '/' || parsePillarRoute(route)) setCurrentTab('public');
    else if (route === '/lga') setCurrentTab('lga');
    else if (route === '/executive') setCurrentTab('executive');
    else if (route === '/executive/requests') setCurrentTab('requests');
    else if (route === '/executive/targets') setCurrentTab('targets');
    else if (route === '/executive/state-activities') setCurrentTab('state-activities');
    else if (route === '/reports') setCurrentTab('public');

    if (scrollAnchorId) {
      setTimeout(() => {
        const el = document.getElementById(scrollAnchorId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleTabChange = (tab: TabType) => {
    setCurrentTab(tab);
    if (tab === 'public') handleNavigate('/');
    else if (tab === 'lga') handleNavigate('/lga');
    else if (tab === 'executive') handleNavigate('/executive');
    else if (tab === 'ptr') handleNavigate('/executive');
    else if (tab === 'requests') handleNavigate('/executive/requests');
    else if (tab === 'targets') handleNavigate('/executive/targets');
    else if (tab === 'state-activities') handleNavigate('/executive/state-activities');
  };

  const handleHeaderSelectLga = (lgaId: string | null) => {
    setPersistedPortalFilters((prev) => ({
      ...prev,
      selectedLgaId: lgaId,
      districtFilter: lgaId ? 'all' : prev.districtFilter,
    }));

    const isPrivilegedLgaWorkerOnDesk =
      currentUser.isAuthenticated &&
      currentUser.isPrivileged &&
      currentUser.role === 'lga_admin' &&
      (currentRoute === '/lga' || currentTab === 'lga');

    const isInteractiveFilteredRoute =
      currentRoute === '/' ||
      currentRoute === '/reports' ||
      parsePillarRoute(currentRoute) !== null ||
      currentRoute.startsWith('/executive') ||
      (currentRoute === '/lga' && currentUser.role === 'state_admin');

    if (
      (isPrivilegedLgaWorkerOnDesk && lgaId && lgaId !== currentUser.assignedLgaId) ||
      !isInteractiveFilteredRoute
    ) {
      handleNavigate('/');
    }
  };

  const handleNavigateToLga = (lgaId: string) => {
    setPersistedPortalFilters((prev) => ({
      ...prev,
      selectedLgaId: lgaId,
      districtFilter: 'all',
    }));
    if (currentUser.isAuthenticated && currentUser.isPrivileged) {
      switchLga(lgaId);
      handleTabChange('lga');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      // Logged-out visitor navigates to public portal and locks the Geospatial Impact Map onto this LGA
      setFocusedPublicLgaId(lgaId);
      if (currentRoute !== '/' || currentTab !== 'public') {
        if (typeof window !== 'undefined' && window.location.pathname !== '/') {
          window.history.pushState({}, '', '/');
        }
        setCurrentRoute('/');
        setCurrentTab('public');
      }
    }
  };

  const handleCloseActivityModal = () => {
    setInspectedActivity(null);
    if (typeof window !== 'undefined' && window.location.search.includes('activity=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('activity');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  };

  // Determine which page content to render based on route and auth guards
  const renderMainContent = () => {
    // 1. Standalone Authentication & Recovery Routes
    if (currentRoute === '/sign-up') {
      return <SignUpPage onNavigate={handleNavigate} />;
    }

    if (currentRoute === '/sign-in') {
      return <SignInPage onNavigate={handleNavigate} />;
    }

    if (currentRoute === '/forgot-password') {
      return <ForgotPasswordPage onNavigate={handleNavigate} />;
    }

    if (currentRoute === '/reset-password') {
      return <ResetPasswordPage onNavigate={handleNavigate} />;
    }

    if (currentRoute === '/access-pending') {
      return <AccessPendingPage onNavigate={handleNavigate} />;
    }

    // 1B. Dedicated Reports & Export Portal Route
    if (currentRoute === '/reports') {
      return (
        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-dashboard-y">
          <LgaReportExportCentre
            isPageMode
            defaultLgaId={
              currentUser.role === 'lga_admin'
                ? currentUser.assignedLgaId
                : persistedPortalFilters.selectedLgaId || undefined
            }
            onClose={() => handleNavigate('/')}
          />
        </div>
      );
    }

    // 1C. Dedicated Pillar Intelligence Dashboard Route (/public/pillars/:pillarId)
    const pillarRouteId = parsePillarRoute(currentRoute);
    if (pillarRouteId !== null) {
      return (
        <PillarDetailPage
          pillarId={pillarRouteId}
          onBackToSixPillars={() => handleNavigate('/', 'pillars-section')}
          onSelectPillarRoute={(nextPillarId) =>
            handleNavigate(`/public/pillars/${encodeURIComponent(nextPillarId)}`)
          }
          onViewActivity={(act) => setInspectedActivity(act)}
          externalLgaId={persistedPortalFilters.selectedLgaId}
          onExternalLgaChange={handleHeaderSelectLga}
        />
      );
    }

    // Wait for session hydration before rendering protected routes (prevents SignInPage flash on reload)
    if (authLoading && (PROTECTED_ROUTES.has(currentRoute) || currentTab !== 'public')) {
      return (
        <div className="max-w-3xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-16">
          <div className="bg-white rounded-2xl border border-[#E3E6DF] p-10 text-center space-y-3 shadow-xs">
            <div className="w-8 h-8 border-2 border-[#0E6B4D] border-t-transparent rounded-full animate-spin mx-auto" />
            <h2 className="text-sm font-bold text-slate-900">Verifying Administrative Session</h2>
            <p className="text-xs text-slate-500">
              Checking Akwa Ibom State HCD workspace credentials and permissions…
            </p>
          </div>
        </div>
      );
    }

    // 2. Privileged Access Requests Interface (State Executive only)
    if (currentRoute === '/executive/requests' || currentTab === 'requests') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin') {
        return (
          <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-dashboard-y animate-in fade-in duration-200">
            <AccessRequestsPanel />
          </div>
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 3. Privileged LGA Desk Workspace (LGA Admin or State Executive only)
    if (currentRoute === '/lga' || currentTab === 'lga') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && (currentUser.role === 'lga_admin' || currentUser.role === 'state_admin')) {
        return (
          <LgaDashboard
            onOpenCreateWizard={() => setIsWizardOpen(true)}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
            onViewActivity={(act) => setInspectedActivity(act)}
            externalSelectedLgaId={persistedPortalFilters.selectedLgaId}
            onExternalLgaChange={handleHeaderSelectLga}
          />
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 4. Privileged State Executive Panel (State Admin only)
    if (currentRoute === '/executive' || currentTab === 'executive') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin') {
        return (
          <ExecutivePanel
            onOpenReportExport={() => setIsReportExportOpen(true)}
            onViewActivity={(act) => setInspectedActivity(act)}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
            selectedLgaFilter={persistedPortalFilters.selectedLgaId}
            onChangeSelectedLgaFilter={handleHeaderSelectLga}
          />
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 5. Privileged PTR Sub-Tab (State Admin only)
    if (currentTab === 'ptr') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin') {
        return (
          <ExecutivePanel
            initialTab="ptr"
            onOpenReportExport={() => setIsReportExportOpen(true)}
            onViewActivity={(act) => setInspectedActivity(act)}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
            selectedLgaFilter={persistedPortalFilters.selectedLgaId}
            onChangeSelectedLgaFilter={handleHeaderSelectLga}
          />
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 5.5 Privileged Target Management Interface (State Admin only)
    if (currentRoute === '/executive/targets' || currentTab === 'targets') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin') {
        return (
          <ExecutivePanel
            initialTab="targets"
            onOpenReportExport={() => setIsReportExportOpen(true)}
            onViewActivity={(act) => setInspectedActivity(act)}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
            selectedLgaFilter={persistedPortalFilters.selectedLgaId}
            onChangeSelectedLgaFilter={handleHeaderSelectLga}
          />
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 5.6 Dedicated State-Level Activities Reporting Module (State Admin only)
    if (currentRoute === '/executive/state-activities' || currentTab === 'state-activities') {
      if (currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin') {
        return (
          <ExecutivePanel
            initialTab="state-activities"
            onOpenReportExport={() => setIsReportExportOpen(true)}
            onViewActivity={(act) => setInspectedActivity(act)}
            onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
            selectedLgaFilter={persistedPortalFilters.selectedLgaId}
            onChangeSelectedLgaFilter={handleHeaderSelectLga}
          />
        );
      }
      if (currentUser.isAuthenticated && !currentUser.isPrivileged) {
        return <AccessPendingPage onNavigate={handleNavigate} />;
      }
      return <SignInPage onNavigate={handleNavigate} />;
    }

    // 5.7 Unknown Path / Clean 404 Recovery View
    if (!KNOWN_ROUTES.has(currentRoute)) {
      return (
        <div className="max-w-2xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-16">
          <div className="bg-white rounded-2xl border border-[#E3E6DF] p-8 sm:p-10 text-center space-y-4 shadow-sm">
            <span className="inline-block text-xs font-mono font-bold uppercase tracking-wider text-[#B45309] bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg">
              Page Not Found · 404
            </span>
            <h1 className="font-display text-2xl font-bold text-slate-950">
              Requested Portal Route Unavailable
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              The address <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{currentRoute}</span> does not match an active AKS-HCD portal module.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleNavigate('/')}
                className="px-5 py-2.5 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Return to Public Portal
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('/reports')}
                className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                Open Reports Centre
              </button>
            </div>
          </div>
        </div>
      );
    }

    // 6. Public Transparency Portal (Default for '/' and logged-out visitors)
    // The / route must ALWAYS open the public transparency portal for logged-out visitors.
    // Do not force registration or login!
    return (
      <PublicPortal
        activities={activities}
        onViewActivity={(act) => setInspectedActivity(act)}
        onOpenReportExport={() => setIsReportExportOpen(true)}
        onNavigateToLga={handleNavigateToLga}
        onOpenPillarDashboard={(pillarId) =>
          handleNavigate(`/public/pillars/${encodeURIComponent(pillarId)}`)
        }
        persistedFilters={persistedPortalFilters}
        onPersistedFiltersChange={setPersistedPortalFilters}
        externalSelectedLgaId={focusedPublicLgaId}
        onClearExternalLga={() => setFocusedPublicLgaId(null)}
        externalSearchQuery={publicSearchQuery}
        onExternalSearchQueryChange={setPublicSearchQuery}
        externalStateActivityId={deepLinkStateActivityId}
        onClearExternalStateActivity={() => {
          setDeepLinkStateActivityId(null);
          if (typeof window !== 'undefined' && window.location.search.includes('state-activity=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('state-activity');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
        }}
      />
    );
  };

  return (
    <div className="min-h-screen bg-[#FAF9F5] flex flex-col font-sans text-slate-800">
      {/* WCAG Skip Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#0E6B4D] focus:text-white focus:text-xs focus:font-bold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Kinetic viewport scroll-progress hairline */}
      <ScrollProgressBar />

      {/* PWA Update & Home screen installation prompts */}
      <PwaUpdateBanner />
      <PwaInstallBanner />

      {/* Offline sync detection bar */}
      <OfflineSyncBanner />

      {/* Top Bar Header adhering to 3-zone contract */}
      <Header
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        currentRoute={currentRoute}
        onNavigate={handleNavigate}
        onOpenRoleSwitcher={() => setIsRoleSwitcherOpen(true)}
        onOpenCreateWizard={() => setIsWizardOpen(true)}
        onOpenReportExport={() => setIsReportExportOpen(true)}
        publicSearchQuery={publicSearchQuery}
        onPublicSearchChange={setPublicSearchQuery}
        onSelectSearchActivity={(act) => setInspectedActivity(act)}
        onSelectSearchLga={handleNavigateToLga}
        onJumpToPublicRegistry={() => {
          const el = document.getElementById('registry-section');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
        selectedHeaderLgaId={persistedPortalFilters.selectedLgaId}
        onSelectHeaderLga={handleHeaderSelectLga}
      />

      {/* Global Official Print Letterhead (visible when printing main pages) */}
      {!inspectedActivity && !isReportExportOpen && <OfficialPrintLetterhead />}

      {/* Main Content Body */}
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Suspense
          fallback={
            <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-dashboard-y">
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-600 font-semibold">
                Loading AKS-HCD Workspace...
              </div>
            </div>
          }
        >
          {renderMainContent()}
        </Suspense>
      </main>

      {/* Official Government Footer */}
      <Footer onSelectLga={handleNavigateToLga} onNavigate={handleNavigate} />

      {/* Floating Modals */}
      <RoleSwitcher
        isOpen={isRoleSwitcherOpen}
        onClose={() => setIsRoleSwitcherOpen(false)}
        onNavigate={handleNavigate}
      />

      <Suspense fallback={null}>
        {isWizardOpen && (
          <ReportingWizardModal
            isOpen={isWizardOpen}
            onClose={() => setIsWizardOpen(false)}
            onSuccess={() => {
              if (currentTab !== 'lga') handleTabChange('lga');
            }}
          />
        )}

        {isReportExportOpen && (
          <ReportExportModal
            isOpen={isReportExportOpen}
            defaultLgaId={
              currentUser.role === 'lga_admin'
                ? currentUser.assignedLgaId
                : persistedPortalFilters.selectedLgaId || undefined
            }
            onClose={() => setIsReportExportOpen(false)}
          />
        )}

        {Boolean(editingDraftActivity) && (
          <ActivityDraftEditorModal
            activity={editingDraftActivity}
            isOpen={Boolean(editingDraftActivity)}
            initialSection={editingDraftSection}
            onClose={() => {
              setEditingDraftActivityId(null);
              setEditingDraftSection(undefined);
            }}
          />
        )}
      </Suspense>

      <ProjectDetailModal
        activity={
          inspectedActivity
            ? activities.find((a) => a.id === inspectedActivity.id) || inspectedActivity
            : null
        }
        onClose={handleCloseActivityModal}
        onEditDraft={(act, section) => {
          handleCloseActivityModal();
          setEditingDraftSection(section);
          setEditingDraftActivityId(act.id);
        }}
      />

      {/* Subtle Kinetic Civic Showcase cursor-following glow */}
      <KineticGlowCursor />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </AuthProvider>
  );
}

import React, { useState } from 'react';
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  useMotionValueEvent,
  useReducedMotion,
} from 'motion/react';
import { useAuth } from '../../context/AuthContext';
import { HcdLogo } from './Logos';
import { KINETIC_EASE } from './MotionPrimitives';
import { HeaderPredictiveSearch } from './HeaderPredictiveSearch';
import { HeaderLgaQuickFilter } from './HeaderLgaQuickFilter';
import { HCDActivity } from '../../types';
import {
  Search,
  ShieldCheck,
  Building2,
  Users,
  ChevronDown,
  Menu,
  X,
  PlusCircle,
  LogIn,
  UserPlus,
  LogOut,
  Clock,
  UserCheck,
  Key,
  FileSpreadsheet,
  Target,
  Layers,
} from 'lucide-react';

interface HeaderProps {
  currentTab: 'public' | 'lga' | 'executive' | 'ptr' | 'requests' | 'targets' | 'state-activities';
  setCurrentTab: (tab: 'public' | 'lga' | 'executive' | 'ptr' | 'requests' | 'targets' | 'state-activities') => void;
  currentRoute: string;
  onNavigate: (route: string) => void;
  onOpenRoleSwitcher: () => void;
  onOpenCreateWizard?: () => void;
  onOpenReportExport?: () => void;
  publicSearchQuery?: string;
  onPublicSearchChange?: (query: string) => void;
  onSelectSearchActivity?: (activity: HCDActivity) => void;
  onSelectSearchLga?: (lgaId: string) => void;
  onJumpToPublicRegistry?: () => void;
  selectedHeaderLgaId?: string | null;
  onSelectHeaderLga?: (lgaId: string | null) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  currentRoute,
  onNavigate,
  onOpenRoleSwitcher,
  onOpenCreateWizard,
  onOpenReportExport,
  publicSearchQuery = '',
  onPublicSearchChange,
  onSelectSearchActivity,
  onSelectSearchLga,
  onJumpToPublicRegistry,
  selectedHeaderLgaId = null,
  onSelectHeaderLga,
}) => {
  const { currentUser, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const isPublicPortalView = currentRoute === '/' && currentTab === 'public';

  const prefersReduced = useReducedMotion();
  const { scrollY, scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });
  const smoothScrollY = useSpring(scrollY, {
    stiffness: 140,
    damping: 28,
    restDelta: 0.001,
  });

  // Parallax depth transforms for the navigation bar surfaces
  const utilitySheenX = useTransform(smoothProgress, [0, 1], ['-18%', '82%']);
  const navGeoX = useTransform(smoothProgress, [0, 1], ['0%', '-10%']);
  const navGeoY = useTransform(smoothScrollY, [0, 280], [0, -6]);
  const goldBorderOpacity = useTransform(smoothScrollY, [0, 120], [0.15, 0.9]);

  useMotionValueEvent(scrollY, 'change', (latest) => {
    const elevated = latest > 24;
    if (elevated !== isScrolled) {
      setIsScrolled(elevated);
    }
  });

  const isLgaOfficer = currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'lga_admin';
  const isStateExecutive = currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin';
  const isPendingUser = currentUser.isAuthenticated && !currentUser.isPrivileged;

  const handleSignOut = async () => {
    await signOut();
    onNavigate('/');
  };

  return (
    <header
      className={`sticky top-0 z-40 overflow-x-clip backdrop-blur-md border-b transition-[background-color,box-shadow,border-color] duration-300 ${
        isScrolled
          ? 'bg-white/94 border-[#E59A1A]/50 shadow-lg shadow-[#093326]/10'
          : 'bg-gradient-to-r from-[#FAF9F5]/95 via-white/95 to-[#F2F6F3]/90 border-[#E3E6DF] shadow-xs'
      }`}
    >
      {/* Parallax Abstract Geometric Sheen Layer inside Header (uses <span> to preserve div:nth-of-type selectors) */}
      <motion.span
        aria-hidden="true"
        style={
          prefersReduced
            ? undefined
            : { x: navGeoX, y: navGeoY, willChange: 'transform' }
        }
        className="no-print pointer-events-none absolute inset-y-0 -inset-x-12 z-0 overflow-hidden opacity-60"
      >
        <svg className="w-full h-full text-[#0E6B4D]/[0.055]" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="header-kinetic-geo" width="64" height="64" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 64 32 L 32 64 L 0 32 Z" fill="none" stroke="currentColor" strokeWidth="0.7" />
              <circle cx="32" cy="32" r="1.1" fill="#E59A1A" opacity="0.55" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#header-kinetic-geo)" />
        </svg>
      </motion.span>

      {/* Scroll-Triggered Crest Gold Lower Rim Luminescence */}
      <motion.span
        aria-hidden="true"
        style={prefersReduced ? undefined : { opacity: goldBorderOpacity }}
        className="no-print pointer-events-none absolute inset-x-0 bottom-0 h-[1.5px] z-20 bg-gradient-to-r from-transparent via-[#E59A1A]/85 to-transparent"
      />

      {/* Official State Government Top Accent Bar (hidden on small mobile viewports to maximize vertical space) */}
      <div className="hidden sm:block relative overflow-hidden h-7 bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#093326] border-b border-[#E59A1A]/35 z-10">
        {/* Scroll-Linked Parallax Gold Light Sweep across Top Bar */}
        <motion.span
          aria-hidden="true"
          style={prefersReduced ? undefined : { x: utilitySheenX, willChange: 'transform' }}
          className="no-print pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#E59A1A]/20 to-transparent skew-x-[-24deg]"
        />
      </div>

      {/* Main Top Bar */}
      <div className="relative z-10 max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
        {/* Zone 1: Official HCD emblem flush with container left margin */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              setCurrentTab('public');
              onNavigate('/');
            }}
            className="inline-flex items-center text-left group cursor-pointer"
          >
            <div className="flex items-center justify-center p-1 pl-[4px] h-[44px] w-[44.3906px] ml-0 mr-0 mt-0 mb-0 rounded-xl bg-white border border-[#D97706]/60 shadow-xs group-hover:scale-105 transition-transform shrink-0">
              <HcdLogo className="h-full w-full object-contain" />
            </div>
          </button>
        </div>

        {/* Zone 2: Navigation Links (Private workspaces strictly hidden from logged-out and pending users) */}
        <nav className="hidden lg:flex flex-1 min-w-0 items-center justify-start gap-1 font-medium text-xs overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {/* Public Transparency Portal is ALWAYS accessible */}
          <button
            type="button"
            onClick={() => {
              setCurrentTab('public');
              onNavigate('/');
            }}
            className={`relative h-9 inline-flex items-center px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              currentRoute === '/' && currentTab === 'public'
                ? 'border-transparent text-emerald-950 font-bold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50/80'
            }`}
          >
            <span>Public Transparency</span>
            {currentRoute === '/' && currentTab === 'public' && (
              <motion.span
                layoutId="headerActiveNavIndicator"
                transition={{ duration: 0.24, ease: KINETIC_EASE }}
                className="absolute left-2.5 right-2.5 bottom-0 h-[2.5px] rounded-full bg-[#0E6B4D]"
              />
            )}
          </button>

          {/* LGA Desk Workspace: Only visible to approved, active LGA Desk Workers */}
          {isLgaOfficer && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('lga');
                onNavigate('/lga');
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'lga'
                  ? 'bg-emerald-50 text-emerald-900 font-bold border-emerald-200/80 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>LGA Desk Workspace</span>
              {currentUser.assignedLgaName && (
                <span className="bg-emerald-200/80 text-emerald-950 text-[10px] px-1.5 py-0.5 rounded font-bold leading-none">
                  {currentUser.assignedLgaName}
                </span>
              )}
            </button>
          )}

          {/* State Executive Panel: Only visible to approved, active State Executives */}
          {isStateExecutive && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('executive');
                onNavigate('/executive');
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'executive' || currentTab === 'ptr'
                  ? 'bg-emerald-50 text-emerald-900 font-bold border-emerald-200/80 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>State Executive Panel</span>
            </button>
          )}

          {/* Access Requests Review Tab: Only visible to approved State Executives */}
          {isStateExecutive && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('requests');
                onNavigate('/executive/requests');
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'requests'
                  ? 'bg-emerald-50 text-emerald-900 font-bold border-emerald-200/80 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Access Requests</span>
            </button>
          )}

          {/* Target Management: Visible to approved State Executives */}
          {isStateExecutive && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('targets');
                onNavigate('/executive/targets');
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'targets'
                  ? 'bg-emerald-50 text-emerald-900 font-bold border-emerald-200/80 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Target className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>Targets & Approvals</span>
            </button>
          )}

          {/* State-Level Activities: Visible to approved State Executives */}
          {isStateExecutive && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('state-activities');
                onNavigate('/executive/state-activities');
              }}
              className={`h-9 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                currentTab === 'state-activities'
                  ? 'bg-emerald-50 text-emerald-900 font-bold border-emerald-200/80 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>State-Level Activities</span>
            </button>
          )}
        </nav>

        {/* Zone 3: Primary Actions & User State */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
          {/* Dedicated 31-LGA Quick-Filter Dropdown */}
          {onSelectHeaderLga && (
            <HeaderLgaQuickFilter
              selectedLgaId={selectedHeaderLgaId}
              onSelectLga={onSelectHeaderLga}
              includeNonPublished={
                isStateExecutive &&
                (currentTab === 'executive' ||
                  currentTab === 'ptr' ||
                  currentTab === 'targets' ||
                  currentTab === 'lga')
              }
              isTenantLocked={isLgaOfficer && currentTab === 'lga'}
              lockedLgaName={currentUser.assignedLgaName}
            />
          )}

          {/* Predictive Real-Time LGA Activity Search (Desktop Slide-In on Public Portal) */}
          {isPublicPortalView && onPublicSearchChange && (
            <HeaderPredictiveSearch
              variant="desktop"
              query={publicSearchQuery}
              onQueryChange={onPublicSearchChange}
              onSelectActivity={(act) => onSelectSearchActivity?.(act)}
              onSelectLga={(id) => onSelectSearchLga?.(id)}
              onJumpToRegistry={() => onJumpToPublicRegistry?.()}
            />
          )}

          {/* LGA Reports & Export Centre */}
          {onOpenReportExport && (
            <button
              type="button"
              onClick={onOpenReportExport}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-700 hover:text-emerald-950 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Download Comprehensive LGA Reports (Excel, PDF, CSV)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>LGA Reports</span>
            </button>
          )}

          {/* Unauthenticated Visitor Actions */}
          {!currentUser.isAuthenticated ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/sign-up')}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Request Access</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/sign-in')}
                className="inline-flex items-center gap-1.5 h-10 sm:h-9 px-3 sm:px-3.5 text-xs font-bold text-white bg-[#0E6B4D] hover:bg-[#09523A] border border-transparent rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Sign In</span>
              </button>
            </div>
          ) : (
            /* Authenticated User Status & Options */
            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* LGA Officer Action */}
              {isLgaOfficer && onOpenCreateWizard && (
                <button
                  type="button"
                  onClick={onOpenCreateWizard}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 text-xs font-bold text-white bg-[#0E6B4D] hover:bg-[#09523A] border border-transparent rounded-lg shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>New LGA Activity</span>
                </button>
              )}

              {/* Pending / Suspended Status Badge Button */}
              {isPendingUser && (
                <button
                  type="button"
                  onClick={() => onNavigate('/access-pending')}
                  className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 transition-colors cursor-pointer whitespace-nowrap"
                  title="View your official clearance status"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>Access Pending</span>
                </button>
              )}

              {/* Profile Card Button */}
              <button
                type="button"
                onClick={onOpenRoleSwitcher}
                className="inline-flex items-center gap-2 h-11 sm:h-9 px-2 sm:px-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors text-left cursor-pointer"
                title="Account Details"
              >
                <div className="w-6 h-6 rounded-lg bg-emerald-900 text-[#F59E0B] flex items-center justify-center font-bold text-xs shrink-0">
                  {currentUser.role === 'state_admin' && currentUser.isPrivileged ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : currentUser.role === 'lga_admin' && currentUser.isPrivileged ? (
                    <Building2 className="w-3.5 h-3.5" />
                  ) : (
                    <Users className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="hidden sm:block leading-tight">
                  <div className="text-[11px] font-bold text-slate-900 truncate max-w-[112px]">
                    {currentUser.name}
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium truncate max-w-[112px]">
                    {currentUser.role === 'state_admin' && currentUser.isPrivileged
                      ? 'State Executive'
                      : currentUser.role === 'lga_admin' && currentUser.isPrivileged
                      ? `${currentUser.assignedLgaName || 'LGA'} Officer`
                      : 'Pending Review'}
                  </div>
                </div>

                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {/* Sign Out Shortcut (desktop/tablet; on mobile accessible cleanly inside drawer) */}
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out of government session"
                className="hidden sm:inline-flex items-center justify-center h-9 w-9 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Mobile Predictive Search Toggle (Public Portal) */}
          {isPublicPortalView && onPublicSearchChange && (
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen((prev) => !prev);
                setMobileMenuOpen(false);
              }}
              aria-label="Toggle predictive LGA activity search"
              className={`md:hidden inline-flex items-center justify-center h-11 w-11 sm:h-9 sm:w-9 rounded-lg transition-colors cursor-pointer shrink-0 ${
                mobileSearchOpen || publicSearchQuery.trim()
                  ? 'text-[#0E6B4D] bg-emerald-50 border border-emerald-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          {/* Mobile hamburger menu button */}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(!mobileMenuOpen);
              setMobileSearchOpen(false);
            }}
            aria-label="Toggle navigation menu"
            className="lg:hidden inline-flex items-center justify-center h-11 w-11 sm:h-9 sm:w-9 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Predictive LGA Search Bar (Public Portal) */}
      {isPublicPortalView && onPublicSearchChange && (
        <HeaderPredictiveSearch
          variant="mobile"
          mobileOpen={mobileSearchOpen}
          onMobileOpenChange={setMobileSearchOpen}
          query={publicSearchQuery}
          onQueryChange={onPublicSearchChange}
          onSelectActivity={(act) => onSelectSearchActivity?.(act)}
          onSelectLga={(id) => onSelectSearchLga?.(id)}
          onJumpToRegistry={() => onJumpToPublicRegistry?.()}
        />
      )}

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="lg:hidden max-h-[calc(100dvh-3.75rem)] overflow-y-auto overscroll-contain border-t border-emerald-200/80 bg-gradient-to-b from-white via-emerald-50/40 to-emerald-50/80 px-dashboard-x py-4 space-y-2">
          {/* Always: Public portal */}
          <button
            onClick={() => {
              setCurrentTab('public');
              onNavigate('/');
              setMobileMenuOpen(false);
            }}
            className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer ${
              currentRoute === '/' && currentTab === 'public' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
            }`}
          >
            Public Transparency Portal
          </button>

          {/* LGA Desk Workspace (If approved) */}
          {isLgaOfficer && (
            <button
              onClick={() => {
                setCurrentTab('lga');
                onNavigate('/lga');
                setMobileMenuOpen(false);
              }}
              className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
                currentTab === 'lga' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
              }`}
            >
              <span>LGA Desk Workspace</span>
              {currentUser.assignedLgaName && (
                <span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  {currentUser.assignedLgaName}
                </span>
              )}
            </button>
          )}

          {/* State Executive Panel (If approved) */}
          {isStateExecutive && (
            <>
              <button
                onClick={() => {
                  setCurrentTab('executive');
                  onNavigate('/executive');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
                  currentTab === 'executive' || currentTab === 'ptr' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
                }`}
              >
                <span>State Executive Panel</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">
                  + PTR Tests
                </span>
              </button>

              <button
                onClick={() => {
                  setCurrentTab('requests');
                  onNavigate('/executive/requests');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
                  currentTab === 'requests' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
                }`}
              >
                <span>Access Requests Review</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-[#D97706]/30 text-emerald-950 font-bold">
                  Personnel
                </span>
              </button>

              <button
                onClick={() => {
                  setCurrentTab('targets');
                  onNavigate('/executive/targets');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
                  currentTab === 'targets' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
                }`}
              >
                <span>Target Management & Approvals</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  Council Targets
                </span>
              </button>

              <button
                onClick={() => {
                  setCurrentTab('state-activities');
                  onNavigate('/executive/state-activities');
                  setMobileMenuOpen(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
                  currentTab === 'state-activities' ? 'bg-emerald-50 text-emerald-900 font-bold' : 'text-slate-700'
                }`}
              >
                <span>State-Level Activities</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  State Module
                </span>
              </button>
            </>
          )}

          {/* Mobile LGA Reports Button */}
          {onOpenReportExport && (
            <button
              onClick={() => {
                onOpenReportExport();
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold text-slate-800 bg-slate-50 hover:bg-slate-100 flex items-center gap-2 cursor-pointer border border-slate-200"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>LGA Reports & Export Centre</span>
            </button>
          )}

          {/* Pending clearance link */}
          {isPendingUser && (
            <button
              onClick={() => {
                onNavigate('/access-pending');
                setMobileMenuOpen(false);
              }}
              className="w-full text-left px-3.5 py-2.5 rounded-lg text-sm font-semibold bg-amber-50 text-amber-900 flex items-center gap-2 cursor-pointer"
            >
              <Clock className="w-4 h-4 text-amber-600" />
              <span>View Access Clearance Status</span>
            </button>
          )}

          {/* Unauthenticated mobile options */}
          {!currentUser.isAuthenticated && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <button
                onClick={() => {
                  onNavigate('/sign-in');
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2.5 text-center text-xs font-bold text-white bg-[#0E6B4D] hover:bg-[#09523A] rounded-lg cursor-pointer"
              >
                Official Sign In
              </button>
              <button
                onClick={() => {
                  onNavigate('/sign-up');
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2.5 text-center text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
              >
                Request Workspace Access
              </button>
            </div>
          )}

          {/* Sign Out in mobile menu */}
          {currentUser.isAuthenticated && (
            <div className="pt-2 border-t border-slate-100">
              <button
                onClick={() => {
                  handleSignOut();
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2 text-center text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg cursor-pointer flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out of Government Session</span>
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};

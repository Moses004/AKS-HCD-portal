import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import {
  HCDActivity,
  HCDLgaTargetPerformance,
  PillarId,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { supabaseService } from '../../services/supabaseService';
import {
  buildPillarLgaProfile,
  computePillarDashboardStats,
  DEFAULT_PILLAR_FILTERS,
  isValidPillarId,
  PillarDashboardFilters,
  TargetFetchState,
} from '../../utils/pillarAnalytics';
import {
  exportPillarCsv,
  exportPillarExcelWorkbook,
  exportPillarPdfReport,
} from '../../services/pillarReportExportService';
import { PillarOverviewAndFilters } from './PillarOverviewAndFilters';
import { PillarDemographicAndBudgetCharts } from './PillarDemographicAndBudgetCharts';
import { PillarLgaComparisonAndRanking } from './PillarLgaComparisonAndRanking';
import { PillarActivityAndInsights } from './PillarActivityAndInsights';

interface PillarDetailPageProps {
  pillarId: string;
  onBackToSixPillars: () => void;
  onSelectPillarRoute: (pillarId: PillarId) => void;
  onViewActivity: (activity: HCDActivity) => void;
  externalLgaId?: string | null;
  onExternalLgaChange?: (lgaId: string | null) => void;
}

export const PillarDetailPage: React.FC<PillarDetailPageProps> = ({
  pillarId,
  onBackToSixPillars,
  onSelectPillarRoute,
  onViewActivity,
  externalLgaId,
  onExternalLgaChange,
}) => {
  const { currentUser } = useAuth();
  const {
    activities,
    pillars,
    indicators,
    measurements,
    lastDatabaseSyncTime,
    isLoading,
  } = useData();

  const [filters, setFilters] = useState<PillarDashboardFilters>(() => ({
    ...DEFAULT_PILLAR_FILTERS,
    lgaId: externalLgaId || 'ALL',
  }));
  const [selectedProfileLgaId, setSelectedProfileLgaId] = useState<string | null>(
    externalLgaId || null
  );
  const [selectedMapLgaId, setSelectedMapLgaId] = useState<string | null>(
    externalLgaId || null
  );
  const [targetRows, setTargetRows] = useState<HCDLgaTargetPerformance[]>([]);
  const [targetFetchState, setTargetFetchState] = useState<TargetFetchState>('idle');
  const [targetFetchError, setTargetFetchError] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const validPillar = isValidPillarId(pillarId, pillars);
  const canonicalPillarId = validPillar ? (pillarId.trim().toLowerCase() as PillarId) : null;

  // Keep local LGA filter & inspector synced with the Header 31-LGA quick-filter dropdown
  useEffect(() => {
    const nextFilterLga = externalLgaId || 'ALL';
    setFilters((prev) => {
      if (prev.lgaId === nextFilterLga) return prev;
      return {
        ...prev,
        lgaId: nextFilterLga,
        senatorialDistrict: nextFilterLga !== 'ALL' ? 'ALL' : prev.senatorialDistrict,
      };
    });
    setSelectedProfileLgaId(externalLgaId || null);
    setSelectedMapLgaId(externalLgaId || null);
  }, [externalLgaId]);

  const handleFiltersChange = (next: PillarDashboardFilters) => {
    setFilters(next);
    if (next.lgaId !== filters.lgaId) {
      onExternalLgaChange?.(next.lgaId === 'ALL' ? null : next.lgaId);
    }
  };

  // Reset LGA map inspector sub-selection when switching between the 6 pillars if unfiltered
  useEffect(() => {
    if (!externalLgaId) {
      setSelectedProfileLgaId(null);
      setSelectedMapLgaId(null);
    }
  }, [canonicalPillarId, externalLgaId]);

  const isOfficer = Boolean(
    currentUser.isAuthenticated &&
      currentUser.isPrivileged &&
      (currentUser.role === 'state_admin' || currentUser.role === 'lga_admin')
  );

  // Fetch official LGA targets strictly when user is an authenticated, privileged officer,
  // distinguishing permission denial ('auth_required') from transient errors ('error').
  const loadTargets = useCallback(async () => {
    if (!isOfficer) {
      setTargetRows([]);
      setTargetFetchState('auth_required');
      setTargetFetchError(null);
      return;
    }

    setTargetFetchState('loading');
    setTargetFetchError(null);

    try {
      const res = await supabaseService.fetchTargetPerformance({ userSession: currentUser });
      if (res.success && Array.isArray(res.data)) {
        setTargetRows(res.data);
        setTargetFetchState('loaded');
        setTargetFetchError(null);
      } else if (res.permissionDenied) {
        setTargetRows([]);
        setTargetFetchState('auth_required');
        setTargetFetchError(res.error || 'Officer authorization required to read target records.');
      } else {
        setTargetRows([]);
        setTargetFetchState('error');
        setTargetFetchError(res.error || 'Failed to retrieve target performance data from Supabase.');
      }
    } catch (err: any) {
      setTargetRows([]);
      setTargetFetchState('error');
      setTargetFetchError(err?.message || 'Unexpected error retrieving target performance data.');
    }
  }, [isOfficer, currentUser]);

  useEffect(() => {
    void loadTargets();
  }, [loadTargets]);

  const analytics = useMemo(() => {
    if (!canonicalPillarId) return null;
    return computePillarDashboardStats({
      pillarId: canonicalPillarId,
      activities,
      pillars,
      indicators,
      measurements,
      targetPerformanceRows: targetRows,
      targetFetchStatus: targetFetchState,
      targetFetchError,
      currentUser,
      filters,
      lastDatabaseSyncTime,
    });
  }, [
    canonicalPillarId,
    activities,
    pillars,
    indicators,
    measurements,
    targetRows,
    targetFetchState,
    targetFetchError,
    currentUser,
    filters,
    lastDatabaseSyncTime,
  ]);

  const selectedLgaProfile = useMemo(() => {
    if (!analytics || !selectedProfileLgaId) return null;
    return buildPillarLgaProfile(selectedProfileLgaId, analytics, measurements);
  }, [analytics, selectedProfileLgaId, measurements]);

  const handleInspectLgaProfile = (lgaId: string) => {
    setSelectedProfileLgaId(lgaId);
    setSelectedMapLgaId(lgaId);
    setTimeout(() => {
      const el = document.getElementById('pillar-lga-profile-panel');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const handleExportPdf = async () => {
    if (!analytics) return;
    setIsExportingPdf(true);
    try {
      await exportPillarPdfReport(analytics, filters);
    } finally {
      setIsExportingPdf(false);
    }
  };

  if (!validPillar || !canonicalPillarId) {
    return (
      <div className="max-w-2xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-16">
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-8 text-center space-y-4 shadow-sm">
          <AlertCircle className="w-8 h-8 text-[#B45309] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-slate-950">
            Unrecognized HCD Strategic Pillar
          </h1>
          <p className="text-sm text-slate-600">
            The requested pillar identifier <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">{pillarId}</span> does not match one of the six official AKS-HCD pillars.
          </p>
          <button
            type="button"
            onClick={onBackToSixPillars}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Six Pillars Overview</span>
          </button>
        </div>
      </div>
    );
  }

  if (isLoading && activities.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-10 space-y-6">
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-8 space-y-4 animate-pulse">
          <div className="h-4 w-48 bg-slate-200 rounded" />
          <div className="h-8 w-80 bg-slate-200 rounded" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-4">
            <div className="h-24 bg-slate-100 rounded-xl" />
            <div className="h-24 bg-slate-100 rounded-xl" />
            <div className="h-24 bg-slate-100 rounded-xl" />
            <div className="h-24 bg-slate-100 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!analytics) return null;

  return (
    <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-6 sm:py-8 space-y-6">
      <PillarOverviewAndFilters
        analytics={analytics}
        allPillars={pillars}
        filters={filters}
        onChangeFilters={handleFiltersChange}
        onBackToSixPillars={onBackToSixPillars}
        onSelectPillarRoute={onSelectPillarRoute}
        onExportPdf={handleExportPdf}
        onExportExcel={() => exportPillarExcelWorkbook(analytics, filters)}
        onExportCsv={() => exportPillarCsv(analytics, filters)}
        isExportingPdf={isExportingPdf}
        isLoadingTargets={targetFetchState === 'loading'}
        onRetryTargets={loadTargets}
      />

      <PillarLgaComparisonAndRanking
        analytics={analytics}
        selectedLgaProfile={selectedLgaProfile}
        selectedMapLgaId={selectedMapLgaId}
        onSelectMapLga={setSelectedMapLgaId}
        onInspectLgaProfile={handleInspectLgaProfile}
        onCloseLgaProfile={() => setSelectedProfileLgaId(null)}
        onViewActivity={onViewActivity}
      />

      <PillarDemographicAndBudgetCharts
        analytics={analytics}
        onInspectLgaProfile={handleInspectLgaProfile}
      />

      <PillarActivityAndInsights
        analytics={analytics}
        onViewActivity={onViewActivity}
        isLoadingTargets={targetFetchState === 'loading'}
        onRetryTargets={loadTargets}
      />
    </div>
  );
};

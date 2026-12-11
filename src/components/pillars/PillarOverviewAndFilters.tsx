import React from 'react';
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  FileText,
  Filter,
  RotateCcw,
  AlertTriangle,
  Lock,
  TrendingUp,
  TrendingDown,
  Search,
  CheckCircle2,
  Database,
  Layers,
  RefreshCw,
} from 'lucide-react';
import {
  ActivityStatus,
  FiscalQuarterFilter,
  HCDPillar,
  PillarId,
  PillarSegment,
  SenatorialDistrict,
} from '../../types';
import { ALL_31_LGAS, CROSS_CUTTING_SEGMENTS, PILLARS } from '../../data/lgas';
import {
  CANONICAL_PILLAR_IDS,
  DEFAULT_PILLAR_FILTERS,
  DemographicFocus,
  PillarDashboardAnalytics,
  PillarDashboardFilters,
} from '../../utils/pillarAnalytics';

interface PillarOverviewAndFiltersProps {
  analytics: PillarDashboardAnalytics;
  allPillars: HCDPillar[];
  filters: PillarDashboardFilters;
  onChangeFilters: (next: PillarDashboardFilters) => void;
  onBackToSixPillars: () => void;
  onSelectPillarRoute: (pillarId: PillarId) => void;
  onExportPdf: () => void;
  onExportExcel: () => void;
  onExportCsv: () => void;
  isExportingPdf?: boolean;
  isLoadingTargets?: boolean;
  onRetryTargets?: () => void;
}

const SENATORIAL_DISTRICTS: SenatorialDistrict[] = [
  'Uyo (Akwa Ibom North-East)',
  'Ikot Ekpene (Akwa Ibom North-West)',
  'Eket (Akwa Ibom South)',
];

const STATUS_LABELS: Record<ActivityStatus, string> = {
  PUBLISHED: 'Published (Verified)',
  PENDING_APPROVAL: 'Pending Executive Review',
  DRAFT: 'Draft (Unpublished)',
  REJECTED_DRAFT: 'Returned Draft',
};

export const PillarOverviewAndFilters: React.FC<PillarOverviewAndFiltersProps> = ({
  analytics,
  allPillars,
  filters,
  onChangeFilters,
  onBackToSixPillars,
  onSelectPillarRoute,
  onExportPdf,
  onExportExcel,
  onExportCsv,
  isExportingPdf = false,
  isLoadingTargets = false,
  onRetryTargets,
}) => {
  const hasActiveFilters =
    filters.year !== 'ALL' ||
    filters.quarter !== 'ALL' ||
    filters.senatorialDistrict !== 'ALL' ||
    filters.lgaId !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.demographicFocus !== 'all' ||
    filters.crossCuttingSegment !== 'ALL' ||
    filters.searchQuery.trim() !== '';

  const sortedAllLgas = React.useMemo(
    () => [...ALL_31_LGAS].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  const canonicalPillars = React.useMemo(
    () =>
      allPillars.filter((p) =>
        (CANONICAL_PILLAR_IDS as readonly string[]).includes(p.pillar_code.toLowerCase())
      ),
    [allPillars]
  );

  const activeFilterTags = React.useMemo(() => {
    const tags: string[] = [];
    if (filters.year !== 'ALL') tags.push(`Year: ${filters.year}`);
    if (filters.quarter !== 'ALL') tags.push(`Quarter: ${filters.quarter}`);
    if (filters.senatorialDistrict !== 'ALL') tags.push(`District: ${filters.senatorialDistrict}`);
    if (filters.lgaId !== 'ALL') {
      const lgaName = ALL_31_LGAS.find((l) => l.id === filters.lgaId)?.name || filters.lgaId;
      tags.push(`LGA: ${lgaName}`);
    }
    if (filters.status !== 'ALL') tags.push(`Status: ${STATUS_LABELS[filters.status] || filters.status}`);
    if (filters.demographicFocus !== 'all') {
      tags.push(`Demographic: ${filters.demographicFocus}`);
    }
    if (filters.crossCuttingSegment !== 'ALL') {
      const seg = CROSS_CUTTING_SEGMENTS.find((s) => s.id === filters.crossCuttingSegment);
      tags.push(`Enabler: ${seg?.name || filters.crossCuttingSegment}`);
    }
    if (filters.searchQuery.trim()) {
      tags.push(`Search: "${filters.searchQuery.trim()}"`);
    }
    return tags;
  }, [filters]);

  const freshnessDisplay = analytics.latestUpdatedTimestamp
    ? new Date(analytics.latestUpdatedTimestamp).toLocaleString('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'Awaiting live sync timestamp';

  const formatBudgetM = (val: number) => {
    if (val >= 1_000_000_000) return `₦${(val / 1_000_000_000).toFixed(2)}B`;
    if (val >= 1_000_000) return `₦${(val / 1_000_000).toFixed(2)}M`;
    if (val > 0) return `₦${val.toLocaleString()}`;
    return '₦0';
  };

  return (
    <div className="space-y-6">
      {/* Top Navigation & 6-Pillar Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[#E3E6DF]">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            onClick={onBackToSixPillars}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#E3E6DF] text-slate-800 font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#0E6B4D]" />
            <span>Back to Six Pillars</span>
          </button>

          <span aria-hidden="true" className="text-slate-300">/</span>
          <span className="text-slate-500 font-medium">Strategic Mandate</span>
          <span aria-hidden="true" className="text-slate-300">/</span>
          <span className="font-semibold text-[#0E6B4D]">{analytics.pillarName}</span>
        </div>

        {/* Export Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportPdf}
            disabled={isExportingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{isExportingPdf ? 'Building PDF…' : 'Export PDF'}</span>
          </button>

          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#E3E6DF] text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0E6B4D]" />
            <span>Excel (6 Sheets)</span>
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#E3E6DF] text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>CSV (31 LGAs)</span>
          </button>
        </div>
      </div>

      {/* Horizontal 6-Pillar Navigation Rail */}
      <nav
        aria-label="Switch HCD Strategic Pillar"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin"
      >
        {canonicalPillars.map((p, idx) => {
          const isCurrent = p.pillar_code === analytics.pillarId;
          const color = PILLARS[p.pillar_code]?.color || '#0E6B4D';
          return (
            <button
              key={p.pillar_code}
              type="button"
              onClick={() => {
                if (!isCurrent) onSelectPillarRoute(p.pillar_code as PillarId);
              }}
              aria-current={isCurrent ? 'page' : undefined}
              className={`shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#093326] text-white border-[#093326] shadow-xs'
                  : 'bg-white text-slate-700 border-[#E3E6DF] hover:border-[#0E6B4D] hover:text-[#0E6B4D]'
              }`}
            >
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <span className="font-mono text-[10px] opacity-75">0{idx + 1}</span>
              <span className="whitespace-nowrap">{p.display_name}</span>
            </button>
          );
        })}
      </nav>

      {/* SECTION A: Pillar Overview & Strategic Profile */}
      <section className="bg-white rounded-2xl border border-[#E3E6DF] shadow-sm overflow-hidden">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: analytics.pillarColor }}
        />
        <div className="p-5 sm:p-6 lg:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-2.5 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500">
                <span className="font-semibold uppercase tracking-wider text-[#0E6B4D]">
                  Pillar Statistical Intelligence
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5 text-slate-400" />
                  <span>{analytics.viewerScopeLabel}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>Updated {freshnessDisplay}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight leading-tight">
                {analytics.pillarName}
              </h1>

              <p className="text-sm text-slate-600 leading-relaxed content-justified">
                {analytics.pillarDescription || analytics.pillarTagline}
              </p>
            </div>

            <div className="shrink-0 bg-[#FAF9F5] border border-[#ECEEE8] rounded-xl p-4 lg:w-72 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                ARISE Blueprint Core Focus Areas
              </div>
              <ul className="space-y-1 text-xs text-slate-700">
                {analytics.subCategories.slice(0, 4).map((sub) => (
                  <li key={sub} className="flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0 mt-0.5" />
                    <span className="leading-snug">{sub}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Data-Driven Executive Narrative */}
          <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] px-4 py-3 text-xs sm:text-sm text-slate-800 leading-relaxed content-justified">
            <span className="font-semibold text-[#0E6B4D]">Executive Summary: </span>
            {analytics.narrativeSummary}
          </div>
        </div>
      </section>

      {/* Data Quality & Unassigned Pillar Warnings */}
      {analytics.dataQualityWarnings.length > 0 && (
        <div
          role="status"
          className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3 text-xs text-amber-950"
        >
          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Data Completeness &amp; Integrity Review Notice</div>
            <ul className="list-disc pl-4 space-y-0.5 text-justified">
              {analytics.dataQualityWarnings.map((warn, i) => (
                <li key={i}>{warn}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Global Interactive Filters Bar */}
      <section
        aria-label="Global pillar dashboard filters"
        className="bg-white rounded-2xl border border-[#E3E6DF] p-4 sm:p-5 shadow-xs space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
            <Filter className="w-3.5 h-3.5 text-[#0E6B4D]" />
            <span>Interactive Analytical Filters (Applies Across All Charts, Tables &amp; Exports)</span>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => onChangeFilters(DEFAULT_PILLAR_FILTERS)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Year */}
          <div>
            <label htmlFor="pillar-filter-year" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Reporting Year
            </label>
            <select
              id="pillar-filter-year"
              value={filters.year}
              onChange={(e) => onChangeFilters({ ...filters, year: e.target.value })}
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">All Recorded Years</option>
              {analytics.availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Quarter */}
          <div>
            <label htmlFor="pillar-filter-quarter" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Reporting Quarter
            </label>
            <select
              id="pillar-filter-quarter"
              value={filters.quarter}
              onChange={(e) =>
                onChangeFilters({ ...filters, quarter: e.target.value as FiscalQuarterFilter })
              }
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">All Quarters (Full Period)</option>
              <option value="Q1">Q1 (Jan – Mar)</option>
              <option value="Q2">Q2 (Apr – Jun)</option>
              <option value="Q3">Q3 (Jul – Sep)</option>
              <option value="Q4">Q4 (Oct – Dec)</option>
            </select>
          </div>

          {/* Senatorial District */}
          <div>
            <label htmlFor="pillar-filter-district" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Senatorial District
            </label>
            <select
              id="pillar-filter-district"
              value={filters.senatorialDistrict}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  senatorialDistrict: e.target.value as 'ALL' | SenatorialDistrict,
                  lgaId: 'ALL',
                })
              }
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">All 3 Senatorial Districts</option>
              {SENATORIAL_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* LGA Selector */}
          <div>
            <label htmlFor="pillar-filter-lga" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Local Government Area (31 LGAs)
            </label>
            <select
              id="pillar-filter-lga"
              value={filters.lgaId}
              onChange={(e) => onChangeFilters({ ...filters, lgaId: e.target.value })}
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">All 31 Akwa Ibom LGAs</option>
              {sortedAllLgas
                .filter(
                  (l) =>
                    filters.senatorialDistrict === 'ALL' ||
                    l.senatorialDistrict === filters.senatorialDistrict
                )
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Workflow Status (RBAC-enforced options) */}
          <div>
            <label htmlFor="pillar-filter-status" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Verification Status
            </label>
            <select
              id="pillar-filter-status"
              value={filters.status}
              onChange={(e) =>
                onChangeFilters({ ...filters, status: e.target.value as 'ALL' | ActivityStatus })
              }
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">
                {analytics.isAuthorizedOfficer
                  ? 'All Authorized Statuses'
                  : 'Published Only (Public View)'}
              </option>
              {analytics.authorizedStatusOptions.map((st) => (
                <option key={st} value={st}>
                  {STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {/* Demographic Focus */}
          <div>
            <label htmlFor="pillar-filter-demo" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Demographic Focus
            </label>
            <select
              id="pillar-filter-demo"
              value={filters.demographicFocus}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  demographicFocus: e.target.value as DemographicFocus,
                })
              }
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="all">All Beneficiaries</option>
              <option value="female">Activities Reaching Female Beneficiaries</option>
              <option value="youth">Activities Reaching Youth Beneficiaries</option>
              <option value="male">Activities Reaching Male Beneficiaries</option>
            </select>
          </div>

          {/* Cross-Cutting Enabler Dimension */}
          <div>
            <label htmlFor="pillar-filter-segment" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Cross-Cutting Dimension
            </label>
            <select
              id="pillar-filter-segment"
              value={filters.crossCuttingSegment}
              onChange={(e) =>
                onChangeFilters({
                  ...filters,
                  crossCuttingSegment: e.target.value as 'ALL' | PillarSegment,
                })
              }
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="ALL">All Dimensions</option>
              {CROSS_CUTTING_SEGMENTS.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.name}
                </option>
              ))}
            </select>
          </div>

          {/* Keyword Search */}
          <div>
            <label htmlFor="pillar-filter-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Search Activity / Community
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="pillar-filter-search"
                type="search"
                value={filters.searchQuery}
                onChange={(e) => onChangeFilters({ ...filters, searchQuery: e.target.value })}
                placeholder="Title, community, LGA…"
                className="w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
              />
            </div>
          </div>
        </div>

        {/* Active Filters Summary Strip */}
        {activeFilterTags.length > 0 && (
          <div className="pt-2 border-t border-[#ECEEE8] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span className="font-semibold text-slate-800">Active Scope:</span>
            {activeFilterTags.map((tag, idx) => (
              <React.Fragment key={tag}>
                {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                <span className="font-mono text-emerald-900 font-medium">{tag}</span>
              </React.Fragment>
            ))}
          </div>
        )}
      </section>

      {/* SECTION B: Pillar KPI Scorecard Grid */}
      <section aria-label="Pillar key performance indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {/* Card 1: Total Beneficiaries */}
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-4 shadow-xs flex flex-col justify-between space-y-2">
          <div className="text-xs font-semibold text-slate-500">
            Participant Reach (Reported)
          </div>
          <div className="text-2xl font-bold text-[#0E6B4D] font-mono tabular-nums">
            {analytics.totalBeneficiaries.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-600 space-y-1">
            <div>
              M {analytics.demographicSummary.male.toLocaleString()} · F{' '}
              {analytics.demographicSummary.female.toLocaleString()} · Youth{' '}
              {analytics.demographicSummary.youth.toLocaleString()}
            </div>
            {analytics.periodOverPeriodDelta &&
            analytics.periodOverPeriodDelta.beneficiariesDeltaPct !== null ? (
              <div className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-800">
                {analytics.periodOverPeriodDelta.beneficiariesDeltaPct >= 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3 text-rose-700" />
                )}
                <span>
                  {analytics.periodOverPeriodDelta.beneficiariesDeltaPct >= 0 ? '+' : ''}
                  {analytics.periodOverPeriodDelta.beneficiariesDeltaPct}% vs{' '}
                  {analytics.periodOverPeriodDelta.previousPeriodLabel}
                </span>
              </div>
            ) : (
              <div className="text-slate-500">
                Prior-period delta unavailable (&lt;2 periods)
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Published & Registered Activities */}
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-4 shadow-xs flex flex-col justify-between space-y-2">
          <div className="text-xs font-semibold text-slate-500">
            Published Pillar Activities
          </div>
          <div className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {analytics.publishedActivitiesCount.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-600">
            {analytics.isAuthorizedOfficer ? (
              <span>
                {analytics.registeredActivitiesCount} authorized ·{' '}
                {analytics.pendingActivitiesCount || 0} pending ·{' '}
                {(analytics.draftActivitiesCount || 0) + (analytics.rejectedActivitiesCount || 0)} draft/returned
              </span>
            ) : (
              <span>Public view displays verified published records</span>
            )}
          </div>
        </div>

        {/* Card 3: 31-LGA Coverage */}
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-4 shadow-xs flex flex-col justify-between space-y-2">
          <div className="text-xs font-semibold text-slate-500">
            LGAs Covered (Denominator: 31)
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
              {analytics.qualifyingLgasCount} / 31
            </span>
            <span className="text-sm font-mono font-bold text-[#0E6B4D]">
              ({analytics.lgaCoveragePct}%)
            </span>
          </div>
          <div className="text-[11px] text-slate-600">
            Councils with ≥1 published report in {analytics.pillarName}
          </div>
        </div>

        {/* Card 4: Official Targets & Achievement (4 Backend States + Loading + Retry) */}
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-4 shadow-xs flex flex-col justify-between space-y-2">
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between gap-1">
            <span>Target Achievement</span>
            {analytics.targetSummary.status === 'auth_required' ? (
              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            ) : analytics.targetSummary.status === 'load_error' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
            ) : null}
          </div>

          {isLoadingTargets && analytics.isAuthorizedOfficer ? (
            <div className="space-y-1.5 py-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E6B4D]">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Loading targets…</span>
              </div>
              <div className="text-[11px] text-slate-500">
                Querying approved target view
              </div>
            </div>
          ) : analytics.targetSummary.status === 'auth_required' ? (
            <>
              <div className="text-sm font-bold text-amber-900 pt-1">
                Sign-In Required
              </div>
              <div className="text-[11px] text-slate-500 leading-snug">
                Official LGA target tables require authenticated officer credentials.
              </div>
            </>
          ) : analytics.targetSummary.status === 'load_error' ? (
            <>
              <div className="text-sm font-bold text-rose-800 pt-1">
                Target Load Failed
              </div>
              <div className="text-[11px] text-rose-700 leading-snug">
                {analytics.targetSummary.errorMessage || 'Could not load target performance.'}
              </div>
              {onRetryTargets && (
                <button
                  type="button"
                  onClick={onRetryTargets}
                  className="inline-flex items-center gap-1.5 self-start px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </>
          ) : analytics.targetSummary.status === 'available' ? (
            <>
              <div className="text-2xl font-bold text-[#0E6B4D] font-mono tabular-nums">
                {analytics.targetSummary.achievementRate !== null
                  ? `${analytics.targetSummary.achievementRate}%`
                  : analytics.targetSummary.compatible
                  ? 'Not Rated'
                  : 'Per-Indicator'}
              </div>
              <div className="text-[11px] text-slate-600 leading-snug">
                {analytics.targetSummary.compatible && analytics.targetSummary.totalTargetValue !== null
                  ? `Target sum: ${analytics.targetSummary.totalTargetValue.toLocaleString()}${
                      analytics.targetSummary.targetUnit ? ` ${analytics.targetSummary.targetUnit}` : ''
                    } (${analytics.targetSummary.lgasWithTargetsCount} LGAs)`
                  : !analytics.targetSummary.compatible
                  ? `${analytics.targetSummary.indicatorCount} indicators (${analytics.targetSummary.lgasWithTargetsCount} LGAs) — non-comparable aggregate omitted`
                  : analytics.targetSummary.message}
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-slate-700 pt-1">
                No Approved Targets Set
              </div>
              <div className="text-[11px] text-slate-500 leading-snug">
                No target configured for the active pillar filters.
              </div>
            </>
          )}
        </div>

        {/* Card 5: Budget vs Financial Utilization */}
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-4 shadow-xs flex flex-col justify-between space-y-2">
          <div className="text-xs font-semibold text-slate-500 flex items-center justify-between gap-1">
            <span>Reported Project Budget</span>
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <div className="text-2xl font-bold text-slate-950 font-mono tabular-nums">
            {formatBudgetM(analytics.budgetAnalysis.totalReportedBudget)}
          </div>
          <div className="text-[11px] text-slate-600 space-y-0.5">
            <div>
              {analytics.budgetAnalysis.budgetPerBeneficiary !== null
                ? `₦${analytics.budgetAnalysis.budgetPerBeneficiary.toLocaleString()} / beneficiary`
                : 'Cost / beneficiary: Not Available'}
            </div>
            <div className="text-slate-500">
              {analytics.budgetAnalysis.utilizationRatePct !== null
                ? `Utilization: ${analytics.budgetAnalysis.utilizationRatePct}% (Actual / Approved)`
                : analytics.budgetAnalysis.actualExpenditure !== null
                ? `Actual spend: ${formatBudgetM(analytics.budgetAnalysis.actualExpenditure)} · Utilization: Not Available`
                : 'Approved / Actual: Not Available'}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

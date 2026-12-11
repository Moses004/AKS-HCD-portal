import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  MapPin,
  Search,
  Table2,
  Users,
  XCircle,
} from 'lucide-react';
import { HCDActivity, LgaReportingStatus, SenatorialDistrict } from '../../types';
import { AkwaIbomStateMap } from '../map/AkwaIbomStateMap';
import {
  LGA_REPORTING_STATUS_LABELS,
  PillarDashboardAnalytics,
  PillarLgaProfile,
  PillarLgaRow,
  PillarRankingMetric,
  rankPillarLgas,
  resolveTargetAchievementTier,
  resolveTargetUnit,
} from '../../utils/pillarAnalytics';

interface PillarLgaComparisonAndRankingProps {
  analytics: PillarDashboardAnalytics;
  selectedLgaProfile: PillarLgaProfile | null;
  selectedMapLgaId: string | null;
  onSelectMapLga: (lgaId: string | null) => void;
  onInspectLgaProfile: (lgaId: string) => void;
  onCloseLgaProfile: () => void;
  onViewActivity: (activity: HCDActivity) => void;
}

type TableSortField =
  | 'lgaName'
  | 'publishedCount'
  | 'beneficiariesTotal'
  | 'beneficiarySharePct'
  | 'femaleSharePct'
  | 'youthBeneficiaries'
  | 'budgetNgn'
  | 'achievementRate';

export const PillarLgaComparisonAndRanking: React.FC<
  PillarLgaComparisonAndRankingProps
> = ({
  analytics,
  selectedLgaProfile,
  selectedMapLgaId,
  onSelectMapLga,
  onInspectLgaProfile,
  onCloseLgaProfile,
  onViewActivity,
}) => {
  const [tableSearch, setTableSearch] = useState('');
  const [tableDistrict, setTableDistrict] = useState<'ALL' | SenatorialDistrict>('ALL');
  const [tableReportingFilter, setTableReportingFilter] = useState<'ALL' | LgaReportingStatus>('ALL');
  const [sortField, setSortField] = useState<TableSortField>('beneficiariesTotal');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [rankingMetric, setRankingMetric] = useState<PillarRankingMetric>('beneficiaries');

  const lgaAchievementRates = useMemo(() => {
    const map = new Map<string, number | null>();
    analytics.all31LgaRows.forEach((row) => {
      map.set(row.lgaId, row.achievementRate);
    });
    return map;
  }, [analytics.all31LgaRows]);

  const rankedLgas = useMemo(() => {
    return rankPillarLgas(analytics.all31LgaRows, rankingMetric);
  }, [analytics.all31LgaRows, rankingMetric]);

  const filteredTableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    const filtered = analytics.all31LgaRows.filter((row) => {
      if (tableDistrict !== 'ALL' && row.senatorialDistrict !== tableDistrict) return false;
      if (tableReportingFilter !== 'ALL' && row.reportingStatus !== tableReportingFilter) return false;
      if (q) {
        return (
          row.lgaName.toLowerCase().includes(q) ||
          row.headquarters.toLowerCase().includes(q) ||
          row.senatorialDistrict.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'lgaName') {
        cmp = a.lgaName.localeCompare(b.lgaName);
      } else if (sortField === 'achievementRate') {
        cmp = (a.achievementRate ?? -1) - (b.achievementRate ?? -1);
      } else {
        cmp = Number(a[sortField]) - Number(b[sortField]);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [
    analytics.all31LgaRows,
    tableSearch,
    tableDistrict,
    tableReportingFilter,
    sortField,
    sortAsc,
  ]);

  const handleSortToggle = (field: TableSortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'lgaName');
    }
  };

  const formatTargetCellLabel = (row: PillarLgaRow): string => {
    if (analytics.targetSummary.status === 'auth_required') return 'Restricted';
    if (analytics.targetSummary.status === 'load_error') return 'Load error';
    if (row.targetIndicatorCount === 0) return 'No target';
    if (!row.targetCompatible) return 'Multi-indicator';
    if (row.achievementRate !== null) return `${row.achievementRate}%`;
    return 'Not rated';
  };

  const renderRankingMetricValue = (row: PillarLgaRow): string => {
    if (rankingMetric === 'activities') return `${row.authorizedActivityCount} acts`;
    if (rankingMetric === 'budget') return `₦${(row.budgetNgn / 1_000_000).toFixed(2)}M`;
    if (rankingMetric === 'female') return `${row.beneficiariesFemale.toLocaleString()} female`;
    if (rankingMetric === 'youth') return `${row.youthBeneficiaries.toLocaleString()} youth`;
    if (rankingMetric === 'achievement_rate') {
      return formatTargetCellLabel(row);
    }
    return `${row.beneficiariesTotal.toLocaleString()} (${row.beneficiarySharePct}%)`;
  };

  const renderStatusBadge = (row: PillarLgaRow) => {
    const label = LGA_REPORTING_STATUS_LABELS[row.reportingStatus];
    switch (row.reportingStatus) {
      case 'reported':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            <span>{label}</span>
          </span>
        );
      case 'pending_only':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800">
            <Clock className="w-3 h-3 shrink-0" />
            <span>
              {label} ({row.pendingCount})
            </span>
          </span>
        );
      case 'draft_only':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
            <FileEdit className="w-3 h-3 shrink-0 text-slate-500" />
            <span>
              {label} ({row.draftCount})
            </span>
          </span>
        );
      case 'rejected_only':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
            <XCircle className="w-3 h-3 shrink-0" />
            <span>
              {label} ({row.rejectedCount})
            </span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
            <MapPin className="w-3 h-3 shrink-0" />
            <span>{label}</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* INDIVIDUAL LGA PILLAR PROFILE PANEL */}
      {selectedLgaProfile && (
        <section
          id="pillar-lga-profile-panel"
          aria-label={`${selectedLgaProfile.lgaRow.lgaName} LGA Pillar Profile`}
          className="bg-white rounded-2xl border-2 border-[#0E6B4D] shadow-md overflow-hidden"
        >
          <div className="bg-[#093326] text-white px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#F59E0B]">
                Individual LGA Pillar Profile · {selectedLgaProfile.pillarName} ·{' '}
                {LGA_REPORTING_STATUS_LABELS[selectedLgaProfile.lgaRow.reportingStatus]}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold">
                {selectedLgaProfile.lgaRow.lgaName} Local Government Area
              </h2>
              <p className="text-xs text-emerald-100">
                HQ: {selectedLgaProfile.lgaRow.headquarters} ·{' '}
                {selectedLgaProfile.lgaRow.senatorialDistrict} · District Published:{' '}
                {selectedLgaProfile.districtPeerReportingCount} of{' '}
                {selectedLgaProfile.districtPeerCount} LGAs
              </p>
            </div>

            <button
              type="button"
              onClick={onCloseLgaProfile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#093326] hover:bg-emerald-50 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to 31-LGA Comparison</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            <p className="text-xs sm:text-sm text-slate-700 bg-[#FAF9F5] border border-[#ECEEE8] rounded-xl px-4 py-3 content-justified">
              {selectedLgaProfile.shareDescription}
            </p>

            {/* Scoped LGA KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Activities</span>
                <strong className="text-lg font-mono font-bold text-slate-950">
                  {selectedLgaProfile.lgaRow.publishedCount}
                </strong>
                {analytics.isAuthorizedOfficer &&
                  (selectedLgaProfile.lgaRow.pendingCount > 0 ||
                    selectedLgaProfile.lgaRow.draftCount > 0 ||
                    selectedLgaProfile.lgaRow.rejectedCount > 0) && (
                    <span className="text-[10px] text-amber-800 block">
                      {selectedLgaProfile.lgaRow.pendingCount > 0
                        ? `+${selectedLgaProfile.lgaRow.pendingCount} pending `
                        : ''}
                      {selectedLgaProfile.lgaRow.draftCount > 0
                        ? `+${selectedLgaProfile.lgaRow.draftCount} draft `
                        : ''}
                      {selectedLgaProfile.lgaRow.rejectedCount > 0
                        ? `+${selectedLgaProfile.lgaRow.rejectedCount} rejected`
                        : ''}
                    </span>
                  )}
              </div>

              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Beneficiaries</span>
                <strong className="text-lg font-mono font-bold text-[#0E6B4D]">
                  {selectedLgaProfile.lgaRow.beneficiariesTotal.toLocaleString()}
                </strong>
                <span className="text-[10px] text-slate-500 block">
                  {selectedLgaProfile.lgaRow.beneficiarySharePct}% of pillar
                </span>
              </div>

              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Female Reach</span>
                <strong className="text-lg font-mono font-bold text-slate-900">
                  {selectedLgaProfile.lgaRow.beneficiariesFemale.toLocaleString()}
                </strong>
                <span className="text-[10px] text-slate-500 block">
                  {selectedLgaProfile.lgaRow.femaleSharePct}% female
                </span>
              </div>

              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Youth Reach</span>
                <strong className="text-lg font-mono font-bold text-slate-900">
                  {selectedLgaProfile.lgaRow.youthBeneficiaries.toLocaleString()}
                </strong>
                <span className="text-[10px] text-slate-500 block">
                  {selectedLgaProfile.lgaRow.youthSharePct}% youth
                </span>
              </div>

              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Reported Budget</span>
                <strong className="text-lg font-mono font-bold text-slate-900">
                  ₦{(selectedLgaProfile.lgaRow.budgetNgn / 1_000_000).toFixed(2)}M
                </strong>
              </div>

              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3">
                <span className="text-[11px] text-slate-500 block">Target Achievement</span>
                <strong className="text-sm font-mono font-bold text-slate-900 block mt-0.5">
                  {formatTargetCellLabel(selectedLgaProfile.lgaRow)}
                </strong>
                {analytics.isAuthorizedOfficer &&
                  !selectedLgaProfile.lgaRow.targetCompatible &&
                  selectedLgaProfile.lgaRow.targetIndicatorCount > 1 && (
                    <span className="text-[10px] text-slate-500 block">
                      {selectedLgaProfile.lgaRow.targetIndicatorCount} distinct indicators below
                    </span>
                  )}
              </div>
            </div>

            {/* Per-indicator LGA target breakdown when authorized */}
            {analytics.isAuthorizedOfficer && selectedLgaProfile.targetRows.length > 0 && (
              <div className="rounded-xl border border-[#ECEEE8] bg-[#FAF9F5] p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D]">
                  Approved Indicator Targets for {selectedLgaProfile.lgaRow.lgaName} ({selectedLgaProfile.targetRows.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {selectedLgaProfile.targetRows.map((t, idx) => {
                    const unit = resolveTargetUnit(t);
                    const tier = resolveTargetAchievementTier(t);
                    return (
                      <div
                        key={`${t.indicator_code}-${t.reporting_year}-${idx}`}
                        className="bg-white rounded-lg border border-[#E3E6DF] p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#0E6B4D]">
                            {t.indicator_code} ({t.reporting_year})
                          </span>
                          <span className="font-mono font-bold text-slate-900">
                            {t.achievement_rate !== null && t.achievement_rate !== undefined
                              ? `${Number(t.achievement_rate).toFixed(1)}%`
                              : tier === 'compare_to_target'
                              ? 'Maintain'
                              : tier === 'target_zero_review'
                              ? 'Zero Target'
                              : 'No data'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 truncate" title={t.indicator_name}>
                          {t.indicator_name || t.indicator_code}
                        </div>
                        <div className="text-[11px] font-mono text-slate-700">
                          Target: {Number(t.target_value).toLocaleString()} {unit} · Actual:{' '}
                          {t.actual_value !== null && t.actual_value !== undefined
                            ? `${Number(t.actual_value).toLocaleString()} ${unit}`
                            : 'No data'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {analytics.isAuthorizedOfficer && analytics.targetSummary.status === 'load_error' && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
                <span>Target performance records failed to load for this LGA profile.</span>
              </div>
            )}

            {/* Scoped LGA Activities */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  {selectedLgaProfile.lgaRow.lgaName} Activities in {selectedLgaProfile.pillarName} (
                  {selectedLgaProfile.activities.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  {selectedLgaProfile.measurements.length} linked measurement(s)
                </span>
              </div>

              {selectedLgaProfile.activities.length > 0 ? (
                <div className="divide-y divide-[#ECEEE8] border border-[#E3E6DF] rounded-xl overflow-hidden">
                  {selectedLgaProfile.activities.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onViewActivity(act)}
                      className="w-full px-4 py-3 text-left bg-white hover:bg-[#FAF9F5] flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer group"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#0E6B4D] truncate">
                          {act.title}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                          <span>{act.community || selectedLgaProfile.lgaRow.lgaName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{act.status}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">
                            {act.completionDate || act.startDate || 'Date N/A'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-mono font-bold text-[#0E6B4D]">
                          {act.beneficiariesTotal.toLocaleString()} reached
                        </span>
                        <Eye className="w-4 h-4 text-slate-400 group-hover:text-[#0E6B4D]" />
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5] p-5 text-center text-xs text-slate-600">
                  {selectedLgaProfile.lgaRow.lgaName} LGA currently has 0 qualifying records under{' '}
                  {selectedLgaProfile.pillarName} for the active filter parameters.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* SECTION F: Pillar-Specific Geographic Performance Map */}
      <section aria-label="Pillar geographic performance map">
        <AkwaIbomStateMap
          activities={analytics.filteredActivities}
          selectedLgaId={selectedMapLgaId}
          onSelectLga={onSelectMapLga}
          onViewActivity={onViewActivity}
          lockedPillar={{
            code: analytics.pillarId,
            name: analytics.pillarName,
            color: analytics.pillarColor,
          }}
          lgaAchievementRates={analytics.isAuthorizedOfficer ? lgaAchievementRates : undefined}
          onInspectLgaProfile={onInspectLgaProfile}
        />
      </section>

      {/* SECTION E + D: Interactive Ranking Sidebar + Full 31-LGA Comparison Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* SECTION E: LGA Contribution Ranking (4 cols) */}
        <section className="xl:col-span-4 bg-white rounded-2xl border border-[#E3E6DF] p-5 shadow-sm space-y-4">
          <div className="space-y-1 border-b border-[#ECEEE8] pb-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              <span>Section E · LGA Contribution Ranking</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Pillar Ranking Across Councils
            </h2>
          </div>

          <div>
            <label htmlFor="pillar-ranking-metric" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Rank LGAs By Metric
            </label>
            <select
              id="pillar-ranking-metric"
              value={rankingMetric}
              onChange={(e) => setRankingMetric(e.target.value as PillarRankingMetric)}
              className="w-full text-xs px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            >
              <option value="beneficiaries">Total Reported Beneficiaries</option>
              <option value="activities">Recorded Activities Count</option>
              {analytics.isAuthorizedOfficer && (
                <option value="achievement_rate">Target Achievement Rate (%)</option>
              )}
              <option value="budget">Total Reported Budget (NGN)</option>
              <option value="female">Female Participation Count</option>
              <option value="youth">Youth Participation Count</option>
              <option value="lowest_reporting">Lowest Reach (Among Published Councils)</option>
            </select>
          </div>

          <div className="divide-y divide-[#ECEEE8] border border-[#ECEEE8] rounded-xl overflow-hidden max-h-[430px] overflow-y-auto">
            {rankedLgas.length > 0 ? (
              rankedLgas.map((row, idx) => (
                <button
                  key={row.lgaId}
                  type="button"
                  onClick={() => onInspectLgaProfile(row.lgaId)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#FAF9F5] transition-colors flex items-center justify-between gap-2 cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-6 h-6 rounded-lg font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${
                        idx < 3 && rankingMetric !== 'lowest_reporting'
                          ? 'bg-[#093326] text-[#F59E0B]'
                          : 'bg-[#FAF9F5] text-slate-600 border border-[#E3E6DF]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 group-hover:text-[#0E6B4D] truncate">
                        {row.lgaName}
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">
                        {row.senatorialDistrict.split(' ')[0]} ·{' '}
                        {row.reportingStatus === 'reported'
                          ? `${row.publishedCount} published`
                          : LGA_REPORTING_STATUS_LABELS[row.reportingStatus]}
                      </div>
                    </div>
                  </div>

                  <span className="text-xs font-mono tabular-nums font-bold text-[#0E6B4D] shrink-0">
                    {renderRankingMetricValue(row)}
                  </span>
                </button>
              ))
            ) : (
              <div className="p-6 text-center text-xs text-slate-500">
                No reporting LGAs match this ranking view yet.
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-snug text-justified">
            Rankings reflect absolute reported volume under {analytics.pillarName} and should be
            interpreted alongside council population size and reporting status.
          </p>
        </section>

        {/* SECTION D: Full 31-LGA Comparison Table (8 cols) */}
        <section className="xl:col-span-8 bg-white rounded-2xl border border-[#E3E6DF] p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#ECEEE8] pb-3.5">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
                <Table2 className="w-3.5 h-3.5" />
                <span>Section D · Complete 31-LGA Contribution Matrix</span>
              </div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                All 31 Local Government Areas ({filteredTableRows.length} shown)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Filter 31 LGAs…"
                  aria-label="Filter 31 LGA table"
                  className="text-xs pl-8 pr-3 py-1.5 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] w-40 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
                />
              </div>

              <select
                aria-label="Filter 31 LGA table by district"
                value={tableDistrict}
                onChange={(e) => setTableDistrict(e.target.value as 'ALL' | SenatorialDistrict)}
                className="text-xs px-2.5 py-1.5 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-700 font-medium"
              >
                <option value="ALL">All Districts</option>
                <option value="Uyo (Akwa Ibom North-East)">Uyo NE</option>
                <option value="Ikot Ekpene (Akwa Ibom North-West)">Ikot Ekpene NW</option>
                <option value="Eket (Akwa Ibom South)">Eket South</option>
              </select>

              <select
                aria-label="Filter 31 LGA table by reporting status"
                value={tableReportingFilter}
                onChange={(e) =>
                  setTableReportingFilter(e.target.value as 'ALL' | LgaReportingStatus)
                }
                className="text-xs px-2.5 py-1.5 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] text-slate-700 font-medium"
              >
                <option value="ALL">All Reporting States</option>
                <option value="reported">Published Report</option>
                {analytics.isAuthorizedOfficer && (
                  <>
                    <option value="pending_only">Pending Approval</option>
                    <option value="draft_only">Draft Only</option>
                    <option value="rejected_only">Rejected Only</option>
                  </>
                )}
                <option value="no_activity">No Activity</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[780px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Rank</th>
                  <th className="py-2.5 pr-3">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('lgaName')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>LGA</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3">Reporting Status</th>
                  <th className="py-2.5 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('publishedCount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Published</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('beneficiariesTotal')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Beneficiaries</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('beneficiarySharePct')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Share %</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('femaleSharePct')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Female %</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSortToggle('budgetNgn')}
                      className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                    >
                      <span>Budget (₦)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  {analytics.isAuthorizedOfficer && (
                    <th className="py-2.5 pr-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSortToggle('achievementRate')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Target %</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                  )}
                  <th className="py-2.5 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE8]">
                {filteredTableRows.map((row) => {
                  const isZero = row.reportingStatus === 'no_activity';
                  return (
                    <tr
                      key={row.lgaId}
                      className={`hover:bg-[#FAF9F5] transition-colors ${
                        isZero ? 'text-slate-500 bg-slate-50/40' : 'text-slate-800'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-mono tabular-nums font-bold text-slate-600">
                        {row.rankByBeneficiaries !== null ? `#${row.rankByBeneficiaries}` : '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-slate-900">{row.lgaName}</div>
                        <div className="text-[10.5px] text-slate-500">
                          {row.senatorialDistrict.split(' ')[0]} District
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        {renderStatusBadge(row)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {row.publishedCount}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-[#0E6B4D]">
                        {row.beneficiariesTotal.toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {row.beneficiarySharePct}%
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {row.beneficiariesFemale + row.beneficiariesMale > 0
                          ? `${row.femaleSharePct}%`
                          : '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {row.budgetNgn > 0 ? `₦${(row.budgetNgn / 1_000_000).toFixed(2)}M` : '₦0'}
                      </td>
                      {analytics.isAuthorizedOfficer && (
                        <td
                          className="py-2.5 pr-3 text-right font-mono tabular-nums"
                          title={row.targetNonComparabilityReason || undefined}
                        >
                          {formatTargetCellLabel(row)}
                        </td>
                      )}
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectLgaProfile(row.lgaId)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:border-[#0E6B4D] hover:text-[#0E6B4D] text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <span>Inspect</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECEEE8] text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#0E6B4D]" />
              <span>
                Share % is calculated strictly out of {analytics.pillarName} pillar total (
                {analytics.totalBeneficiaries.toLocaleString()} participant reach).
              </span>
            </span>
            <span>Click any LGA row to inspect its dedicated Pillar Profile.</span>
          </div>
        </section>
      </div>
    </div>
  );
};

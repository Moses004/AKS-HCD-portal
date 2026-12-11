import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Compass,
  Eye,
  Lightbulb,
  Search,
  Target,
} from 'lucide-react';
import { HCDActivity } from '../../types';
import {
  getCrossCuttingSegmentLabel,
  PillarDashboardAnalytics,
} from '../../utils/pillarAnalytics';

interface PillarActivityAndInsightsProps {
  analytics: PillarDashboardAnalytics;
  onViewActivity: (activity: HCDActivity) => void;
}

type ActSortKey = 'date' | 'beneficiaries' | 'budget' | 'title' | 'lga';

const PAGE_SIZE = 10;

export const PillarActivityAndInsights: React.FC<PillarActivityAndInsightsProps> = ({
  analytics,
  onViewActivity,
}) => {
  const [localSearch, setLocalSearch] = useState('');
  const [sortKey, setSortKey] = useState<ActSortKey>('date');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);

  const sortedActivities = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    const filtered = q
      ? analytics.filteredActivities.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.lgaName.toLowerCase().includes(q) ||
            (a.community || '').toLowerCase().includes(q) ||
            (a.leadOfficer || '').toLowerCase().includes(q)
        )
      : analytics.filteredActivities;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'beneficiaries') {
        cmp = (a.beneficiariesTotal || 0) - (b.beneficiariesTotal || 0);
      } else if (sortKey === 'budget') {
        cmp = (a.budgetNgn || 0) - (b.budgetNgn || 0);
      } else if (sortKey === 'title') {
        cmp = a.title.localeCompare(b.title);
      } else if (sortKey === 'lga') {
        cmp = a.lgaName.localeCompare(b.lgaName);
      } else {
        const dA = a.completionDate || a.startDate || a.createdAt || '';
        const dB = b.completionDate || b.startDate || b.createdAt || '';
        cmp = dA.localeCompare(dB);
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [analytics.filteredActivities, localSearch, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedActivities.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = sortedActivities.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleSort = (nextKey: ActSortKey) => {
    setPage(1);
    if (sortKey === nextKey) {
      setSortAsc((p) => !p);
    } else {
      setSortKey(nextKey);
      setSortAsc(nextKey === 'title' || nextKey === 'lga');
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION G: Activity & Project Performance Register */}
      <section className="bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#ECEEE8] pb-3.5">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Section G · Activity &amp; Project Performance Register</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
              {analytics.pillarName} Interventions ({sortedActivities.length})
            </h2>
            <p className="text-[11px] text-slate-500 text-justified">
              Click any row to open the verified evidence dossier modal. Responsible party lists the recorded LGA Focal Officer (no separate State MDA column exists on grassroots activity rows).
            </p>
          </div>

          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search register…"
              aria-label="Search pillar activity register"
              className="w-full text-xs pl-8 pr-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
            />
          </div>
        </div>

        {pageItems.length > 0 ? (
          <>
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E3E6DF] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('title')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Activity / Project</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('lga')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>LGA &amp; Focal Officer</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('date')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Timeline</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('beneficiaries')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Beneficiaries (M/F/Y)</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pr-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('budget')}
                        className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                      >
                        <span>Budget (₦)</span>
                        <ArrowUpDown className="w-3 h-3" />
                      </button>
                    </th>
                    <th className="py-2.5 pr-3">Status</th>
                    <th className="py-2.5 text-right">Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE8]">
                  {pageItems.map((act) => (
                    <tr
                      key={act.id}
                      className="hover:bg-[#FAF9F5] transition-colors text-slate-800"
                    >
                      <td className="py-3 pr-3 max-w-[260px]">
                        <div className="font-bold text-slate-900 truncate" title={act.title}>
                          {act.title}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {act.community || act.lgaName}
                          {act.pillarSegment
                            ? ` · ${getCrossCuttingSegmentLabel(act.pillarSegment)}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-slate-800">{act.lgaName}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[160px]">
                          {act.leadOfficer || 'LGA Desk Officer'}
                        </div>
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {act.completionDate || act.startDate || 'Not dated'}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        <div className="font-mono tabular-nums font-bold text-[#0E6B4D]">
                          {act.beneficiariesTotal.toLocaleString()}
                        </div>
                        <div className="text-[10.5px] font-mono tabular-nums text-slate-500">
                          {act.beneficiariesMale}/{act.beneficiariesFemale}/{act.youthBeneficiaries}
                        </div>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {act.budgetNgn > 0 ? `₦${act.budgetNgn.toLocaleString()}` : '₦0'}
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            act.status === 'PUBLISHED'
                              ? 'text-emerald-800'
                              : act.status === 'PENDING_APPROVAL'
                              ? 'text-amber-800'
                              : 'text-slate-600'
                          }`}
                        >
                          {act.status}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onViewActivity(act)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F5] hover:bg-emerald-50 border border-[#E3E6DF] hover:border-[#0E6B4D] text-[11px] font-semibold text-slate-800 hover:text-[#0E6B4D] transition-colors cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Open</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#ECEEE8] text-xs">
                <span className="text-slate-600 font-mono tabular-nums">
                  Page {safePage} of {totalPages} ({sortedActivities.length} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E6DF] bg-white disabled:opacity-40 font-semibold cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E3E6DF] bg-white disabled:opacity-40 font-semibold cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5] p-8 text-center text-xs text-slate-600">
            No {analytics.pillarName} activities match your current search and filter criteria.
          </div>
        )}
      </section>

      {/* Authorized Official Target vs Actual Performance Rows */}
      {analytics.isAuthorizedOfficer && analytics.targetSummary.rows.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[#ECEEE8] pb-3">
            <div className="space-y-0.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5" />
                <span>Authorized Governance · Official Indicator Target Matrix</span>
              </div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                Approved LGA Targets vs Measured Actuals ({analytics.targetSummary.rows.length})
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full min-w-[680px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E6DF] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">LGA</th>
                  <th className="py-2 pr-3">Indicator</th>
                  <th className="py-2 pr-3">Year</th>
                  <th className="py-2 pr-3 text-right">Target</th>
                  <th className="py-2 pr-3 text-right">Measured Actual</th>
                  <th className="py-2 text-right">Achievement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE8]">
                {analytics.targetSummary.rows.slice(0, 15).map((row, i) => (
                  <tr key={`${row.lga_id}-${row.indicator_code}-${i}`} className="text-slate-800">
                    <td className="py-2.5 pr-3 font-semibold">{row.lga_name}</td>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-[11px] font-bold text-[#0E6B4D]">
                        {row.indicator_code}
                      </span>{' '}
                      <span className="text-slate-600">{row.indicator_name || ''}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono">{row.reporting_year}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {Number(row.target_value).toLocaleString()} {row.measurement_unit}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {row.actual_value !== null && row.actual_value !== undefined
                        ? `${Number(row.actual_value).toLocaleString()} ${row.measurement_unit}`
                        : 'No measured data'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-bold text-[#0E6B4D]">
                      {row.achievement_rate !== null && row.achievement_rate !== undefined
                        ? `${Number(row.achievement_rate).toFixed(1)}%`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SECTION J: Statistical Insights vs Action Recommendations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm space-y-3">
          <div className="space-y-1 border-b border-[#ECEEE8] pb-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              <span>Section J1 · Factual Statistical Findings</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Empirical Observations From Computed Data
            </h2>
          </div>

          <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
            {analytics.insights.factualFindings.map((finding, idx) => (
              <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                <span className="w-5 h-5 rounded-md bg-emerald-50 border border-emerald-200 text-[#0E6B4D] font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="content-justified">{finding}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm space-y-3">
          <div className="space-y-1 border-b border-[#ECEEE8] pb-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#B45309] flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5" />
              <span>Section J2 · Recommended Governance Actions</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Decision-Support Next Steps
            </h2>
          </div>

          {analytics.insights.actionRecommendations.length > 0 ? (
            <ul className="space-y-2.5 text-xs sm:text-sm text-slate-700">
              {analytics.insights.actionRecommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="w-5 h-5 rounded-md bg-amber-50 border border-amber-200 text-[#B45309] font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span className="content-justified">{rec}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed text-justified">
              Coverage, gender equity, and target configuration benchmarks appear healthy for the active filter slice.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};

import React from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { Users, CalendarClock, Wallet, Info } from 'lucide-react';
import { PillarDashboardAnalytics } from '../../utils/pillarAnalytics';

interface PillarDemographicAndBudgetChartsProps {
  analytics: PillarDashboardAnalytics;
  onInspectLgaProfile: (lgaId: string) => void;
}

const formatNaira = (amount: number): string => {
  if (amount >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(2)}M`;
  return `₦${amount.toLocaleString()}`;
};

export const PillarDemographicAndBudgetCharts: React.FC<
  PillarDemographicAndBudgetChartsProps
> = ({ analytics, onInspectLgaProfile }) => {
  const { demographicSummary, all31LgaRows, timeSeries, budgetAnalysis } = analytics;

  const genderPieData = React.useMemo(() => {
    const items = [
      { name: 'Male', value: demographicSummary.male, color: '#0E6B4D' },
      { name: 'Female', value: demographicSummary.female, color: '#D95D39' },
    ];
    if (demographicSummary.unspecifiedGenderRemainder > 0) {
      items.push({
        name: 'Unspecified Gender',
        value: demographicSummary.unspecifiedGenderRemainder,
        color: '#94A3B8',
      });
    }
    return items.filter((d) => d.value > 0);
  }, [demographicSummary]);

  const youthStackedData = React.useMemo(() => {
    if (demographicSummary.totalBeneficiaries === 0) return [];
    if (demographicSummary.youthOverflowWarning) {
      return [
        {
          label: 'Demographic Split',
          youth: demographicSummary.youth,
          remainder: 0,
        },
      ];
    }
    return [
      {
        label: 'Demographic Split',
        youth: demographicSummary.youth,
        remainder: demographicSummary.nonYouthRemainder ?? 0,
      },
    ];
  }, [demographicSummary]);

  const topLgaDistribution = React.useMemo(() => {
    return all31LgaRows
      .filter((r) => r.beneficiariesTotal > 0)
      .slice(0, 10)
      .map((r) => ({
        lgaId: r.lgaId,
        name: r.lgaName,
        beneficiaries: r.beneficiariesTotal,
        female: r.beneficiariesFemale,
        male: r.beneficiariesMale,
      }));
  }, [all31LgaRows]);

  const hasMultiPeriodHistory = timeSeries.length >= 2;

  return (
    <div className="space-y-6">
      {/* SECTION C: Beneficiary Demographic Analysis */}
      <section className="bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-[#ECEEE8] pb-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Section C · Beneficiary Demographic Intelligence</span>
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
              Gender Parity, Youth Reach &amp; Council Concentration
            </h2>
          </div>

          <p className="text-[11px] text-slate-500 max-w-md flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0 mt-0.5" />
            <span className="content-justified">{demographicSummary.beneficiaryCountsNote}</span>
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* C1: Gender Donut + Youth Share Card (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Gender Donut */}
            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-4 flex-1 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-xs font-bold text-slate-900">Male vs Female Distribution</h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-600">
                  {demographicSummary.femalePctOfGendered}% Female
                </span>
              </div>

              {genderPieData.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-3">
                  <div className="h-[170px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={genderPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={44}
                          outerRadius={68}
                          paddingAngle={2}
                        >
                          {genderPieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val: any) => [
                            `${Number(val).toLocaleString()} participants`,
                            '',
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 text-xs">
                    {genderPieData.map((item) => (
                      <div key={item.name} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-slate-700 font-medium">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span>{item.name}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {item.value.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-slate-500">
                  No gender-disaggregated beneficiary data available for the active filter scope.
                </div>
              )}
            </div>

            {/* Youth Stacked Composition */}
            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900">
                  Youth Share vs Non-Youth Remainder
                </h3>
                <span className="text-[11px] font-mono tabular-nums font-bold text-[#0E6B4D]">
                  {demographicSummary.youthPctOfTotal}% Youth
                </span>
              </div>

              {youthStackedData.length > 0 ? (
                <>
                  <div className="h-[68px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={youthStackedData} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="label" hide />
                        <Tooltip
                          formatter={(val: any, name: any) => [
                            `${Number(val).toLocaleString()} reach`,
                            String(name),
                          ]}
                        />
                        <Bar dataKey="youth" name="Youth Beneficiaries" stackId="demo" fill="#E59A1A" radius={[4, 0, 0, 4]} barSize={20} />
                        <Bar dataKey="remainder" name="Remaining Beneficiaries" stackId="demo" fill="#093326" radius={[0, 4, 4, 0]} barSize={20} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                    <span>Youth: {demographicSummary.youth.toLocaleString()}</span>
                    <span>
                      {demographicSummary.nonYouthRemainder !== null
                        ? `Other Age Groups: ${demographicSummary.nonYouthRemainder.toLocaleString()}`
                        : 'Youth exceeds total — review source records'}
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 py-2">
                  No recorded beneficiary totals for youth proportion calculation.
                </p>
              )}
            </div>
          </div>

          {/* C2: Top Reporting LGAs Horizontal Distribution Chart (7 cols) */}
          <div className="lg:col-span-7 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-4 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-900">
                  Beneficiary Distribution Across Top Reporting LGAs
                </h3>
                <p className="text-[11px] text-slate-500 text-justified">
                  Showing up to top 10 reporting councils in {analytics.pillarName} (click any bar or council below to open its profile)
                </p>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-slate-600">
                {topLgaDistribution.length} of 31 Reporting
              </span>
            </div>

            {topLgaDistribution.length > 0 ? (
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topLgaDistribution}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E6DF" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={106}
                      tick={{ fontSize: 11, fill: '#0F172A', fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(14, 107, 77, 0.06)' }}
                      formatter={(val: any, name: any) => [
                        `${Number(val).toLocaleString()}`,
                        String(name),
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="female"
                      name="Female"
                      stackId="g"
                      fill="#D95D39"
                      barSize={16}
                      onClick={(entry: any) => {
                        if (entry?.lgaId) onInspectLgaProfile(entry.lgaId);
                      }}
                      className="cursor-pointer"
                    />
                    <Bar
                      dataKey="male"
                      name="Male"
                      stackId="g"
                      fill="#0E6B4D"
                      radius={[0, 4, 4, 0]}
                      barSize={16}
                      onClick={(entry: any) => {
                        if (entry?.lgaId) onInspectLgaProfile(entry.lgaId);
                      }}
                      className="cursor-pointer"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="py-20 text-center text-xs text-slate-500">
                No LGAs have qualifying participant reach under the active filters.
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION H & I: Performance Over Time + Budget & Financial Analysis */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        {/* SECTION H: Historical Trend & Period Comparison (7 cols) */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#ECEEE8] pb-3.5">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Section H · Performance &amp; Demographic Trends Over Time</span>
              </div>
              <h2 className="font-display text-lg font-bold text-slate-950">
                Recorded Monthly Progression
              </h2>
            </div>

            {analytics.periodOverPeriodDelta && (
              <div className="text-right text-[11px] bg-[#FAF9F5] border border-[#ECEEE8] rounded-xl px-3 py-1.5">
                <div className="text-slate-500">Latest Period Delta</div>
                <div className="font-mono font-bold text-[#0E6B4D]">
                  {analytics.periodOverPeriodDelta.previousPeriodLabel} →{' '}
                  {analytics.periodOverPeriodDelta.currentPeriodLabel}
                </div>
              </div>
            )}
          </div>

          {hasMultiPeriodHistory ? (
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timeSeries} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE8" />
                  <XAxis dataKey="periodLabel" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 10, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="beneficiariesTotal"
                    name="Total Reach"
                    stroke="#093326"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="beneficiariesFemale"
                    name="Female"
                    stroke="#D95D39"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="youthBeneficiaries"
                    name="Youth"
                    stroke="#E59A1A"
                    strokeWidth={2}
                    dot={{ r: 2.5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5]/70 p-6 flex flex-col items-center justify-center text-center space-y-2 min-h-[210px]">
              <CalendarClock className="w-6 h-6 text-slate-400" />
              <div className="text-xs font-bold text-slate-800">
                Historical Multi-Period Trend Comparison Not Yet Available
              </div>
              <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                {analytics.historicalTrendNote}
              </p>
              {timeSeries.length === 1 && (
                <div className="text-[11px] font-mono text-[#0E6B4D] bg-white border border-[#E3E6DF] rounded-lg px-3 py-1.5 mt-1">
                  Single recorded period: {timeSeries[0].periodLabel} · {timeSeries[0].activityCount}{' '}
                  activities · {timeSeries[0].beneficiariesTotal.toLocaleString()} reach
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-slate-500 pt-1 border-t border-[#ECEEE8] content-justified">
            {analytics.historicalTrendNote}
          </p>
        </section>

        {/* SECTION I: Budget & Financial Resource Analysis (5 cols) */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#E3E6DF] p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
          <div className="space-y-1 border-b border-[#ECEEE8] pb-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B4D] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5" />
              <span>Section I · Budget &amp; Financial Disclosure</span>
            </div>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Reported Budget, Allocation &amp; Utilization
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3.5">
              <span className="text-[11px] text-slate-500 block">Total Reported Budget</span>
              <span className="text-lg font-bold font-mono tabular-nums text-[#0E6B4D]">
                {formatNaira(budgetAnalysis.totalReportedBudget)}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5">
                Across {budgetAnalysis.reportedBudgetActivityCount} funded record(s)
              </span>
            </div>

            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3.5">
              <span className="text-[11px] text-slate-500 block">Budget per Beneficiary</span>
              <span className="text-lg font-bold font-mono tabular-nums text-slate-950">
                {budgetAnalysis.budgetPerBeneficiary !== null
                  ? `₦${budgetAnalysis.budgetPerBeneficiary.toLocaleString()}`
                  : 'Not Available'}
              </span>
              <span className="text-[10.5px] text-slate-500 block mt-0.5">
                Reported budget ÷ participant reach
              </span>
            </div>

            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3.5">
              <span className="text-[11px] text-slate-500 block">Approved Allocation</span>
              <span className="text-sm font-bold font-mono tabular-nums text-slate-900 block mt-1">
                {budgetAnalysis.approvedAllocation !== null
                  ? formatNaira(budgetAnalysis.approvedAllocation)
                  : 'Not Available'}
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Verified budget ceiling
              </span>
            </div>

            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] p-3.5">
              <span className="text-[11px] text-slate-500 block">Actual Expenditure</span>
              <span className="text-sm font-bold font-mono tabular-nums text-slate-900 block mt-1">
                {budgetAnalysis.actualExpenditure !== null
                  ? formatNaira(budgetAnalysis.actualExpenditure)
                  : 'Not Available'}
              </span>
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Verified drawdown spend
              </span>
            </div>

            <div className="sm:col-span-2 rounded-xl bg-emerald-50/60 border border-emerald-200/80 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold text-emerald-950 block">
                  Financial Utilization Rate (Actual ÷ Approved)
                </span>
                <span className="text-[10px] text-emerald-800/80 block">
                  Calculated strictly as Actual Expenditure / Approved Allocation × 100
                </span>
              </div>
              <span className="text-lg font-bold font-mono tabular-nums text-[#0E6B4D]">
                {budgetAnalysis.utilizationRatePct !== null
                  ? `${budgetAnalysis.utilizationRatePct}%`
                  : 'Not Available'}
              </span>
            </div>
          </div>

          {budgetAnalysis.perLgaBudgetBreakdown.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-900">
                Top Councils by Reported Pillar Budget
              </div>
              <div className="divide-y divide-[#ECEEE8] border border-[#ECEEE8] rounded-xl overflow-hidden max-h-[156px] overflow-y-auto">
                {budgetAnalysis.perLgaBudgetBreakdown.slice(0, 6).map((b) => (
                  <button
                    key={b.lgaId}
                    type="button"
                    onClick={() => onInspectLgaProfile(b.lgaId)}
                    className="w-full px-3 py-2 text-left text-xs hover:bg-[#FAF9F5] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="font-semibold text-slate-800 truncate">{b.lgaName}</span>
                    <span className="font-mono tabular-nums text-[#0E6B4D] font-bold shrink-0">
                      {formatNaira(b.budgetNgn)} ({b.shareOfBudgetPct}%)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 pt-1 border-t border-[#ECEEE8] leading-snug content-justified">
            {budgetAnalysis.financialAvailabilityNote}
          </p>
        </section>
      </div>
    </div>
  );
};

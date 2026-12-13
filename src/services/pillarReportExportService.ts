import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  drawPdfOfficialHeader,
  stampPdfOfficialFooters,
} from '../utils/reportLogoHelper';
import { sanitizeSpreadsheetCell } from './lgaReportExportService';
import {
  getCrossCuttingSegmentLabel,
  LGA_REPORTING_STATUS_LABELS,
  PillarDashboardAnalytics,
  PillarDashboardFilters,
  resolveTargetUnit,
} from '../utils/pillarAnalytics';

const formatCsvField = (value: unknown): string => {
  const sanitized = sanitizeSpreadsheetCell(value);
  if (typeof sanitized === 'number') return String(sanitized);
  return `"${String(sanitized).replace(/"/g, '""')}"`;
};

const buildFilterSummaryString = (filters: PillarDashboardFilters): string => {
  const parts: string[] = [];
  parts.push(`Year: ${filters.year === 'ALL' ? 'All Years' : filters.year}`);
  parts.push(`Quarter: ${filters.quarter === 'ALL' ? 'All Quarters' : filters.quarter}`);
  parts.push(
    `Senatorial District: ${
      filters.senatorialDistrict === 'ALL' ? 'All 3 Districts' : filters.senatorialDistrict
    }`
  );
  parts.push(`LGA: ${filters.lgaId === 'ALL' ? 'All 31 LGAs' : filters.lgaId}`);
  parts.push(`Status: ${filters.status === 'ALL' ? 'Authorized Default' : filters.status}`);
  parts.push(`Demographic Focus: ${filters.demographicFocus}`);
  if (filters.crossCuttingSegment !== 'ALL') {
    parts.push(`Cross-Cutting: ${getCrossCuttingSegmentLabel(filters.crossCuttingSegment)}`);
  }
  if (filters.searchQuery.trim()) {
    parts.push(`Query: "${filters.searchQuery.trim()}"`);
  }
  return parts.join(' | ');
};

const formatTargetSummaryValue = (analytics: PillarDashboardAnalytics): string => {
  const ts = analytics.targetSummary;
  if (ts.status === 'auth_required') return 'Restricted (Requires Sign-In)';
  if (ts.status === 'load_error') return `Request failed (${ts.errorMessage || 'Unavailable'})`;
  if (ts.status === 'no_targets_set') return 'No target configured';
  if (!ts.compatible) {
    return `Per-indicator only (${ts.indicatorCount} indicators across ${ts.lgasWithTargetsCount} LGAs; aggregate omitted)`;
  }
  return ts.achievementRate !== null
    ? `${ts.achievementRate}% (${ts.lgasWithTargetsCount} LGAs)`
    : `Not rated (${ts.lgasWithTargetsCount} LGAs)`;
};

/**
 * Pure CSV content generator so export output and formula-injection sanitization
 * can also be verified in automated Node unit tests.
 */
export const buildPillarCsvContent = (
  analytics: PillarDashboardAnalytics,
  filters: PillarDashboardFilters
): string => {
  const filterMeta = buildFilterSummaryString(filters);
  const generatedAt = new Date().toISOString();

  const headers = [
    'Pillar Code',
    'Pillar Name',
    'LGA ID',
    'LGA Name',
    'Senatorial District',
    'Reporting Status',
    'Published Activities',
    ...(analytics.isAuthorizedOfficer
      ? ['Authorized Total Activities', 'Pending Approval', 'Draft', 'Rejected']
      : []),
    'Reported Beneficiaries (Participant Reach)',
    'Male Beneficiaries',
    'Female Beneficiaries',
    'Youth Beneficiaries',
    'Share of Pillar Reach (%)',
    'Reported Budget (NGN)',
    'Budget per Beneficiary (NGN)',
    ...(analytics.isAuthorizedOfficer
      ? ['Approved Target', 'Target Compatibility / Scope', 'Achievement Rate (%)']
      : []),
    'Latest Activity Date',
    'Filter Context',
    'Generated At (UTC)',
  ];

  const rows = analytics.all31LgaRows.map((row) => {
    const lgaUnits = Array.from(
      new Set(
        analytics.targetSummary.rows
          .filter((t) => t.lga_id === row.lgaId)
          .map((t) => resolveTargetUnit(t))
          .filter(Boolean)
      )
    );
    const unitSuffix = lgaUnits.length === 1 ? ` ${lgaUnits[0]}` : '';

    const authorizedTargetCols: Array<string | number> = (() => {
      if (!analytics.isAuthorizedOfficer) return [];
      if (analytics.targetSummary.status === 'load_error') {
        return [
          formatCsvField('Request failed'),
          formatCsvField(analytics.targetSummary.errorMessage || 'Target request failed'),
          formatCsvField('Request failed'),
        ];
      }
      if (row.targetIndicatorCount === 0) {
        return [
          formatCsvField('No target configured'),
          formatCsvField('No target configured'),
          formatCsvField('No target configured'),
        ];
      }
      if (!row.targetCompatible) {
        return [
          formatCsvField(`Multi-indicator (${row.targetIndicatorCount})`),
          formatCsvField(row.targetNonComparabilityReason || 'Non-comparable across indicators'),
          formatCsvField('Non-comparable (multi-indicator)'),
        ];
      }
      return [
        row.targetValue !== null
          ? formatCsvField(`${row.targetValue}${unitSuffix}`)
          : formatCsvField('Not additive'),
        formatCsvField(`Compatible (${row.targetIndicatorCount} indicator)`),
        row.achievementRate !== null ? row.achievementRate : formatCsvField('Not rated'),
      ];
    })();

    const base = [
      formatCsvField(analytics.pillarId),
      formatCsvField(analytics.pillarName),
      formatCsvField(row.lgaId),
      formatCsvField(row.lgaName),
      formatCsvField(row.senatorialDistrict),
      formatCsvField(LGA_REPORTING_STATUS_LABELS[row.reportingStatus]),
      row.publishedCount,
      ...(analytics.isAuthorizedOfficer
        ? [row.authorizedActivityCount, row.pendingCount, row.draftCount, row.rejectedCount]
        : []),
      row.beneficiariesTotal,
      row.beneficiariesMale,
      row.beneficiariesFemale,
      row.youthBeneficiaries,
      row.beneficiarySharePct,
      row.budgetNgn,
      row.budgetPerBeneficiary !== null
        ? row.budgetPerBeneficiary
        : formatCsvField('Not Available'),
      ...authorizedTargetCols,
      formatCsvField(row.latestActivityDate || 'No activity date'),
      formatCsvField(filterMeta),
      formatCsvField(generatedAt),
    ];
    return base.join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
};

/**
 * Generates and downloads a formula-safe CSV of the 31-LGA Pillar Intelligence Table.
 */
export const exportPillarCsv = (
  analytics: PillarDashboardAnalytics,
  filters: PillarDashboardFilters
): void => {
  const csvContent = buildPillarCsvContent(analytics, filters);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  link.href = url;
  link.setAttribute('download', `AKS_HCD_Pillar_${analytics.pillarId}_31LGA_${dateStr}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/**
 * Generates and downloads the multi-sheet Excel Intelligence Workbook:
 * Sheet 1: Pillar Summary
 * Sheet 2: KPI Indicators (+ Per-Indicator Target Breakdown when authorized)
 * Sheet 3: 31-LGA Comparison
 * Sheet 4: Demographic Analysis
 * Sheet 5: Activity Register
 * Sheet 6: Budget Analysis
 */
export const exportPillarExcelWorkbook = (
  analytics: PillarDashboardAnalytics,
  filters: PillarDashboardFilters
): void => {
  const workbook = XLSX.utils.book_new();
  const generatedAt = new Date().toISOString();
  const filterSummary = buildFilterSummaryString(filters);

  // SHEET 1: Pillar Summary
  const summaryRows: Array<Array<string | number>> = [
    ['AKWA IBOM STATE GOVERNMENT — HUMAN CAPITAL DEVELOPMENT (ARISE AGENDA)'],
    [sanitizeSpreadsheetCell(`OFFICIAL PILLAR STATISTICAL INTELLIGENCE REPORT — ${analytics.pillarName.toUpperCase()}`)],
    [''],
    ['PILLAR PROFILE & GOVERNANCE SCOPE', 'Value'],
    ['Canonical Pillar Code', sanitizeSpreadsheetCell(analytics.pillarId)],
    ['Official Pillar Name', sanitizeSpreadsheetCell(analytics.pillarName)],
    ['Strategic Mandate / Description', sanitizeSpreadsheetCell(analytics.pillarDescription)],
    ['Data Access Scope', sanitizeSpreadsheetCell(analytics.viewerScopeLabel)],
    ['Active Filter Criteria', sanitizeSpreadsheetCell(filterSummary)],
    ['Participant Reach Methodology', sanitizeSpreadsheetCell(analytics.demographicSummary.beneficiaryCountsNote)],
    ['Data Freshness (Latest Sync / Update)', sanitizeSpreadsheetCell(analytics.latestUpdatedTimestamp || 'Unavailable')],
    ['Report Generated (UTC)', generatedAt],
    [''],
    ['EXECUTIVE STATISTICAL NARRATIVE', ''],
    [sanitizeSpreadsheetCell(analytics.narrativeSummary)],
    [''],
    ['FACTUAL FINDINGS', 'Category'],
    ...analytics.insights.factualFindings.map((f) => [sanitizeSpreadsheetCell(f), 'Factual Observation']),
    [''],
    ['RECOMMENDED NEXT ACTIONS', 'Category'],
    ...analytics.insights.actionRecommendations.map((r) => [sanitizeSpreadsheetCell(r), 'Operational Action']),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Pillar Summary');

  // SHEET 2: KPI Indicators
  const kpiRows: Array<Array<string | number>> = [
    ['Indicator / Metric', 'Recorded Value', 'Methodology / Source Disclosure'],
    [
      'Published Activities',
      analytics.publishedActivitiesCount,
      'Verified and Cabinet-published grassroots activity records in this pillar',
    ],
    [
      'Registered Activities in Authorized Scope',
      analytics.registeredActivitiesCount,
      analytics.isAuthorizedOfficer
        ? 'Includes authorized Draft / Pending Approval / Rejected / Published records'
        : 'Public scope shows strictly Published records only',
    ],
    [
      'LGAs with Published Reports',
      `${analytics.qualifyingLgasCount} / 31 (${analytics.lgaCoveragePct}%)`,
      'Denominator strictly fixed to all 31 Akwa Ibom Local Government Areas',
    ],
    [
      'Reported Beneficiaries (Participant Reach)',
      analytics.totalBeneficiaries,
      sanitizeSpreadsheetCell(analytics.demographicSummary.beneficiaryCountsNote),
    ],
    [
      'Male Beneficiaries',
      analytics.demographicSummary.male,
      `${analytics.demographicSummary.malePctOfGendered}% of gender-disaggregated reach`,
    ],
    [
      'Female Beneficiaries',
      analytics.demographicSummary.female,
      `${analytics.demographicSummary.femalePctOfGendered}% of gender-disaggregated reach`,
    ],
    [
      'Youth Beneficiaries',
      analytics.demographicSummary.youth,
      `${analytics.demographicSummary.youthPctOfTotal}% of total reported pillar reach`,
    ],
    [
      'Total Reported Project Budget (NGN)',
      analytics.budgetAnalysis.totalReportedBudget,
      'Sum of activity submission budget_ngn estimates',
    ],
    [
      'Reported Budget per Beneficiary (NGN)',
      analytics.budgetAnalysis.budgetPerBeneficiary !== null
        ? analytics.budgetAnalysis.budgetPerBeneficiary
        : 'Not Available',
      'Reported project budget divided by participant reach',
    ],
    [
      'Approved Budget Allocation (NGN)',
      analytics.budgetAnalysis.approvedAllocation !== null
        ? analytics.budgetAnalysis.approvedAllocation
        : 'Not Available',
      sanitizeSpreadsheetCell(analytics.budgetAnalysis.financialAvailabilityNote),
    ],
    [
      'Actual Expenditure (NGN)',
      analytics.budgetAnalysis.actualExpenditure !== null
        ? analytics.budgetAnalysis.actualExpenditure
        : 'Not Available',
      sanitizeSpreadsheetCell(analytics.budgetAnalysis.financialAvailabilityNote),
    ],
    [
      'Financial Utilization Rate (Actual / Approved)',
      analytics.budgetAnalysis.utilizationRatePct !== null
        ? `${analytics.budgetAnalysis.utilizationRatePct}%`
        : 'Not Available',
      'Computed strictly as Actual Expenditure / Approved Allocation × 100 (never against reported project estimates)',
    ],
    [
      'Official Target & Achievement Rate',
      sanitizeSpreadsheetCell(formatTargetSummaryValue(analytics)),
      sanitizeSpreadsheetCell(analytics.targetSummary.message),
    ],
    [
      'Period-over-Period Trend',
      analytics.periodOverPeriodDelta
        ? sanitizeSpreadsheetCell(
            `${analytics.periodOverPeriodDelta.previousPeriodLabel} (${analytics.periodOverPeriodDelta.previousBeneficiaries}) -> ${analytics.periodOverPeriodDelta.currentPeriodLabel} (${analytics.periodOverPeriodDelta.currentBeneficiaries})`
          )
        : 'Not Available (< 2 distinct periods)',
      sanitizeSpreadsheetCell(analytics.historicalTrendNote),
    ],
  ];

  if (analytics.isAuthorizedOfficer && analytics.targetSummary.indicatorSummaries.length > 0) {
    kpiRows.push(['']);
    kpiRows.push(['PER-INDICATOR TARGET PERFORMANCE BREAKDOWN', '', '']);
    kpiRows.push([
      'Indicator Code',
      'Indicator Name',
      'Reporting Year',
      'Unit',
      'Metric Type',
      'Direction',
      'Aggregation Method',
      'LGAs Targeted',
      'LGAs with Actuals',
      'Target Total',
      'Actual Total',
      'Achievement Rate (%)',
    ]);
    analytics.targetSummary.indicatorSummaries.forEach((ind) => {
      kpiRows.push([
        sanitizeSpreadsheetCell(ind.indicatorCode),
        sanitizeSpreadsheetCell(ind.indicatorName),
        ind.reportingYear,
        sanitizeSpreadsheetCell(ind.unit || 'N/A'),
        sanitizeSpreadsheetCell(ind.targetMetricType),
        sanitizeSpreadsheetCell(ind.targetDirection),
        sanitizeSpreadsheetCell(ind.aggregationMethod || 'Standard'),
        ind.lgaCount,
        ind.lgasWithActualCount,
        ind.totalTargetValue !== null ? ind.totalTargetValue : 'Not additive',
        ind.totalActualValue !== null
          ? ind.totalActualValue
          : ind.lgasWithActualCount === 0
          ? 'No data'
          : 'Not additive',
        ind.achievementRate !== null ? `${ind.achievementRate}%` : 'Not rated',
      ]);
    });
  }

  const wsKpi = XLSX.utils.aoa_to_sheet(kpiRows);
  XLSX.utils.book_append_sheet(workbook, wsKpi, 'KPI Indicators');

  // SHEET 3: 31-LGA Comparison
  const lgaHeader = [
    'Rank',
    'LGA Name',
    'Headquarters',
    'Senatorial District',
    'Reporting Status',
    'Published Activities',
    ...(analytics.isAuthorizedOfficer
      ? ['Authorized Activities', 'Pending Approval', 'Draft', 'Rejected']
      : []),
    'Total Beneficiaries',
    'Male',
    'Female',
    'Youth',
    'Pillar Share (%)',
    'Female Share (%)',
    'Youth Share (%)',
    'Reported Budget (NGN)',
    'Budget / Beneficiary (NGN)',
    ...(analytics.isAuthorizedOfficer
      ? ['Approved Target', 'Target Comparability', 'Achievement Rate (%)']
      : []),
    'Latest Activity Date',
  ];

  const lgaRows = analytics.all31LgaRows.map((row) => {
    const authTargets = (() => {
      if (!analytics.isAuthorizedOfficer) return [];
      if (analytics.targetSummary.status === 'load_error') {
        return ['Request failed', 'Load error', 'Request failed'];
      }
      if (row.targetIndicatorCount === 0) {
        return ['No target configured', 'No target configured', 'No target configured'];
      }
      if (!row.targetCompatible) {
        return [
          `Multi-indicator (${row.targetIndicatorCount})`,
          sanitizeSpreadsheetCell(row.targetNonComparabilityReason || 'Non-comparable'),
          'Non-comparable',
        ];
      }
      return [
        row.targetValue !== null ? row.targetValue : 'Not additive',
        'Compatible',
        row.achievementRate !== null ? row.achievementRate : 'Not rated',
      ];
    })();

    return [
      row.rankByBeneficiaries !== null ? `#${row.rankByBeneficiaries}` : 'Unranked',
      sanitizeSpreadsheetCell(row.lgaName),
      sanitizeSpreadsheetCell(row.headquarters),
      sanitizeSpreadsheetCell(row.senatorialDistrict),
      LGA_REPORTING_STATUS_LABELS[row.reportingStatus],
      row.publishedCount,
      ...(analytics.isAuthorizedOfficer
        ? [row.authorizedActivityCount, row.pendingCount, row.draftCount, row.rejectedCount]
        : []),
      row.beneficiariesTotal,
      row.beneficiariesMale,
      row.beneficiariesFemale,
      row.youthBeneficiaries,
      row.beneficiarySharePct,
      row.femaleSharePct,
      row.youthSharePct,
      row.budgetNgn,
      row.budgetPerBeneficiary !== null ? row.budgetPerBeneficiary : 'Not Available',
      ...authTargets,
      sanitizeSpreadsheetCell(row.latestActivityDate || 'None'),
    ];
  });
  const wsLgas = XLSX.utils.aoa_to_sheet([lgaHeader, ...lgaRows]);
  XLSX.utils.book_append_sheet(workbook, wsLgas, '31-LGA Comparison');

  // SHEET 4: Demographic Analysis
  const demoRows: Array<Array<string | number>> = [
    ['Demographic Dimension', 'Count', 'Share / Note'],
    ['Total Participant Reach', analytics.demographicSummary.totalBeneficiaries, '100% of pillar reach'],
    [
      'Male Beneficiaries',
      analytics.demographicSummary.male,
      `${analytics.demographicSummary.malePctOfGendered}% of gender-disaggregated total`,
    ],
    [
      'Female Beneficiaries',
      analytics.demographicSummary.female,
      `${analytics.demographicSummary.femalePctOfGendered}% of gender-disaggregated total`,
    ],
    [
      'Gender Unspecified Remainder',
      analytics.demographicSummary.unspecifiedGenderRemainder,
      'Records where total > male + female',
    ],
    [
      'Youth Beneficiaries',
      analytics.demographicSummary.youth,
      `${analytics.demographicSummary.youthPctOfTotal}% of total reported reach`,
    ],
    [
      'Non-Youth / Other Adults Remainder',
      analytics.demographicSummary.nonYouthRemainder !== null
        ? analytics.demographicSummary.nonYouthRemainder
        : 'Flagged for demographic data review',
      analytics.demographicSummary.youthOverflowWarning
        ? 'Youth count exceeds total beneficiaries in source records'
        : 'Computed as Total - Youth',
    ],
    [''],
    ['Period', 'Activities', 'Beneficiaries', 'Male', 'Female', 'Youth'],
    ...analytics.timeSeries.map((pt) => [
      pt.periodLabel,
      pt.activityCount,
      pt.beneficiariesTotal,
      pt.beneficiariesMale,
      pt.beneficiariesFemale,
      pt.youthBeneficiaries,
    ]),
  ];
  const wsDemo = XLSX.utils.aoa_to_sheet(demoRows);
  XLSX.utils.book_append_sheet(workbook, wsDemo, 'Demographic Analysis');

  // SHEET 5: Activity Register
  const actHeader = [
    'Activity ID',
    'Title',
    'LGA',
    'Community / Ward',
    'Pillar',
    'Cross-Cutting Segment',
    'Status',
    'Start Date',
    'Completion Date',
    'Beneficiaries Total',
    'Male',
    'Female',
    'Youth',
    'Reported Budget (NGN)',
    'Progress (%)',
    'Lead Officer',
  ];
  const actRows = analytics.filteredActivities.map((act) => [
    sanitizeSpreadsheetCell(act.id),
    sanitizeSpreadsheetCell(act.title),
    sanitizeSpreadsheetCell(act.lgaName),
    sanitizeSpreadsheetCell(act.community || ''),
    sanitizeSpreadsheetCell(analytics.pillarName),
    sanitizeSpreadsheetCell(getCrossCuttingSegmentLabel(act.pillarSegment)),
    sanitizeSpreadsheetCell(act.status),
    sanitizeSpreadsheetCell(act.startDate || ''),
    sanitizeSpreadsheetCell(act.completionDate || ''),
    act.beneficiariesTotal || 0,
    act.beneficiariesMale || 0,
    act.beneficiariesFemale || 0,
    act.youthBeneficiaries || 0,
    act.budgetNgn || 0,
    act.overallProgress ?? 0,
    sanitizeSpreadsheetCell(act.leadOfficer || 'LGA Focal Officer'),
  ]);
  const wsActs = XLSX.utils.aoa_to_sheet([actHeader, ...actRows]);
  XLSX.utils.book_append_sheet(workbook, wsActs, 'Activity Register');

  // SHEET 6: Budget Analysis
  const budgetRows: Array<Array<string | number>> = [
    ['Budget & Resource Metric', 'Value', 'Disclosure'],
    ['Total Reported Project Budget (NGN)', analytics.budgetAnalysis.totalReportedBudget, 'Sum of reported activity budgets'],
    [
      'Reported Budget per Beneficiary (NGN)',
      analytics.budgetAnalysis.budgetPerBeneficiary !== null
        ? analytics.budgetAnalysis.budgetPerBeneficiary
        : 'Not Available',
      'Reported budget / reported participant reach',
    ],
    [
      'Approved Budget Allocation (NGN)',
      analytics.budgetAnalysis.approvedAllocation !== null
        ? analytics.budgetAnalysis.approvedAllocation
        : 'Not Available',
      analytics.budgetAnalysis.financialAvailabilityNote,
    ],
    [
      'Actual Expenditure (NGN)',
      analytics.budgetAnalysis.actualExpenditure !== null
        ? analytics.budgetAnalysis.actualExpenditure
        : 'Not Available',
      analytics.budgetAnalysis.financialAvailabilityNote,
    ],
    [
      'Financial Utilization Rate (%)',
      analytics.budgetAnalysis.utilizationRatePct !== null
        ? `${analytics.budgetAnalysis.utilizationRatePct}%`
        : 'Not Available',
      'Actual Expenditure / Approved Allocation × 100',
    ],
    [''],
    ['LGA Name', 'Senatorial District', 'Reported Budget (NGN)', 'Beneficiaries', 'Budget / Beneficiary (NGN)', 'Share of Pillar Budget (%)'],
    ...analytics.budgetAnalysis.perLgaBudgetBreakdown.map((b) => [
      sanitizeSpreadsheetCell(b.lgaName),
      sanitizeSpreadsheetCell(b.senatorialDistrict),
      b.budgetNgn,
      b.beneficiariesTotal,
      b.costPerBeneficiary !== null ? b.costPerBeneficiary : 'Not Available',
      b.shareOfBudgetPct,
    ]),
  ];
  const wsBudget = XLSX.utils.aoa_to_sheet(budgetRows);
  XLSX.utils.book_append_sheet(workbook, wsBudget, 'Budget Analysis');

  const dateStr = generatedAt.split('T')[0];
  XLSX.writeFile(workbook, `AKS_HCD_Pillar_${analytics.pillarId}_Intelligence_${dateStr}.xlsx`);
};

/**
 * Generates an official, branded multi-section Pillar Intelligence PDF briefing.
 */
export const exportPillarPdfReport = async (
  analytics: PillarDashboardAnalytics,
  filters: PillarDashboardFilters
): Promise<void> => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const generatedUtc = new Date().toISOString();
  const generatedDate = generatedUtc.split('T')[0];
  const filterMeta = buildFilterSummaryString(filters);

  let yPos = await drawPdfOfficialHeader(doc, {
    documentType: 'AKWA IBOM STATE HCD COUNCIL • PILLAR STATISTICAL INTELLIGENCE BRIEF',
    title: analytics.pillarName,
    subtitle: `${analytics.qualifyingLgasCount}/31 LGAs Published (${analytics.lgaCoveragePct}%)  |  ${analytics.totalBeneficiaries.toLocaleString()} Participant Reach`,
    rightMetaTop: analytics.pillarId.toUpperCase(),
    rightMetaBottom: `UTC: ${generatedDate}`,
    orientation: 'portrait',
  });

  // Scope, Filter & Participant-Reach Methodology Disclosure
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const filterLines = doc.splitTextToSize(
    `Scope: ${analytics.viewerScopeLabel}  |  Generated (UTC): ${generatedUtc}  |  Filters: ${filterMeta}`,
    182
  );
  doc.text(filterLines, 14, yPos);
  yPos += filterLines.length * 3.8 + 1.5;

  const reachNoteLines = doc.splitTextToSize(
    `Methodology: ${analytics.demographicSummary.beneficiaryCountsNote}`,
    182
  );
  doc.text(reachNoteLines, 14, yPos);
  yPos += reachNoteLines.length * 3.6 + 3;

  // Section 1: KPI Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(14, 107, 77);
  doc.text('1. PILLAR EXECUTIVE SCORECARD & FINANCIAL DISCLOSURE', 14, yPos);
  yPos += 3;

  autoTable(doc, {
    startY: yPos,
    head: [['Key Performance Metric', 'Computed Result']],
    body: [
      ['Published Activities', String(analytics.publishedActivitiesCount)],
      [
        'LGAs Covered (Published Reports)',
        `${analytics.qualifyingLgasCount} of 31 LGAs (${analytics.lgaCoveragePct}%)`,
      ],
      [
        'Reported Beneficiaries (Participant Reach)',
        `${analytics.totalBeneficiaries.toLocaleString()} (Male: ${analytics.demographicSummary.male.toLocaleString()} | Female: ${analytics.demographicSummary.female.toLocaleString()} | Youth: ${analytics.demographicSummary.youth.toLocaleString()})`,
      ],
      [
        'Total Reported Project Budget (NGN)',
        `NGN ${analytics.budgetAnalysis.totalReportedBudget.toLocaleString()}`,
      ],
      [
        'Reported Budget per Beneficiary',
        analytics.budgetAnalysis.budgetPerBeneficiary !== null
          ? `NGN ${analytics.budgetAnalysis.budgetPerBeneficiary.toLocaleString()}`
          : 'Not Available',
      ],
      [
        'Approved Budget Allocation',
        analytics.budgetAnalysis.approvedAllocation !== null
          ? `NGN ${analytics.budgetAnalysis.approvedAllocation.toLocaleString()}`
          : 'Not Available',
      ],
      [
        'Actual Expenditure',
        analytics.budgetAnalysis.actualExpenditure !== null
          ? `NGN ${analytics.budgetAnalysis.actualExpenditure.toLocaleString()}`
          : 'Not Available',
      ],
      [
        'Financial Utilization Rate (Actual / Approved)',
        analytics.budgetAnalysis.utilizationRatePct !== null
          ? `${analytics.budgetAnalysis.utilizationRatePct}%`
          : 'Not Available',
      ],
      [
        'Approved Targets / Achievement Rate',
        formatTargetSummaryValue(analytics),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [14, 107, 77], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 72 } },
    margin: { left: 14, right: 14 },
  });

  yPos = (doc as any).lastAutoTable.finalY + 7;

  // Optional Section 1B: Per-Indicator Target Breakdown for Authorized Officers
  if (analytics.isAuthorizedOfficer && analytics.targetSummary.indicatorSummaries.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(14, 107, 77);
    doc.text('1B. PER-INDICATOR TARGET PERFORMANCE BREAKDOWN', 14, yPos);
    yPos += 3;

    autoTable(doc, {
      startY: yPos,
      head: [['Code', 'Indicator', 'Year', 'Unit', 'Target', 'Actual', 'Rate %']],
      body: analytics.targetSummary.indicatorSummaries.map((ind) => [
        ind.indicatorCode,
        ind.indicatorName,
        String(ind.reportingYear),
        ind.unit || '—',
        ind.totalTargetValue !== null ? ind.totalTargetValue.toLocaleString() : 'Not additive',
        ind.totalActualValue !== null
          ? ind.totalActualValue.toLocaleString()
          : ind.lgasWithActualCount === 0
          ? 'No data'
          : 'Not additive',
        ind.achievementRate !== null ? `${ind.achievementRate}%` : 'Not rated',
      ]),
      theme: 'striped',
      headStyles: { fillColor: [14, 107, 77], textColor: 255, fontSize: 7.2 },
      bodyStyles: { fontSize: 6.8, cellPadding: 1.7 },
      margin: { left: 14, right: 14 },
    });

    yPos = (doc as any).lastAutoTable.finalY + 7;
  }

  // Section 2: 31-LGA Comparison
  if (yPos > 230) {
    doc.addPage();
    yPos = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(14, 107, 77);
  doc.text('2. COMPLETE 31-LGA CONTRIBUTION & COVERAGE MATRIX', 14, yPos);
  yPos += 3;

  autoTable(doc, {
    startY: yPos,
    head: [['Rank', 'LGA', 'District', 'Reporting Status', 'Published', 'Beneficiaries', 'Share %', 'Budget (NGN)']],
    body: analytics.all31LgaRows.map((row) => [
      row.rankByBeneficiaries !== null ? `#${row.rankByBeneficiaries}` : '—',
      row.lgaName,
      row.senatorialDistrict.split(' ')[0],
      LGA_REPORTING_STATUS_LABELS[row.reportingStatus],
      String(row.publishedCount),
      row.beneficiariesTotal.toLocaleString(),
      `${row.beneficiarySharePct}%`,
      row.budgetNgn.toLocaleString(),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.2 },
    bodyStyles: { fontSize: 6.8, cellPadding: 1.7 },
    margin: { left: 14, right: 14 },
  });

  yPos = (doc as any).lastAutoTable.finalY + 7;

  // Section 3: Statistical Findings & Actions
  if (yPos > 230) {
    doc.addPage();
    yPos = 20;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(14, 107, 77);
  doc.text('3. STATISTICAL INSIGHTS & RECOMMENDED GOVERNANCE ACTIONS', 14, yPos);
  yPos += 3;

  autoTable(doc, {
    startY: yPos,
    head: [['Classification', 'Analytical Statement']],
    body: [
      ...analytics.insights.factualFindings.map((f) => ['Factual Finding', f]),
      ...analytics.insights.actionRecommendations.map((r) => ['Recommended Action', r]),
    ],
    theme: 'grid',
    headStyles: { fillColor: [14, 107, 77], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7.3, cellPadding: 2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 } },
    margin: { left: 14, right: 14 },
  });

  await stampPdfOfficialFooters(
    doc,
    `AKS-HCD Pillar Intelligence Report • ${analytics.pillarName}`
  );

  doc.save(`AKS_HCD_Pillar_${analytics.pillarId}_Report_${generatedDate}.pdf`);
};

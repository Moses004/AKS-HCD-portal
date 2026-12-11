import {
  ActivityMeasurement,
  ActivityStatus,
  FiscalQuarterFilter,
  HCDActivity,
  HCDLgaTargetPerformance,
  HCDPillar,
  HCDReportingIndicator,
  PillarId,
  PillarSegment,
  SenatorialDistrict,
  UserSession,
} from '../types';
import {
  ALL_31_LGAS,
  CROSS_CUTTING_SEGMENTS,
  DEFAULT_HCD_PILLARS,
  PILLARS,
} from '../data/lgas';
import { getPillarDescription, getPillarDisplayName } from './pillarUtils';

export const CANONICAL_PILLAR_IDS: readonly PillarId[] = [
  'education',
  'health',
  'vocational',
  'agriculture',
  'cross_cutting_enablers',
  'values_ethics_social_behaviour',
] as const;

export type DemographicFocus = 'all' | 'female' | 'youth' | 'male';

export type PillarRankingMetric =
  | 'beneficiaries'
  | 'activities'
  | 'achievement_rate'
  | 'budget'
  | 'female'
  | 'youth'
  | 'lowest_reporting';

export interface PillarDashboardFilters {
  year: string; // 'ALL' or '2025', '2026', etc.
  quarter: FiscalQuarterFilter; // 'ALL' | 'Q1' | 'Q2' | 'Q3' | 'Q4'
  senatorialDistrict: 'ALL' | SenatorialDistrict;
  lgaId: string; // 'ALL' or specific LGA id
  status: 'ALL' | ActivityStatus;
  demographicFocus: DemographicFocus;
  crossCuttingSegment: 'ALL' | PillarSegment;
  searchQuery: string;
}

export const DEFAULT_PILLAR_FILTERS: PillarDashboardFilters = {
  year: 'ALL',
  quarter: 'ALL',
  senatorialDistrict: 'ALL',
  lgaId: 'ALL',
  status: 'ALL',
  demographicFocus: 'all',
  crossCuttingSegment: 'ALL',
  searchQuery: '',
};

export interface PillarLgaRow {
  lgaId: string;
  lgaName: string;
  headquarters: string;
  senatorialDistrict: SenatorialDistrict;
  populationEstimate: number;
  reportingStatus: 'reported' | 'pending_only' | 'draft_only' | 'rejected_only' | 'no_activity';
  authorizedActivityCount: number;
  publishedCount: number;
  pendingCount: number;
  draftCount: number;
  rejectedCount: number;
  beneficiariesTotal: number;
  beneficiariesMale: number;
  beneficiariesFemale: number;
  youthBeneficiaries: number;
  budgetNgn: number;
  budgetPerBeneficiary: number | null;
  beneficiarySharePct: number;
  femaleSharePct: number;
  youthSharePct: number;
  avgProgressPct: number | null;
  targetValue: number | null;
  targetActualValue: number | null;
  achievementRate: number | null;
  targetIndicatorCount: number;
  latestActivityDate: string | null;
  lastUpdatedAt: string | null;
  rankByBeneficiaries: number | null;
}

export interface PillarTimeSeriesPoint {
  periodKey: string; // e.g. '2026-Q1' or '2026-03'
  periodLabel: string;
  activityCount: number;
  publishedCount: number;
  beneficiariesTotal: number;
  beneficiariesMale: number;
  beneficiariesFemale: number;
  youthBeneficiaries: number;
  budgetNgn: number;
}

export interface PillarPeriodDelta {
  currentPeriodLabel: string;
  previousPeriodLabel: string;
  currentBeneficiaries: number;
  previousBeneficiaries: number;
  beneficiariesDeltaPct: number | null;
  currentActivities: number;
  previousActivities: number;
  activitiesDeltaPct: number | null;
}

export interface PillarTargetSummary {
  authorized: boolean;
  status: 'available' | 'no_targets_set' | 'auth_required' | 'load_error';
  message: string;
  totalTargetValue: number | null;
  totalActualValue: number | null;
  achievementRate: number | null;
  indicatorCount: number;
  lgasWithTargetsCount: number;
  rows: HCDLgaTargetPerformance[];
}

export interface PillarBudgetAnalysis {
  totalReportedBudget: number;
  reportedBudgetActivityCount: number;
  zeroBudgetActivityCount: number;
  budgetPerBeneficiary: number | null;
  approvedAllocation: number | null;
  actualExpenditure: number | null;
  utilizationRatePct: number | null;
  financialAvailabilityNote: string;
  perLgaBudgetBreakdown: {
    lgaId: string;
    lgaName: string;
    senatorialDistrict: SenatorialDistrict;
    budgetNgn: number;
    beneficiariesTotal: number;
    costPerBeneficiary: number | null;
    shareOfBudgetPct: number;
  }[];
}

export interface PillarDemographicSummary {
  totalBeneficiaries: number;
  male: number;
  female: number;
  unspecifiedGenderRemainder: number;
  malePctOfGendered: number;
  femalePctOfGendered: number;
  youth: number;
  nonYouthRemainder: number | null;
  youthPctOfTotal: number;
  youthOverflowWarning: boolean;
  beneficiaryCountsNote: string;
}

export interface PillarStatisticalInsights {
  factualFindings: string[];
  actionRecommendations: string[];
}

export interface PillarDashboardAnalytics {
  pillarId: PillarId;
  pillarName: string;
  pillarDescription: string;
  pillarTagline: string;
  pillarColor: string;
  subCategories: string[];
  isAuthorizedOfficer: boolean;
  viewerScopeLabel: string;
  availableYears: string[];
  authorizedStatusOptions: ActivityStatus[];
  scopedUnfilteredCount: number;
  filteredActivities: HCDActivity[];
  registeredActivitiesCount: number;
  publishedActivitiesCount: number;
  pendingActivitiesCount: number | null;
  draftActivitiesCount: number | null;
  reportingLgasCount: number;
  qualifyingLgasCount: number;
  lgaCoveragePct: number;
  totalBeneficiaries: number;
  demographicSummary: PillarDemographicSummary;
  targetSummary: PillarTargetSummary;
  budgetAnalysis: PillarBudgetAnalysis;
  all31LgaRows: PillarLgaRow[];
  timeSeries: PillarTimeSeriesPoint[];
  periodOverPeriodDelta: PillarPeriodDelta | null;
  historicalTrendNote: string;
  linkedIndicators: HCDReportingIndicator[];
  linkedMeasurementsCount: number;
  unassignedPillarActivities: HCDActivity[];
  dataQualityWarnings: string[];
  narrativeSummary: string;
  insights: PillarStatisticalInsights;
  latestUpdatedTimestamp: string | null;
}

export interface PillarLgaProfile {
  pillarId: PillarId;
  pillarName: string;
  lgaRow: PillarLgaRow;
  activities: HCDActivity[];
  measurements: ActivityMeasurement[];
  targetRows: HCDLgaTargetPerformance[];
  shareDescription: string;
  districtPeerCount: number;
  districtPeerReportingCount: number;
}

/**
 * Validates whether a route slug or value maps to one of the 6 canonical HCD pillars.
 */
export const isValidPillarId = (
  value?: string | null,
  pillarCatalogue?: HCDPillar[]
): value is PillarId => {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  if ((CANONICAL_PILLAR_IDS as readonly string[]).includes(normalized)) {
    return true;
  }
  if (pillarCatalogue && pillarCatalogue.length > 0) {
    return pillarCatalogue.some(
      (p) =>
        p.pillar_code.toLowerCase() === normalized &&
        (CANONICAL_PILLAR_IDS as readonly string[]).includes(p.pillar_code.toLowerCase())
    );
  }
  return false;
};

/**
 * Identifies any records missing a valid canonical pillar assignment so they
 * can be surfaced as data-quality review notices without distorting pillar totals.
 */
export const findUnassignedPillarActivities = (
  activities: HCDActivity[],
  currentUser?: UserSession | null
): HCDActivity[] => {
  const authorized = filterByRbacVisibility(activities, currentUser);
  return authorized.filter((act) => !isValidPillarId(act.pillar));
};

/**
 * Enforces strict RBAC visibility before any aggregation runs.
 * Public / unauthenticated sessions ONLY ever see PUBLISHED activities.
 * LGA Desk Officers see PUBLISHED activities plus drafts/pending for their assigned LGA.
 * State Executives see all statuses.
 */
export const filterByRbacVisibility = (
  activities: HCDActivity[],
  currentUser?: UserSession | null
): HCDActivity[] => {
  if (!currentUser || !currentUser.isAuthenticated || !currentUser.isPrivileged) {
    return activities.filter((a) => a.status === 'PUBLISHED');
  }
  if (currentUser.role === 'state_admin') {
    return activities;
  }
  if (currentUser.role === 'lga_admin') {
    return activities.filter(
      (a) =>
        a.status === 'PUBLISHED' ||
        (Boolean(currentUser.assignedLgaId) && a.lgaId === currentUser.assignedLgaId)
    );
  }
  return activities.filter((a) => a.status === 'PUBLISHED');
};

export const getAuthorizedStatusOptions = (
  currentUser?: UserSession | null
): ActivityStatus[] => {
  if (!currentUser || !currentUser.isAuthenticated || !currentUser.isPrivileged) {
    return ['PUBLISHED'];
  }
  if (currentUser.role === 'state_admin' || currentUser.role === 'lga_admin') {
    return ['PUBLISHED', 'PENDING_APPROVAL', 'DRAFT', 'REJECTED_DRAFT'];
  }
  return ['PUBLISHED'];
};

export const resolveActivityDateInfo = (
  act: HCDActivity
): {
  isoDate: string | null;
  year: string | null;
  quarter: 'Q1' | 'Q2' | 'Q3' | 'Q4' | null;
  monthKey: string | null;
  monthLabel: string | null;
} => {
  const raw = act.completionDate || act.startDate || act.createdAt || '';
  if (!raw) {
    return { isoDate: null, year: null, quarter: null, monthKey: null, monthLabel: null };
  }
  const datePart = raw.slice(0, 10);
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(datePart);
  if (!match) {
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
      return { isoDate: null, year: null, quarter: null, monthKey: null, monthLabel: null };
    }
    const y = String(parsed.getUTCFullYear());
    const m = parsed.getUTCMonth() + 1;
    const q = m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
    const mm = String(m).padStart(2, '0');
    const label = parsed.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    return { isoDate: parsed.toISOString().slice(0, 10), year: y, quarter: q, monthKey: `${y}-${mm}`, monthLabel: label };
  }

  const y = match[1];
  const m = Number(match[2]);
  if (m < 1 || m > 12) {
    return { isoDate: datePart, year: y, quarter: null, monthKey: null, monthLabel: null };
  }
  const q = m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
  const mm = String(m).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return {
    isoDate: datePart,
    year: y,
    quarter: q,
    monthKey: `${y}-${mm}`,
    monthLabel: `${monthNames[m - 1]} ${y}`,
  };
};

export const getMetricValueForDemographicFocus = (
  act: HCDActivity,
  focus: DemographicFocus
): number => {
  if (focus === 'female') return act.beneficiariesFemale || 0;
  if (focus === 'male') return act.beneficiariesMale || 0;
  if (focus === 'youth') return act.youthBeneficiaries || 0;
  return act.beneficiariesTotal || 0;
};

/**
 * Checks whether an activity matches a cross-cutting enabler dimension
 * (gender, governance, climate_change, demography_youth_investment) either directly
 * on `activity.pillarSegment` or via linked indicator measurements.
 */
export const activityMatchesCrossCuttingSegment = (
  act: HCDActivity,
  segment: PillarSegment,
  measurements: ActivityMeasurement[],
  indicatorByCode: Map<string, HCDReportingIndicator>
): boolean => {
  if (act.pillarSegment === segment) return true;
  const linked = measurements.filter((m) => m.activity_id === act.id);
  for (const m of linked) {
    const ind = indicatorByCode.get(m.indicator_code);
    if (ind?.segment === segment) return true;
  }
  return false;
};

export const computePillarDashboardStats = (params: {
  pillarId: PillarId;
  activities: HCDActivity[];
  pillars?: HCDPillar[];
  indicators?: HCDReportingIndicator[];
  measurements?: ActivityMeasurement[];
  targetPerformanceRows?: HCDLgaTargetPerformance[];
  targetLoadError?: string | null;
  currentUser?: UserSession | null;
  filters?: PillarDashboardFilters;
  lastDatabaseSyncTime?: string | null;
}): PillarDashboardAnalytics => {
  const {
    pillarId,
    activities,
    pillars = DEFAULT_HCD_PILLARS,
    indicators = [],
    measurements = [],
    targetPerformanceRows = [],
    targetLoadError = null,
    currentUser,
    filters = DEFAULT_PILLAR_FILTERS,
    lastDatabaseSyncTime = null,
  } = params;

  const isAuthorizedOfficer = Boolean(
    currentUser?.isAuthenticated &&
      currentUser?.isPrivileged &&
      (currentUser.role === 'state_admin' || currentUser.role === 'lga_admin')
  );

  const authorizedStatusOptions = getAuthorizedStatusOptions(currentUser);
  const viewerScopeLabel =
    currentUser?.role === 'state_admin' && isAuthorizedOfficer
      ? 'State Executive Scope (All Authorized Statuses)'
      : currentUser?.role === 'lga_admin' && isAuthorizedOfficer
      ? `LGA Desk Scope (Published + ${currentUser.assignedLgaName || 'Assigned Council'} Drafts)`
      : 'Public Transparency Scope (Published & Cabinet-Verified Only)';

  // 1. Data-quality scan for any records outside canonical 6 pillars
  const unassignedPillarActivities = findUnassignedPillarActivities(activities, currentUser);

  // 2. Strict Pillar & RBAC Isolation
  const rbacActivities = filterByRbacVisibility(activities, currentUser);
  const pillarScopedActivities = rbacActivities.filter((a) => a.pillar === pillarId);

  const indicatorByCode = new Map<string, HCDReportingIndicator>();
  indicators.forEach((ind) => indicatorByCode.set(ind.indicator_code, ind));

  // Derive available years strictly from real records in this pillar
  const yearSet = new Set<string>();
  pillarScopedActivities.forEach((act) => {
    const { year } = resolveActivityDateInfo(act);
    if (year) yearSet.add(year);
  });
  const availableYears = Array.from(yearSet).sort((a, b) => b.localeCompare(a));

  const lgaDistrictMap = new Map<string, SenatorialDistrict>();
  ALL_31_LGAS.forEach((l) => lgaDistrictMap.set(l.id, l.senatorialDistrict));

  // 3. Apply Global Filters cleanly
  const normalizedQuery = filters.searchQuery.trim().toLowerCase();
  const filteredActivities = pillarScopedActivities.filter((act) => {
    const dateInfo = resolveActivityDateInfo(act);
    if (filters.year !== 'ALL' && dateInfo.year !== filters.year) return false;
    if (filters.quarter !== 'ALL' && dateInfo.quarter !== filters.quarter) return false;

    if (filters.senatorialDistrict !== 'ALL') {
      const dist = lgaDistrictMap.get(act.lgaId);
      if (dist !== filters.senatorialDistrict) return false;
    }
    if (filters.lgaId !== 'ALL' && act.lgaId !== filters.lgaId) return false;

    if (filters.status !== 'ALL') {
      if (!authorizedStatusOptions.includes(filters.status)) {
        return act.status === 'PUBLISHED';
      }
      if (act.status !== filters.status) return false;
    }

    if (
      filters.crossCuttingSegment !== 'ALL' &&
      !activityMatchesCrossCuttingSegment(act, filters.crossCuttingSegment, measurements, indicatorByCode)
    ) {
      return false;
    }

    if (filters.demographicFocus === 'female' && (act.beneficiariesFemale || 0) <= 0) return false;
    if (filters.demographicFocus === 'male' && (act.beneficiariesMale || 0) <= 0) return false;
    if (filters.demographicFocus === 'youth' && (act.youthBeneficiaries || 0) <= 0) return false;

    if (normalizedQuery) {
      const matchesTitle = act.title.toLowerCase().includes(normalizedQuery);
      const matchesLga = act.lgaName.toLowerCase().includes(normalizedQuery);
      const matchesCommunity = (act.community || '').toLowerCase().includes(normalizedQuery);
      const matchesDesc = (act.projectDescription || '').toLowerCase().includes(normalizedQuery);
      const matchesOfficer = (act.leadOfficer || '').toLowerCase().includes(normalizedQuery);
      if (!matchesTitle && !matchesLga && !matchesCommunity && !matchesDesc && !matchesOfficer) {
        return false;
      }
    }

    return true;
  });

  // 4. Activity status breakdowns (strictly preserving RBAC privacy on non-published counts)
  const publishedActivities = filteredActivities.filter((a) => a.status === 'PUBLISHED');
  const registeredActivitiesCount = filteredActivities.length;
  const publishedActivitiesCount = publishedActivities.length;
  const pendingActivitiesCount = isAuthorizedOfficer
    ? filteredActivities.filter((a) => a.status === 'PENDING_APPROVAL').length
    : null;
  const draftActivitiesCount = isAuthorizedOfficer
    ? filteredActivities.filter((a) => a.status === 'DRAFT' || a.status === 'REJECTED_DRAFT').length
    : null;

  // For aggregate citizen impact metrics: use filteredActivities when executive explicitly filters status,
  // OR when public/default view is active, published records anchor citizen impact while drafts remain disclosed for officers.
  const metricBaseActivities =
    isAuthorizedOfficer && filters.status !== 'ALL' ? filteredActivities : publishedActivities;

  //Wait: if an authorized officer views 'ALL' statuses, should beneficiaries reflect published only or authorized scope?
  // Let's keep primary beneficiary KPI anchored on publishedActivities when status === 'ALL' for consistency across public/executive transparency,
  // OR use filteredActivities when status !== 'ALL' so filtering to PENDING/DRAFT shows their numbers clearly!
  // Let's document that clearly in demographicSummary.beneficiaryCountsNote.

  const totalBeneficiaries = metricBaseActivities.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
  const totalMale = metricBaseActivities.reduce((s, a) => s + (a.beneficiariesMale || 0), 0);
  const totalFemale = metricBaseActivities.reduce((s, a) => s + (a.beneficiariesFemale || 0), 0);
  const totalYouth = metricBaseActivities.reduce((s, a) => s + (a.youthBeneficiaries || 0), 0);

  const genderedSum = totalMale + totalFemale;
  const unspecifiedGenderRemainder = Math.max(0, totalBeneficiaries - genderedSum);
  const malePctOfGendered = genderedSum > 0 ? Number(((totalMale / genderedSum) * 100).toFixed(1)) : 0;
  const femalePctOfGendered = genderedSum > 0 ? Number((100 - malePctOfGendered).toFixed(1)) : 0;
  const youthOverflowWarning = totalYouth > totalBeneficiaries;
  const nonYouthRemainder =
    !youthOverflowWarning && totalBeneficiaries >= totalYouth
      ? totalBeneficiaries - totalYouth
      : null;
  const youthPctOfTotal =
    totalBeneficiaries > 0
      ? Number(Math.min(100, (totalYouth / totalBeneficiaries) * 100).toFixed(1))
      : 0;

  const demographicSummary: PillarDemographicSummary = {
    totalBeneficiaries,
    male: totalMale,
    female: totalFemale,
    unspecifiedGenderRemainder,
    malePctOfGendered,
    femalePctOfGendered,
    youth: totalYouth,
    nonYouthRemainder,
    youthPctOfTotal,
    youthOverflowWarning,
    beneficiaryCountsNote:
      'Reported figures represent aggregate activity participation reach from verified project submissions (activities do not enforce a unique citizen ID ledger across separate programmes).',
  };

  // 5. Linked Indicators & Measurements strictly scoped to this pillar
  const linkedIndicators = indicators.filter((ind) => ind.pillar === pillarId);
  const filteredActivityIds = new Set(filteredActivities.map((a) => a.id));
  const linkedMeasurements = measurements.filter((m) => filteredActivityIds.has(m.activity_id));

  // 6. Targets & Achievement Rate (Authorized roles only via RLS view hcd_lga_target_performance)
  const scopedTargets = targetPerformanceRows.filter((t) => {
    if (t.pillar && t.pillar !== pillarId) return false;
    if (!t.pillar) {
      const ind = indicatorByCode.get(t.indicator_code);
      if (!ind || ind.pillar !== pillarId) return false;
    }
    if (filters.year !== 'ALL' && String(t.reporting_year) !== filters.year) return false;
    if (filters.senatorialDistrict !== 'ALL') {
      const dist = lgaDistrictMap.get(t.lga_id);
      if (dist !== filters.senatorialDistrict) return false;
    }
    if (filters.lgaId !== 'ALL' && t.lga_id !== filters.lgaId) return false;
    return true;
  });

  let targetSummary: PillarTargetSummary;
  if (!isAuthorizedOfficer) {
    targetSummary = {
      authorized: false,
      status: 'auth_required',
      message:
        'Official LGA numerical targets are restricted to signed-in LGA Desk Officers and State Executives under database access controls.',
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      rows: [],
    };
  } else if (targetLoadError) {
    targetSummary = {
      authorized: true,
      status: 'load_error',
      message: `Target performance data could not be loaded: ${targetLoadError}`,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      rows: [],
    };
  } else if (scopedTargets.length === 0) {
    targetSummary = {
      authorized: true,
      status: 'no_targets_set',
      message: 'No approved numerical indicator targets are currently configured for the selected pillar filters.',
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      rows: [],
    };
  } else {
    // Different indicators can use different units; aggregate only one indicator at a time.
    const countTargets = scopedTargets.filter((t) => t.target_metric_type === 'count');
    const countIndicatorCodes = new Set(countTargets.map((t) => [t.indicator_code, t.reporting_year, t.period_start, t.period_end].join('|')));
    const hasComparableCountTargets = countTargets.length > 0 && countIndicatorCodes.size === 1;
    const sumTarget = hasComparableCountTargets
      ? countTargets.reduce((s, t) => s + Number(t.target_value || 0), 0)
      : null;
    const sumActual = hasComparableCountTargets
      ? countTargets.reduce((s, t) => s + Number(t.actual_value || 0), 0)
      : null;
    const avgRate =
      hasComparableCountTargets && sumTarget !== null && sumTarget > 0 && sumActual !== null
        ? Number(((sumActual / sumTarget) * 100).toFixed(1))
        : null;

    targetSummary = {
      authorized: true,
      status: 'available',
      message: `${scopedTargets.length} approved target-performance record(s) across ${new Set(scopedTargets.map((t) => t.lga_id)).size} LGA(s).`,
      totalTargetValue: sumTarget,
      totalActualValue: sumActual,
      achievementRate: avgRate,
      indicatorCount: new Set(scopedTargets.map((t) => t.indicator_code)).size,
      lgasWithTargetsCount: new Set(scopedTargets.map((t) => t.lga_id)).size,
      rows: scopedTargets,
    };
  }

  // 7. Budget & Financial Resource Analysis (NEVER fabricate or equate budgetNgn to expenditure)
  const totalReportedBudget = metricBaseActivities.reduce((s, a) => s + (a.budgetNgn || 0), 0);
  const reportedBudgetActivityCount = metricBaseActivities.filter((a) => (a.budgetNgn || 0) > 0).length;
  const zeroBudgetActivityCount = metricBaseActivities.length - reportedBudgetActivityCount;
  const budgetPerBeneficiary =
    totalBeneficiaries > 0 && totalReportedBudget > 0
      ? Math.round(totalReportedBudget / totalBeneficiaries)
      : null;

  // Check if any measurement carries verified disaggregation financial fields (e.g. CC-DEM-03)
  let sumApprovedAllocation = 0;
  let hasApprovedAllocationData = false;
  let sumActualExpenditure = 0;
  let hasActualExpenditureData = false;

  linkedMeasurements.forEach((m) => {
    const dis = m.disaggregation || {};
    if (typeof dis.approved_budget_ngn === 'number' && Number.isFinite(dis.approved_budget_ngn)) {
      sumApprovedAllocation += dis.approved_budget_ngn;
      hasApprovedAllocationData = true;
    }
    if (typeof dis.actual_expenditure_ngn === 'number' && Number.isFinite(dis.actual_expenditure_ngn)) {
      sumActualExpenditure += dis.actual_expenditure_ngn;
      hasActualExpenditureData = true;
    }
  });

  const approvedAllocation = hasApprovedAllocationData ? sumApprovedAllocation : null;
  const actualExpenditure = hasActualExpenditureData ? sumActualExpenditure : null;
  // Reported activity budgets are not the denominator for financial utilization.
  const utilizationRatePct =
    actualExpenditure !== null && approvedAllocation !== null && approvedAllocation > 0
      ? Number(((actualExpenditure / approvedAllocation) * 100).toFixed(1))
      : null;

  // 8. All 31 LGAs Comparison Matrix (Strict Pillar Isolation + Missing vs Zero Distinction)
  const raw31Rows: PillarLgaRow[] = ALL_31_LGAS.map((lga) => {
    const lgaAllFiltered = filteredActivities.filter((a) => a.lgaId === lga.id);
    const lgaMetricActs = metricBaseActivities.filter((a) => a.lgaId === lga.id);

    const pubCount = lgaAllFiltered.filter((a) => a.status === 'PUBLISHED').length;
    const pendCount = isAuthorizedOfficer
      ? lgaAllFiltered.filter((a) => a.status === 'PENDING_APPROVAL').length
      : 0;
    const drftCount = isAuthorizedOfficer
      ? lgaAllFiltered.filter((a) => a.status === 'DRAFT').length
      : 0;
    const rejCount = isAuthorizedOfficer
      ? lgaAllFiltered.filter((a) => a.status === 'REJECTED_DRAFT').length
      : 0;

    const lgaBen = lgaMetricActs.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
    const lgaMale = lgaMetricActs.reduce((s, a) => s + (a.beneficiariesMale || 0), 0);
    const lgaFemale = lgaMetricActs.reduce((s, a) => s + (a.beneficiariesFemale || 0), 0);
    const lgaYouth = lgaMetricActs.reduce((s, a) => s + (a.youthBeneficiaries || 0), 0);
    const lgaBudget = lgaMetricActs.reduce((s, a) => s + (a.budgetNgn || 0), 0);

    const progressValues = lgaMetricActs
      .map((a) => a.overallProgress)
      .filter((p): p is number => typeof p === 'number' && Number.isFinite(p));
    const avgProgressPct =
      progressValues.length > 0
        ? Math.round(progressValues.reduce((s, p) => s + p, 0) / progressValues.length)
        : null;

    const lgaTargets = scopedTargets.filter((t) => t.lga_id === lga.id);
    const lgaCountTargets = lgaTargets.filter((t) => t.target_metric_type === 'count');
    const lgaCountIndicatorCodes = new Set(lgaCountTargets.map((t) => [t.indicator_code, t.reporting_year, t.period_start, t.period_end].join('|')));
    const hasComparableLgaTargets = lgaCountTargets.length > 0 && lgaCountIndicatorCodes.size === 1;
    const lgaTargetValue = hasComparableLgaTargets
      ? lgaCountTargets.reduce((s, t) => s + Number(t.target_value || 0), 0)
      : null;
    const lgaTargetActualValue = hasComparableLgaTargets
      ? lgaCountTargets.reduce((s, t) => s + Number(t.actual_value || 0), 0)
      : null;
    const lgaAchievementRate =
      lgaTargetValue !== null && lgaTargetValue > 0 && lgaTargetActualValue !== null
        ? Number(((lgaTargetActualValue / lgaTargetValue) * 100).toFixed(1))
        : null;

    // Reporting status reflects publication state, not just officer visibility.
    let reportingStatus: PillarLgaRow['reportingStatus'] = 'no_activity';
    if (pubCount > 0) reportingStatus = 'reported';
    else if (pendCount > 0) reportingStatus = 'pending_only';
    else if (drftCount > 0) reportingStatus = 'draft_only';
    else if (rejCount > 0) reportingStatus = 'rejected_only';

    const dates = lgaAllFiltered
      .map((a) => resolveActivityDateInfo(a).isoDate)
      .filter((d): d is string => Boolean(d))
      .sort((a, b) => b.localeCompare(a));

    const updatedDates = lgaAllFiltered
      .map((a) => a.updatedAt)
      .filter((d): d is string => Boolean(d))
      .sort((a, b) => b.localeCompare(a));

    const genderSum = lgaMale + lgaFemale;

    return {
      lgaId: lga.id,
      lgaName: lga.name,
      headquarters: lga.headquarters,
      senatorialDistrict: lga.senatorialDistrict,
      populationEstimate: lga.populationEstimate,
      reportingStatus,
      authorizedActivityCount: lgaAllFiltered.length,
      publishedCount: pubCount,
      pendingCount: pendCount,
      draftCount: drftCount,
      rejectedCount: rejCount,
      beneficiariesTotal: lgaBen,
      beneficiariesMale: lgaMale,
      beneficiariesFemale: lgaFemale,
      youthBeneficiaries: lgaYouth,
      budgetNgn: lgaBudget,
      budgetPerBeneficiary: lgaBen > 0 && lgaBudget > 0 ? Math.round(lgaBudget / lgaBen) : null,
      beneficiarySharePct:
        totalBeneficiaries > 0 ? Number(((lgaBen / totalBeneficiaries) * 100).toFixed(1)) : 0,
      femaleSharePct: genderSum > 0 ? Number(((lgaFemale / genderSum) * 100).toFixed(1)) : 0,
      youthSharePct:
        lgaBen > 0 ? Number(Math.min(100, (lgaYouth / lgaBen) * 100).toFixed(1)) : 0,
      avgProgressPct,
      targetValue: lgaTargetValue,
      targetActualValue: lgaTargetActualValue,
      achievementRate: lgaAchievementRate,
      targetIndicatorCount: lgaTargets.length,
      latestActivityDate: dates[0] || null,
      lastUpdatedAt: updatedDates[0] || null,
      rankByBeneficiaries: null,
    };
  });

  // Assign rank only to LGAs with recorded activity reach
  const reportingByBen = [...raw31Rows]
    .filter((r) => r.beneficiariesTotal > 0)
    .sort((a, b) => b.beneficiariesTotal - a.beneficiariesTotal);
  const rankMap = new Map<string, number>();
  reportingByBen.forEach((row, index) => rankMap.set(row.lgaId, index + 1));

  const all31LgaRows = raw31Rows
    .map((row) => ({
      ...row,
      rankByBeneficiaries: rankMap.get(row.lgaId) ?? null,
    }))
    .sort((a, b) => {
      if (b.beneficiariesTotal !== a.beneficiariesTotal) {
        return b.beneficiariesTotal - a.beneficiariesTotal;
      }
      if (b.authorizedActivityCount !== a.authorizedActivityCount) {
        return b.authorizedActivityCount - a.authorizedActivityCount;
      }
      return a.lgaName.localeCompare(b.lgaName);
    });

  const qualifyingLgasCount = all31LgaRows.filter((r) => r.reportingStatus === 'reported').length;
  const reportingLgasCount = all31LgaRows.filter((r) => r.authorizedActivityCount > 0).length;
  const lgaCoveragePct = Number(((qualifyingLgasCount / 31) * 100).toFixed(1));

  const perLgaBudgetBreakdown = all31LgaRows
    .filter((r) => r.budgetNgn > 0)
    .sort((a, b) => b.budgetNgn - a.budgetNgn)
    .map((r) => ({
      lgaId: r.lgaId,
      lgaName: r.lgaName,
      senatorialDistrict: r.senatorialDistrict,
      budgetNgn: r.budgetNgn,
      beneficiariesTotal: r.beneficiariesTotal,
      costPerBeneficiary: r.budgetPerBeneficiary,
      shareOfBudgetPct:
        totalReportedBudget > 0
          ? Number(((r.budgetNgn / totalReportedBudget) * 100).toFixed(1))
          : 0,
    }));

  const budgetAnalysis: PillarBudgetAnalysis = {
    totalReportedBudget,
    reportedBudgetActivityCount,
    zeroBudgetActivityCount,
    budgetPerBeneficiary,
    approvedAllocation,
    actualExpenditure,
    utilizationRatePct,
    financialAvailabilityNote:
      approvedAllocation === null && actualExpenditure === null
        ? 'Approved budget allocations and actual expenditure drawdowns are not tracked as separate columns on the grassroots activity schema; reported project budgets reflect approved activity submission estimates.'
        : 'Actual financial figures are sourced exclusively from verified indicator financial disaggregation records. Utilization = actual expenditure ÷ approved allocation; unavailable if either value is missing or allocation is zero.',
    perLgaBudgetBreakdown,
  };

  // 9. Performance Over Time & Strict Period-over-Period Comparison
  const periodMap = new Map<string, PillarTimeSeriesPoint>();
  filteredActivities.forEach((act) => {
    const info = resolveActivityDateInfo(act);
    if (!info.monthKey || !info.monthLabel) return;
    const isMetricIncluded =
      isAuthorizedOfficer && filters.status !== 'ALL' ? true : act.status === 'PUBLISHED';

    const existing = periodMap.get(info.monthKey) || {
      periodKey: info.monthKey,
      periodLabel: info.monthLabel,
      activityCount: 0,
      publishedCount: 0,
      beneficiariesTotal: 0,
      beneficiariesMale: 0,
      beneficiariesFemale: 0,
      youthBeneficiaries: 0,
      budgetNgn: 0,
    };

    existing.activityCount += 1;
    if (act.status === 'PUBLISHED') existing.publishedCount += 1;
    if (isMetricIncluded) {
      existing.beneficiariesTotal += act.beneficiariesTotal || 0;
      existing.beneficiariesMale += act.beneficiariesMale || 0;
      existing.beneficiariesFemale += act.beneficiariesFemale || 0;
      existing.youthBeneficiaries += act.youthBeneficiaries || 0;
      existing.budgetNgn += act.budgetNgn || 0;
    }
    periodMap.set(info.monthKey, existing);
  });

  const timeSeries = Array.from(periodMap.values()).sort((a, b) =>
    a.periodKey.localeCompare(b.periodKey)
  );

  let periodOverPeriodDelta: PillarPeriodDelta | null = null;
  let historicalTrendNote = '';
  if (timeSeries.length >= 2) {
    const curr = timeSeries[timeSeries.length - 1];
    const prev = timeSeries[timeSeries.length - 2];
    const beneficiariesDeltaPct =
      prev.beneficiariesTotal > 0
        ? Number(
            (((curr.beneficiariesTotal - prev.beneficiariesTotal) / prev.beneficiariesTotal) * 100).toFixed(1)
          )
        : null;
    const activitiesDeltaPct =
      prev.activityCount > 0
        ? Number((((curr.activityCount - prev.activityCount) / prev.activityCount) * 100).toFixed(1))
        : null;
    periodOverPeriodDelta = {
      currentPeriodLabel: curr.periodLabel,
      previousPeriodLabel: prev.periodLabel,
      currentBeneficiaries: curr.beneficiariesTotal,
      previousBeneficiaries: prev.beneficiariesTotal,
      beneficiariesDeltaPct,
      currentActivities: curr.activityCount,
      previousActivities: prev.activityCount,
      activitiesDeltaPct,
    };
    historicalTrendNote = `Computed across ${timeSeries.length} recorded monthly period(s) from activity dates (${timeSeries[0].periodLabel} – ${curr.periodLabel}).`;
  } else {
    historicalTrendNote =
      'Historical period-over-period comparison is not yet available (fewer than 2 distinct monthly reporting periods recorded for the current filter scope).';
  }

  // 10. Data-Quality & Completeness Warnings
  const dataQualityWarnings: string[] = [];
  if (unassignedPillarActivities.length > 0) {
    dataQualityWarnings.push(
      `${unassignedPillarActivities.length} record(s) outside the 6 canonical pillars were excluded from pillar totals and flagged for administrative pillar assignment review.`
    );
  }
  if (youthOverflowWarning) {
    dataQualityWarnings.push(
      `Reported youth beneficiaries (${totalYouth.toLocaleString()}) exceed total reported beneficiaries (${totalBeneficiaries.toLocaleString()}); review activity demographic entries.`
    );
  }
  if (zeroBudgetActivityCount > 0 && metricBaseActivities.length > 0) {
    dataQualityWarnings.push(
      `${zeroBudgetActivityCount} of ${metricBaseActivities.length} reporting activity record(s) report ₦0 / unspecified budget allocation.`
    );
  }
  const missingDateCount = filteredActivities.filter(
    (a) => !a.startDate && !a.completionDate
  ).length;
  if (missingDateCount > 0) {
    dataQualityWarnings.push(
      `${missingDateCount} activity record(s) lack start or completion dates and are omitted from monthly time-series charts.`
    );
  }

  // 11. Pillar Metadata & Statistical Narrative
  const meta = PILLARS[pillarId];
  const pillarName = getPillarDisplayName(pillarId, pillars);
  const pillarDescription = getPillarDescription(pillarId, pillars) || meta?.description || '';
  const pillarTagline = meta?.tagline || '';
  const pillarColor = meta?.color || '#0E6B4D';
  const subCategories = meta?.subCategories || [];

  const nonReportingLgas = all31LgaRows.filter((r) => r.reportingStatus !== 'reported');
  const topReportingLgas = all31LgaRows
    .filter((r) => r.beneficiariesTotal > 0)
    .slice(0, 3);

  const narrativeSummary =
    metricBaseActivities.length === 0
      ? `${pillarName} currently has no qualifying activity records matching the active filters across the 31 Local Government Areas.`
      : `${pillarName} spans ${qualifyingLgasCount} of 31 LGAs (${lgaCoveragePct}% statewide coverage), recording ${totalBeneficiaries.toLocaleString()} participant reach instances across ${metricBaseActivities.length} qualifying activit${metricBaseActivities.length === 1 ? 'y' : 'ies'} and ₦${(totalReportedBudget / 1_000_000).toFixed(2)}M in reported project budgets.${
          topReportingLgas.length > 0
            ? ` Leading contributor: ${topReportingLgas[0].lgaName} LGA (${topReportingLgas[0].beneficiariesTotal.toLocaleString()} beneficiaries, ${topReportingLgas[0].beneficiarySharePct}% of pillar total).`
            : ''
        }`;

  // 12. Deterministic Statistical Insights vs Action Recommendations (Section J)
  const factualFindings: string[] = [];
  const actionRecommendations: string[] = [];

  if (metricBaseActivities.length === 0) {
    factualFindings.push(
      `No qualifying activity records exist under ${pillarName} for the selected filter combination.`
    );
    actionRecommendations.push(
      `Confirm LGA desk submissions and workflow publication status for ${pillarName} before expanding filter boundaries.`
    );
  } else {
    factualFindings.push(
      `${qualifyingLgasCount} of 31 Local Government Areas (${lgaCoveragePct}%) have qualifying records under ${pillarName}; ${nonReportingLgas.length} LGA(s) currently have zero recorded submissions.`
    );

    if (topReportingLgas.length > 0) {
      const topShare = topReportingLgas[0].beneficiarySharePct;
      factualFindings.push(
        `${topReportingLgas[0].lgaName} LGA accounts for ${topShare}% (${topReportingLgas[0].beneficiariesTotal.toLocaleString()}) of reported participant reach in this pillar.`
      );
      if (topShare >= 40 && qualifyingLgasCount >= 2) {
        actionRecommendations.push(
          `Examine whether ${topReportingLgas[0].lgaName} LGA concentration reflects targeted multi-council hub programming or reporting gaps in neighboring councils.`
        );
      }
    }

    if (genderedSum > 0) {
      factualFindings.push(
        `Gender split among gender-disaggregated beneficiaries stands at ${femalePctOfGendered}% female (${totalFemale.toLocaleString()}) and ${malePctOfGendered}% male (${totalMale.toLocaleString()}).`
      );
      if (femalePctOfGendered < 40) {
        actionRecommendations.push(
          `Review female outreach and gender-disaggregated reporting coverage in ${pillarName} activities where female participation is below 40%.`
        );
      }
    } else {
      factualFindings.push('Gender-disaggregated beneficiary counts are not yet populated for matching records.');
    }

    if (totalBeneficiaries > 0) {
      factualFindings.push(
        `Youth participation accounts for ${youthPctOfTotal}% (${totalYouth.toLocaleString()}) of reported beneficiary reach.`
      );
    }

    // Senatorial district coverage check
    const uyoReporting = all31LgaRows.filter(
      (r) => r.senatorialDistrict.includes('North-East') && r.reportingStatus === 'reported'
    ).length;
    const ikotReporting = all31LgaRows.filter(
      (r) => r.senatorialDistrict.includes('North-West') && r.reportingStatus === 'reported'
    ).length;
    const eketReporting = all31LgaRows.filter(
      (r) => r.senatorialDistrict.includes('South') && r.reportingStatus === 'reported'
    ).length;
    factualFindings.push(
      `District reach: Uyo NE (${uyoReporting}/9 LGAs), Ikot Ekpene NW (${ikotReporting}/10 LGAs), Eket South (${eketReporting}/12 LGAs).`
    );

    if (nonReportingLgas.length > 0) {
      const sampleNames = nonReportingLgas
        .slice(0, 5)
        .map((r) => r.lgaName)
        .join(', ');
      actionRecommendations.push(
        `Follow up with focal desk officers in non-reporting LGAs (${sampleNames}${nonReportingLgas.length > 5 ? `, and ${nonReportingLgas.length - 5} more` : ''}) to confirm whether zero entries reflect inactivity or pending reporting.`
      );
    }

    if (isAuthorizedOfficer && (pendingActivitiesCount || 0) > 0) {
      actionRecommendations.push(
        `Review and verify ${pendingActivitiesCount} pending submission(s) awaiting State Executive publication sign-off in this pillar.`
      );
    }

    if (isAuthorizedOfficer && targetSummary.status === 'no_targets_set') {
      actionRecommendations.push(
        `Configure approved indicator targets for ${pillarName} so LGA achievement rates can be benchmarked against ARISE HCD deliverables.`
      );
    }
  }

  const allUpdatedTimestamps = [
    ...filteredActivities.map((a) => a.updatedAt).filter(Boolean),
    lastDatabaseSyncTime || '',
  ]
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a));

  return {
    pillarId,
    pillarName,
    pillarDescription,
    pillarTagline,
    pillarColor,
    subCategories,
    isAuthorizedOfficer,
    viewerScopeLabel,
    availableYears,
    authorizedStatusOptions,
    scopedUnfilteredCount: pillarScopedActivities.length,
    filteredActivities,
    registeredActivitiesCount,
    publishedActivitiesCount,
    pendingActivitiesCount,
    draftActivitiesCount,
    reportingLgasCount,
    qualifyingLgasCount,
    lgaCoveragePct,
    totalBeneficiaries,
    demographicSummary,
    targetSummary,
    budgetAnalysis,
    all31LgaRows,
    timeSeries,
    periodOverPeriodDelta,
    historicalTrendNote,
    linkedIndicators,
    linkedMeasurementsCount: linkedMeasurements.length,
    unassignedPillarActivities,
    dataQualityWarnings,
    narrativeSummary,
    insights: {
      factualFindings,
      actionRecommendations,
    },
    latestUpdatedTimestamp: allUpdatedTimestamps[0] || null,
  };
};

/**
 * Sorts the 31 LGA rows cleanly according to the selected Ranking metric.
 */
export const rankPillarLgas = (
  rows: PillarLgaRow[],
  metric: PillarRankingMetric
): PillarLgaRow[] => {
  if (metric === 'lowest_reporting') {
    const reporting = rows.filter((r) => r.reportingStatus === 'reported');
    return [...reporting].sort((a, b) => {
      if (a.beneficiariesTotal !== b.beneficiariesTotal) {
        return a.beneficiariesTotal - b.beneficiariesTotal;
      }
      return a.lgaName.localeCompare(b.lgaName);
    });
  }

  return [...rows].sort((a, b) => {
    if (metric === 'beneficiaries') {
      if (b.beneficiariesTotal !== a.beneficiariesTotal) {
        return b.beneficiariesTotal - a.beneficiariesTotal;
      }
    } else if (metric === 'activities') {
      if (b.authorizedActivityCount !== a.authorizedActivityCount) {
        return b.authorizedActivityCount - a.authorizedActivityCount;
      }
    } else if (metric === 'achievement_rate') {
      const rateA = a.achievementRate ?? -1;
      const rateB = b.achievementRate ?? -1;
      if (rateB !== rateA) return rateB - rateA;
    } else if (metric === 'budget') {
      if (b.budgetNgn !== a.budgetNgn) return b.budgetNgn - a.budgetNgn;
    } else if (metric === 'female') {
      if (b.beneficiariesFemale !== a.beneficiariesFemale) {
        return b.beneficiariesFemale - a.beneficiariesFemale;
      }
    } else if (metric === 'youth') {
      if (b.youthBeneficiaries !== a.youthBeneficiaries) {
        return b.youthBeneficiaries - a.youthBeneficiaries;
      }
    }
    return a.lgaName.localeCompare(b.lgaName);
  });
};

/**
 * Builds the scoped Individual LGA Pillar Profile for Section 5 drilldown.
 */
export const buildPillarLgaProfile = (
  lgaId: string,
  analytics: PillarDashboardAnalytics,
  measurements: ActivityMeasurement[]
): PillarLgaProfile | null => {
  const row = analytics.all31LgaRows.find((r) => r.lgaId === lgaId);
  if (!row) return null;

  const lgaActivities = analytics.filteredActivities.filter((a) => a.lgaId === lgaId);
  const actIdSet = new Set(lgaActivities.map((a) => a.id));
  const lgaMeasurements = measurements.filter((m) => actIdSet.has(m.activity_id));
  const lgaTargetRows = analytics.targetSummary.rows.filter((t) => t.lga_id === lgaId);

  const districtPeers = analytics.all31LgaRows.filter(
    (r) => r.senatorialDistrict === row.senatorialDistrict
  );
  const districtReporting = districtPeers.filter((r) => r.reportingStatus === 'reported').length;

  const shareDescription =
    analytics.totalBeneficiaries > 0 && row.beneficiariesTotal > 0
      ? `${row.lgaName} accounts for ${row.beneficiarySharePct}% of total reported participant reach under ${analytics.pillarName}${row.rankByBeneficiaries ? ` (Rank #${row.rankByBeneficiaries} among reporting councils)` : ''}.`
      : `${row.lgaName} currently contributes 0% of verified beneficiary reach under ${analytics.pillarName} for the active filter scope.`;

  return {
    pillarId: analytics.pillarId,
    pillarName: analytics.pillarName,
    lgaRow: row,
    activities: lgaActivities,
    measurements: lgaMeasurements,
    targetRows: lgaTargetRows,
    shareDescription,
    districtPeerCount: districtPeers.length,
    districtPeerReportingCount: districtReporting,
  };
};

export const getCrossCuttingSegmentLabel = (segmentId?: string | null): string => {
  if (!segmentId) return 'General Pillar Delivery';
  const found = CROSS_CUTTING_SEGMENTS.find((s) => s.id === segmentId);
  return found ? found.name : segmentId;
};

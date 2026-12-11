import {
  ActivityMeasurement,
  ActivityStatus,
  FiscalQuarterFilter,
  HCDActivity,
  HCDLgaTargetPerformance,
  HCDPillar,
  HCDReportingIndicator,
  LgaReportingStatus,
  PillarId,
  PillarSegment,
  SenatorialDistrict,
  TargetDirection,
  TargetMetricType,
  TargetSummaryStatus,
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

export const LGA_REPORTING_STATUS_LABELS: Record<LgaReportingStatus, string> = {
  reported: 'Published Report',
  pending_only: 'Pending Approval',
  draft_only: 'Draft Only',
  rejected_only: 'Rejected Only',
  no_activity: 'No Activity',
};

export const TARGET_SUMMARY_STATUS_LABELS: Record<TargetSummaryStatus, string> = {
  available: 'Available',
  no_targets_set: 'No Targets Set',
  auth_required: 'Sign-In Required',
  load_error: 'Target Load Error',
};

export type TargetFetchState = 'idle' | 'loading' | 'loaded' | 'auth_required' | 'error';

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

/**
 * Resolves the effective measurement unit from backend view `hcd_lga_target_performance`
 * (`target_unit`, `catalogue_unit`) or fallback `measurement_unit`.
 */
export const resolveTargetUnit = (row: Partial<HCDLgaTargetPerformance>): string => {
  return (row.target_unit || row.measurement_unit || row.catalogue_unit || '').trim();
};

/**
 * Resolves a display achievement tier from backend `achievement_status`
 * (`calculated`, `no_data`, `compare_to_target`, `target_zero_review`, etc.).
 */
export const resolveTargetAchievementTier = (row: HCDLgaTargetPerformance): string => {
  const status = row.achievement_status || '';
  if (
    status === 'no_data' ||
    status === 'compare_to_target' ||
    status === 'target_zero_review' ||
    status === 'achieved' ||
    status === 'on_track' ||
    status === 'lagging' ||
    status === 'critical'
  ) {
    return status;
  }
  if (row.actual_value === null || row.actual_value === undefined) {
    return 'no_data';
  }
  if (row.target_direction === 'maintain') {
    return 'compare_to_target';
  }
  if (row.target_direction === 'higher_is_better' && Number(row.target_value) === 0) {
    return 'target_zero_review';
  }
  if (
    row.achievement_rate !== null &&
    row.achievement_rate !== undefined &&
    Number.isFinite(Number(row.achievement_rate))
  ) {
    const rate = Number(row.achievement_rate);
    if (rate >= 100) return 'achieved';
    if (rate >= 75) return 'on_track';
    if (rate >= 50) return 'lagging';
    return 'critical';
  }
  return status || 'no_data';
};

export interface TargetAggregationOutcome {
  compatible: boolean;
  nonComparabilityReason: string | null;
  totalTargetValue: number | null;
  totalActualValue: number | null;
  achievementRate: number | null;
  unit: string | null;
}

/**
 * Safely aggregates target performance rows ONLY when all rows share the same
 * indicator, unit, metric type, direction, and reporting year.
 * Never coerces missing `actual_value === null` to 0, and never sums or averages
 * heterogeneous indicators, units, or periods.
 */
export const aggregateCompatibleTargets = (
  groupRows: HCDLgaTargetPerformance[]
): TargetAggregationOutcome => {
  if (groupRows.length === 0) {
    return {
      compatible: true,
      nonComparabilityReason: null,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      unit: null,
    };
  }

  if (groupRows.length === 1) {
    const single = groupRows[0];
    const unit = resolveTargetUnit(single) || null;
    const hasActual = single.actual_value !== null && single.actual_value !== undefined && Number.isFinite(Number(single.actual_value));
    const hasRate = single.achievement_rate !== null && single.achievement_rate !== undefined && Number.isFinite(Number(single.achievement_rate));
    const isMaintainOrZero =
      single.target_direction === 'maintain' ||
      single.achievement_status === 'compare_to_target' ||
      single.achievement_status === 'target_zero_review' ||
      (single.target_direction === 'higher_is_better' && Number(single.target_value) === 0);

    return {
      compatible: true,
      nonComparabilityReason: null,
      totalTargetValue: Number.isFinite(Number(single.target_value)) ? Number(single.target_value) : null,
      totalActualValue: hasActual ? Number(single.actual_value) : null,
      achievementRate: !isMaintainOrZero && hasActual && hasRate ? Number(Number(single.achievement_rate).toFixed(1)) : null,
      unit,
    };
  }

  const indicatorCodes = new Set(groupRows.map((r) => r.indicator_code));
  const units = new Set(groupRows.map((r) => resolveTargetUnit(r).toLowerCase()).filter(Boolean));
  const metricTypes = new Set(groupRows.map((r) => r.target_metric_type));
  const directions = new Set(groupRows.map((r) => r.target_direction));
  const years = new Set(groupRows.map((r) => r.reporting_year));

  const reasons: string[] = [];
  if (indicatorCodes.size > 1) {
    reasons.push(`${indicatorCodes.size} distinct indicators`);
  }
  if (units.size > 1) {
    reasons.push(`${units.size} distinct measurement units`);
  }
  if (metricTypes.size > 1) {
    reasons.push(`${metricTypes.size} distinct metric types`);
  }
  if (directions.size > 1) {
    reasons.push(`${directions.size} distinct target directions`);
  }
  if (years.size > 1) {
    reasons.push(`${years.size} distinct reporting years`);
  }

  if (reasons.length > 0) {
    return {
      compatible: false,
      nonComparabilityReason: `Non-comparable target scope (${reasons.join(', ')}): aggregate totals and rates are suppressed to prevent cross-indicator or cross-period distortion.`,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      unit: null,
    };
  }

  const sample = groupRows[0];
  const resolvedUnit = resolveTargetUnit(sample) || null;
  const metricType = sample.target_metric_type;
  const direction = sample.target_direction;
  const isAdditive = metricType === 'count' || metricType === 'currency';

  const actualRows = groupRows.filter(
    (r) => r.actual_value !== null && r.actual_value !== undefined && Number.isFinite(Number(r.actual_value))
  );

  let totalTargetValue: number | null = null;
  let totalActualValue: number | null = null;

  if (isAdditive) {
    totalTargetValue = groupRows.reduce((s, r) => s + Number(r.target_value || 0), 0);
    totalActualValue =
      actualRows.length > 0
        ? actualRows.reduce((s, r) => s + Number(r.actual_value), 0)
        : null;
  }

  let achievementRate: number | null = null;
  if (direction === 'maintain') {
    achievementRate = null;
  } else if (isAdditive) {
    if (actualRows.length === 0 || totalActualValue === null || totalTargetValue === null) {
      achievementRate = null;
    } else if (direction === 'higher_is_better') {
      achievementRate =
        totalTargetValue > 0
          ? Number(((totalActualValue / totalTargetValue) * 100).toFixed(1))
          : null;
    } else if (direction === 'lower_is_better') {
      achievementRate =
        totalActualValue > 0
          ? Number(((totalTargetValue / totalActualValue) * 100).toFixed(1))
          : 100;
    }
  } else {
    // Non-additive homogeneous single-indicator/single-year rates or percentages:
    // average only valid backend rates when no row is target_zero_review/maintain
    const hasSpecialStatus = groupRows.some(
      (r) =>
        r.achievement_status === 'compare_to_target' ||
        r.achievement_status === 'target_zero_review'
    );
    const validRates = groupRows
      .map((r) => r.achievement_rate)
      .filter((r): r is number => r !== null && r !== undefined && Number.isFinite(Number(r)));
    if (!hasSpecialStatus && validRates.length > 0) {
      achievementRate = Number(
        (validRates.reduce((s, r) => s + Number(r), 0) / validRates.length).toFixed(1)
      );
    }
  }

  return {
    compatible: true,
    nonComparabilityReason: null,
    totalTargetValue,
    totalActualValue,
    achievementRate,
    unit: resolvedUnit,
  };
};

export interface PillarIndicatorTargetAggregate {
  indicatorCode: string;
  indicatorName: string;
  reportingYear: number;
  unit: string;
  targetMetricType: TargetMetricType;
  targetDirection: TargetDirection;
  aggregationMethod: string | null;
  lgaCount: number;
  lgasWithActualCount: number;
  totalTargetValue: number | null;
  totalActualValue: number | null;
  achievementRate: number | null;
  rows: HCDLgaTargetPerformance[];
}

export interface PillarLgaRow {
  lgaId: string;
  lgaName: string;
  headquarters: string;
  senatorialDistrict: SenatorialDistrict;
  populationEstimate: number;
  reportingStatus: LgaReportingStatus;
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
  targetCompatible: boolean;
  targetNonComparabilityReason: string | null;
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
  status: TargetSummaryStatus;
  message: string;
  errorMessage: string | null;
  compatible: boolean;
  nonComparabilityReason: string | null;
  totalTargetValue: number | null;
  totalActualValue: number | null;
  achievementRate: number | null;
  targetUnit: string | null;
  indicatorCount: number;
  lgasWithTargetsCount: number;
  indicatorSummaries: PillarIndicatorTargetAggregate[];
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
  rejectedActivitiesCount: number | null;
  reportingLgasCount: number;
  qualifyingLgasCount: number;
  lgaCoveragePct: number;
  lgaWithoutPublishedCount: number;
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
  targetSummaryStatus: TargetSummaryStatus;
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
 * LGA Desk Officers see PUBLISHED activities plus drafts/pending/rejected for their assigned LGA.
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
  targetFetchStatus?: TargetFetchState;
  targetFetchError?: string | null;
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
    targetFetchStatus = 'loaded',
    targetFetchError = null,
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
      ? `LGA Desk Scope (Published + ${currentUser.assignedLgaName || 'Assigned Council'} Submissions)`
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
    ? filteredActivities.filter((a) => a.status === 'DRAFT').length
    : null;
  const rejectedActivitiesCount = isAuthorizedOfficer
    ? filteredActivities.filter((a) => a.status === 'REJECTED_DRAFT').length
    : null;

  // For aggregate citizen impact metrics: use filteredActivities when an authorized officer explicitly
  // selects a non-ALL workflow status, otherwise anchor on PUBLISHED records so drafts never inflate public totals.
  const metricBaseActivities =
    isAuthorizedOfficer && filters.status !== 'ALL' ? filteredActivities : publishedActivities;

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
  const scopedTargets = isAuthorizedOfficer
    ? targetPerformanceRows.filter((t) => {
        if (currentUser?.role === 'lga_admin') {
          if (!currentUser.assignedLgaId || t.lga_id !== currentUser.assignedLgaId) {
            return false;
          }
        }
        // Official KPI target evaluation uses approved targets (preserve rows without target_status in unit fixtures)
        if (t.target_status !== undefined && t.target_status !== 'approved') {
          return false;
        }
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
      })
    : [];

  let targetSummary: PillarTargetSummary;
  if (!isAuthorizedOfficer || targetFetchStatus === 'auth_required') {
    targetSummary = {
      authorized: false,
      status: 'auth_required',
      message:
        'Official LGA numerical targets are restricted to signed-in LGA Desk Officers and State Executives under database access controls.',
      errorMessage: null,
      compatible: false,
      nonComparabilityReason: null,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      targetUnit: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      indicatorSummaries: [],
      rows: [],
    };
  } else if (targetFetchStatus === 'error') {
    targetSummary = {
      authorized: true,
      status: 'load_error',
      message:
        targetFetchError ||
        'Target performance records could not be loaded from the database. Retry to refresh target-versus-actual metrics.',
      errorMessage: targetFetchError || 'Failed to retrieve target performance view.',
      compatible: false,
      nonComparabilityReason: null,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      targetUnit: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      indicatorSummaries: [],
      rows: [],
    };
  } else if (scopedTargets.length === 0) {
    targetSummary = {
      authorized: true,
      status: 'no_targets_set',
      message:
        'No approved numerical indicator targets are currently configured for the selected pillar filters.',
      errorMessage: null,
      compatible: true,
      nonComparabilityReason: null,
      totalTargetValue: null,
      totalActualValue: null,
      achievementRate: null,
      targetUnit: null,
      indicatorCount: linkedIndicators.length,
      lgasWithTargetsCount: 0,
      indicatorSummaries: [],
      rows: [],
    };
  } else {
    const overallAgg = aggregateCompatibleTargets(scopedTargets);

    // Group per (indicator_code, reporting_year) so heterogeneous targets still display cleanly individually
    const byIndicatorYear = new Map<string, HCDLgaTargetPerformance[]>();
    scopedTargets.forEach((row) => {
      const key = `${row.indicator_code}::${row.reporting_year}`;
      const list = byIndicatorYear.get(key) || [];
      list.push(row);
      byIndicatorYear.set(key, list);
    });

    const indicatorSummaries: PillarIndicatorTargetAggregate[] = Array.from(byIndicatorYear.entries())
      .map(([, groupRows]) => {
        const first = groupRows[0];
        const agg = aggregateCompatibleTargets(groupRows);
        const lgasWithActualCount = groupRows.filter(
          (r) => r.actual_value !== null && r.actual_value !== undefined && Number.isFinite(Number(r.actual_value))
        ).length;
        return {
          indicatorCode: first.indicator_code,
          indicatorName: first.indicator_name || indicatorByCode.get(first.indicator_code)?.indicator_name || first.indicator_code,
          reportingYear: first.reporting_year,
          unit: resolveTargetUnit(first),
          targetMetricType: first.target_metric_type,
          targetDirection: first.target_direction,
          aggregationMethod: first.aggregation_method || null,
          lgaCount: new Set(groupRows.map((r) => r.lga_id)).size,
          lgasWithActualCount,
          totalTargetValue: agg.totalTargetValue,
          totalActualValue: agg.totalActualValue,
          achievementRate: agg.achievementRate,
          rows: groupRows,
        };
      })
      .sort((a, b) => {
        if (b.reportingYear !== a.reportingYear) return b.reportingYear - a.reportingYear;
        return a.indicatorCode.localeCompare(b.indicatorCode);
      });

    const distinctIndicators = new Set(scopedTargets.map((t) => t.indicator_code)).size;
    const distinctLgas = new Set(scopedTargets.map((t) => t.lga_id)).size;

    const summaryMsg = overallAgg.compatible
      ? `${scopedTargets.length} approved target-performance record(s) across ${distinctLgas} LGA(s).`
      : `${scopedTargets.length} approved target-performance record(s) across ${distinctIndicators} indicator(s) and ${distinctLgas} LGA(s). Aggregate target totals/rates are omitted because selected indicators, units, or periods are not comparable.`;

    targetSummary = {
      authorized: true,
      status: 'available',
      message: summaryMsg,
      errorMessage: null,
      compatible: overallAgg.compatible,
      nonComparabilityReason: overallAgg.nonComparabilityReason,
      totalTargetValue: overallAgg.totalTargetValue,
      totalActualValue: overallAgg.totalActualValue,
      achievementRate: overallAgg.achievementRate,
      targetUnit: overallAgg.unit,
      indicatorCount: distinctIndicators,
      lgasWithTargetsCount: distinctLgas,
      indicatorSummaries,
      rows: scopedTargets,
    };
  }

  // 7. Budget & Financial Resource Analysis
  // NEVER equate budgetNgn to approvedAllocation or actualExpenditure, and NEVER divide expenditure by totalReportedBudget.
  const totalReportedBudget = metricBaseActivities.reduce((s, a) => s + (a.budgetNgn || 0), 0);
  const reportedBudgetActivityCount = metricBaseActivities.filter((a) => (a.budgetNgn || 0) > 0).length;
  const zeroBudgetActivityCount = metricBaseActivities.length - reportedBudgetActivityCount;
  const budgetPerBeneficiary =
    totalBeneficiaries > 0 && totalReportedBudget > 0
      ? Math.round(totalReportedBudget / totalBeneficiaries)
      : null;

  const metricActivityIds = new Set(metricBaseActivities.map((a) => a.id));
  const metricMeasurements = measurements.filter((m) => metricActivityIds.has(m.activity_id));

  let sumApprovedAllocation = 0;
  let hasApprovedAllocationData = false;
  let sumActualExpenditure = 0;
  let hasActualExpenditureData = false;
  const explicitUtilizationRates: number[] = [];

  metricMeasurements.forEach((m) => {
    const dis = m.disaggregation || {};
    if (
      typeof dis.approved_budget_ngn === 'number' &&
      Number.isFinite(dis.approved_budget_ngn) &&
      dis.approved_budget_ngn >= 0
    ) {
      sumApprovedAllocation += dis.approved_budget_ngn;
      hasApprovedAllocationData = true;
    }
    if (
      typeof dis.actual_expenditure_ngn === 'number' &&
      Number.isFinite(dis.actual_expenditure_ngn) &&
      dis.actual_expenditure_ngn >= 0
    ) {
      sumActualExpenditure += dis.actual_expenditure_ngn;
      hasActualExpenditureData = true;
    }
    if (
      typeof dis.utilization_rate_pct === 'number' &&
      Number.isFinite(dis.utilization_rate_pct) &&
      dis.utilization_rate_pct >= 0
    ) {
      explicitUtilizationRates.push(dis.utilization_rate_pct);
    }
  });

  const approvedAllocation = hasApprovedAllocationData ? sumApprovedAllocation : null;
  const actualExpenditure = hasActualExpenditureData ? sumActualExpenditure : null;

  // Financial utilization rate strictly uses: Actual Expenditure / Approved Allocation * 100
  let utilizationRatePct: number | null = null;
  if (approvedAllocation !== null && approvedAllocation > 0 && actualExpenditure !== null) {
    utilizationRatePct = Number(((actualExpenditure / approvedAllocation) * 100).toFixed(1));
  } else if (
    approvedAllocation === null &&
    actualExpenditure === null &&
    explicitUtilizationRates.length === 1
  ) {
    utilizationRatePct = Number(explicitUtilizationRates[0].toFixed(1));
  }

  // 8. All 31 LGAs Comparison Matrix (Strict Pillar Isolation + 5 Backend Reporting States)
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
    const lgaTargetAgg = aggregateCompatibleTargets(lgaTargets);

    // Never classify an LGA as 'reported' based merely on visible unpublished drafts/pending/rejected records
    let reportingStatus: LgaReportingStatus = 'no_activity';
    if (pubCount > 0) {
      reportingStatus = 'reported';
    } else if (isAuthorizedOfficer && pendCount > 0) {
      reportingStatus = 'pending_only';
    } else if (isAuthorizedOfficer && drftCount > 0) {
      reportingStatus = 'draft_only';
    } else if (isAuthorizedOfficer && rejCount > 0) {
      reportingStatus = 'rejected_only';
    }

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
      targetValue: lgaTargetAgg.totalTargetValue,
      targetActualValue: lgaTargetAgg.totalActualValue,
      achievementRate: lgaTargetAgg.achievementRate,
      targetCompatible: lgaTargetAgg.compatible,
      targetNonComparabilityReason: lgaTargetAgg.nonComparabilityReason,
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
      if (b.publishedCount !== a.publishedCount) {
        return b.publishedCount - a.publishedCount;
      }
      if (b.authorizedActivityCount !== a.authorizedActivityCount) {
        return b.authorizedActivityCount - a.authorizedActivityCount;
      }
      return a.lgaName.localeCompare(b.lgaName);
    });

  const qualifyingLgasCount = all31LgaRows.filter((r) => r.reportingStatus === 'reported').length;
  const reportingLgasCount = all31LgaRows.filter((r) => r.authorizedActivityCount > 0).length;
  const lgaWithoutPublishedCount = 31 - qualifyingLgasCount;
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

  const financialAvailabilityNote =
    approvedAllocation === null && actualExpenditure === null
      ? 'Approved allocation and actual expenditure drawdowns are not populated on grassroots activity rows; Total Reported Budget reflects project submission estimates only, and Financial Utilization Rate (Actual Expenditure / Approved Allocation) is Not Available.'
      : approvedAllocation !== null && approvedAllocation === 0
      ? 'Approved allocation is ₦0; Financial Utilization Rate (Actual Expenditure / Approved Allocation) is Not Available to avoid zero-division distortion.'
      : 'Approved allocation and actual expenditure figures are sourced from verified indicator financial disaggregation records, distinct from project-level reported budget estimates. Utilization Rate = Actual Expenditure / Approved Allocation × 100.';

  const budgetAnalysis: PillarBudgetAnalysis = {
    totalReportedBudget,
    reportedBudgetActivityCount,
    zeroBudgetActivityCount,
    budgetPerBeneficiary,
    approvedAllocation,
    actualExpenditure,
    utilizationRatePct,
    financialAvailabilityNote,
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
  if (targetSummary.status === 'load_error') {
    dataQualityWarnings.push(
      `Target performance data could not be retrieved (${targetSummary.errorMessage || 'load error'}). Use Retry in the Target Achievement panel.`
    );
  }
  if (targetSummary.status === 'available' && !targetSummary.compatible && targetSummary.nonComparabilityReason) {
    dataQualityWarnings.push(targetSummary.nonComparabilityReason);
  }
  const zeroTargetReviewCount = scopedTargets.filter(
    (t) => resolveTargetAchievementTier(t) === 'target_zero_review'
  ).length;
  if (zeroTargetReviewCount > 0) {
    dataQualityWarnings.push(
      `${zeroTargetReviewCount} approved target record(s) have target value 0 under higher-is-better direction and require target review (achievement rate omitted).`
    );
  }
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
  if (lgaWithoutPublishedCount > 0) {
    dataQualityWarnings.push(
      `${lgaWithoutPublishedCount} of 31 Local Government Areas currently have no published report under this pillar for the active filter scope.`
    );
  }

  // 11. Pillar Metadata & Statistical Narrative
  const meta = PILLARS[pillarId];
  const pillarName = getPillarDisplayName(pillarId, pillars);
  const pillarDescription = getPillarDescription(pillarId, pillars) || meta?.description || '';
  const pillarTagline = meta?.tagline || '';
  const pillarColor = meta?.color || '#0E6B4D';
  const subCategories = meta?.subCategories || [];

  const nonReportingLgas = all31LgaRows.filter((r) => r.reportingStatus === 'no_activity');
  const topReportingLgas = all31LgaRows
    .filter((r) => r.beneficiariesTotal > 0)
    .slice(0, 3);

  const narrativeSummary =
    metricBaseActivities.length === 0
      ? `${pillarName} currently has no qualifying activity records matching the active filters across the 31 Local Government Areas.`
      : `${pillarName} spans ${qualifyingLgasCount} of 31 LGAs with published reports (${lgaCoveragePct}% statewide coverage), recording ${totalBeneficiaries.toLocaleString()} participant reach instances across ${metricBaseActivities.length} qualifying activit${metricBaseActivities.length === 1 ? 'y' : 'ies'} and ₦${(totalReportedBudget / 1_000_000).toFixed(2)}M in reported project budgets.${
          topReportingLgas.length > 0
            ? ` Leading contributor: ${topReportingLgas[0].lgaName} LGA (${topReportingLgas[0].beneficiariesTotal.toLocaleString()} beneficiaries, ${topReportingLgas[0].beneficiarySharePct}% of pillar total).`
            : ''
        }`;

  // 12. Deterministic Statistical Insights vs Action Recommendations
  const factualFindings: string[] = [];
  const actionRecommendations: string[] = [];

  const pendingOnlyLgasCount = all31LgaRows.filter((r) => r.reportingStatus === 'pending_only').length;
  const draftOnlyLgasCount = all31LgaRows.filter((r) => r.reportingStatus === 'draft_only').length;
  const rejectedOnlyLgasCount = all31LgaRows.filter((r) => r.reportingStatus === 'rejected_only').length;

  if (metricBaseActivities.length === 0) {
    factualFindings.push(
      `No qualifying activity records exist under ${pillarName} for the selected filter combination (${qualifyingLgasCount}/31 LGAs with published reports).`
    );
    actionRecommendations.push(
      `Confirm LGA desk submissions and workflow publication status for ${pillarName} before expanding filter boundaries.`
    );
  } else {
    factualFindings.push(
      `${qualifyingLgasCount} of 31 Local Government Areas (${lgaCoveragePct}%) have published reports under ${pillarName}; ${nonReportingLgas.length} LGA(s) currently record no activity.${
        isAuthorizedOfficer && (pendingOnlyLgasCount + draftOnlyLgasCount + rejectedOnlyLgasCount) > 0
          ? ` Unpublished-only councils: ${pendingOnlyLgasCount} pending approval, ${draftOnlyLgasCount} draft only, ${rejectedOnlyLgasCount} rejected only.`
          : ''
      }`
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
      `Published council reach by senatorial district: Uyo NE (${uyoReporting}/9 LGAs), Ikot Ekpene NW (${ikotReporting}/10 LGAs), Eket South (${eketReporting}/12 LGAs).`
    );

    if (nonReportingLgas.length > 0) {
      const sampleNames = nonReportingLgas
        .slice(0, 5)
        .map((r) => r.lgaName)
        .join(', ');
      actionRecommendations.push(
        `Follow up with focal desk officers in LGAs with no activity (${sampleNames}${nonReportingLgas.length > 5 ? `, and ${nonReportingLgas.length - 5} more` : ''}) to confirm whether zero entries reflect inactivity or pending reporting.`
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
    rejectedActivitiesCount,
    reportingLgasCount,
    qualifyingLgasCount,
    lgaCoveragePct,
    lgaWithoutPublishedCount,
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
    targetSummaryStatus: analytics.targetSummary.status,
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

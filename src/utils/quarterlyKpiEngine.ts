import {
  ExecutiveQuarterlyKpiDefinition,
  ExecutiveQuarterlyMilestoneItem,
  FiscalQuarter,
  FiscalQuarterFilter,
  HCDActivity,
  HCDLgaTargetPerformance,
  MilestoneStatus,
  PillarId,
  TargetDirection,
} from '../types';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../data/lgas';
import { aggregateCompatibleTargets } from './pillarAnalytics';

export const FISCAL_QUARTERS: {
  id: FiscalQuarter;
  label: string;
  shortRange: string;
  months: string;
}[] = [
  { id: 'Q1', label: 'Q1 (Jan–Mar)', shortRange: 'Jan–Mar', months: '01-01 to 03-31' },
  { id: 'Q2', label: 'Q2 (Apr–Jun)', shortRange: 'Apr–Jun', months: '04-01 to 06-30' },
  { id: 'Q3', label: 'Q3 (Jul–Sep)', shortRange: 'Jul–Sep', months: '07-01 to 09-30' },
  { id: 'Q4', label: 'Q4 (Oct–Dec)', shortRange: 'Oct–Dec', months: '10-01 to 12-31' },
];

/**
 * Safely parse YYYY-MM-DD or ISO date string into Fiscal Year & Quarter
 * without timezone drift shifting boundary dates (e.g. YYYY-04-01 -> Q2).
 */
export function getQuarterFromDate(
  dateStr?: string | null
): { year: number; quarter: FiscalQuarter } | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  let year: number;
  let month: number; // 1-12

  if (isoMatch) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10);
  } else {
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    year = parsed.getUTCFullYear();
    month = parsed.getUTCMonth() + 1;
  }

  if (isNaN(year) || isNaN(month) || month < 1 || month > 12) return null;

  const quarter: FiscalQuarter =
    month <= 3 ? 'Q1' : month <= 6 ? 'Q2' : month <= 9 ? 'Q3' : 'Q4';

  return { year, quarter };
}

export function getQuarterDateRange(
  year: number,
  quarter: FiscalQuarterFilter
): { start: string; end: string; label: string } {
  switch (quarter) {
    case 'Q1':
      return { start: `${year}-01-01`, end: `${year}-03-31`, label: `Q1 ${year} (Jan–Mar)` };
    case 'Q2':
      return { start: `${year}-04-01`, end: `${year}-06-30`, label: `Q2 ${year} (Apr–Jun)` };
    case 'Q3':
      return { start: `${year}-07-01`, end: `${year}-09-30`, label: `Q3 ${year} (Jul–Sep)` };
    case 'Q4':
      return { start: `${year}-10-01`, end: `${year}-12-31`, label: `Q4 ${year} (Oct–Dec)` };
    case 'ALL':
    default:
      return { start: `${year}-01-01`, end: `${year}-12-31`, label: `FY ${year} (Annual)` };
  }
}

export type KpiAttainmentStatus = 'achieved' | 'on_track' | 'lagging' | 'critical' | 'no_data' | 'no_target';

export interface KpiAttainmentResult {
  rate: number | null;
  variance: number | null;
  status: KpiAttainmentStatus;
  statusLabel: string;
}

export function computeKpiAttainment(
  actual: number | null | undefined,
  target: number,
  direction: TargetDirection = 'higher_is_better'
): KpiAttainmentResult {
  if (actual === null || actual === undefined || isNaN(actual)) {
    return {
      rate: null,
      variance: null,
      status: 'no_data',
      statusLabel: 'Awaiting Data',
    };
  }

  if (isNaN(target) || target <= 0) {
    return {
      rate: null,
      variance: null,
      status: 'no_target',
      statusLabel: 'No Target',
    };
  }

  let rate: number;
  if (direction === 'higher_is_better') {
    rate = (actual / target) * 100;
  } else if (direction === 'lower_is_better') {
    if (actual === 0) {
      rate = 100;
    } else {
      rate = Math.min(150, (target / actual) * 100);
    }
  } else {
    // maintain
    const diffRatio = Math.abs(actual - target) / target;
    rate = Math.max(0, (1 - diffRatio) * 100);
  }

  const roundedRate = Math.round(rate * 10) / 10;
  const variance = Math.round((actual - target) * 100) / 100;

  let status: KpiAttainmentStatus;
  let statusLabel: string;
  if (roundedRate >= 100) {
    status = 'achieved';
    statusLabel = 'Achieved';
  } else if (roundedRate >= 75) {
    status = 'on_track';
    statusLabel = 'On Track';
  } else if (roundedRate >= 50) {
    status = 'lagging';
    statusLabel = 'Lagging';
  } else {
    status = 'critical';
    statusLabel = 'At Risk';
  }

  return {
    rate: roundedRate,
    variance,
    status,
    statusLabel,
  };
}

export function buildDefaultQuarterlyKpiDefinitions(
  reportingYear: number
): ExecutiveQuarterlyKpiDefinition[] {
  return [
    {
      id: `kpi-ben-${reportingYear}`,
      code: 'KPI-BEN-01',
      title: 'Direct HCD Beneficiaries Reached',
      category: 'Statewide Outcome',
      pillar: 'all',
      unit: 'beneficiaries',
      direction: 'higher_is_better',
      metricKind: 'beneficiaries',
      reportingYear,
      quarterlyTargets: { Q1: 1200, Q2: 1500, Q3: 1800, Q4: 2000 },
      leadOwner: "Governor's HCD Council",
      notes: 'Verified beneficiaries across published grassroots interventions within the quarter.',
    },
    {
      id: `kpi-yth-${reportingYear}`,
      code: 'KPI-YTH-02',
      title: 'Youth Share of Direct Beneficiaries',
      category: 'Inclusion & Demography',
      pillar: 'all',
      unit: 'percent',
      direction: 'higher_is_better',
      metricKind: 'youth_share',
      reportingYear,
      quarterlyTargets: { Q1: 55, Q2: 60, Q3: 62, Q4: 65 },
      leadOwner: 'Ministry of Youth Development',
      notes: 'Proportion of quarterly beneficiaries aged 15–35 years.',
    },
    {
      id: `kpi-fem-${reportingYear}`,
      code: 'KPI-FEM-03',
      title: 'Female Inclusion Rate',
      category: 'Inclusion & Demography',
      pillar: 'all',
      unit: 'percent',
      direction: 'higher_is_better',
      metricKind: 'female_share',
      reportingYear,
      quarterlyTargets: { Q1: 48, Q2: 50, Q3: 50, Q4: 52 },
      leadOwner: 'Gender & Social Inclusion Desk',
      notes: 'Female share across verified beneficiary attendance registers.',
    },
    {
      id: `kpi-lga-${reportingYear}`,
      code: 'KPI-LGA-04',
      title: 'Active Reporting Local Governments',
      category: 'Governance & Execution',
      pillar: 'all',
      unit: 'LGAs',
      direction: 'higher_is_better',
      metricKind: 'active_lgas',
      reportingYear,
      quarterlyTargets: { Q1: 12, Q2: 18, Q3: 25, Q4: 31 },
      leadOwner: 'State HCD Secretariat',
      notes: 'Distinct LGA councils with validated activity reporting in the period.',
    },
    {
      id: `kpi-cap-${reportingYear}`,
      code: 'KPI-CAP-05',
      title: 'Verified Grassroots Capital Execution',
      category: 'Statewide Outcome',
      pillar: 'all',
      unit: 'NGN Millions',
      direction: 'higher_is_better',
      metricKind: 'budget_millions',
      reportingYear,
      quarterlyTargets: { Q1: 45, Q2: 60, Q3: 75, Q4: 90 },
      leadOwner: 'Office of Budget & Planning',
      notes: 'Total NGN budget deployed across approved HCD initiatives.',
    },
    {
      id: `kpi-ms-${reportingYear}`,
      code: 'KPI-MS-06',
      title: 'Quarterly Milestone Completion Rate',
      category: 'Governance & Execution',
      pillar: 'all',
      unit: 'percent',
      direction: 'higher_is_better',
      metricKind: 'milestone_completion_rate',
      reportingYear,
      quarterlyTargets: { Q1: 85, Q2: 85, Q3: 90, Q4: 90 },
      leadOwner: 'M&E Oversight Directorate',
      notes: 'Share of milestones due in the quarter reaching 100% completion.',
    },
    {
      id: `kpi-edu-${reportingYear}`,
      code: 'KPI-EDU-01',
      title: 'Education Pillar Beneficiaries',
      category: 'Pillar Delivery',
      pillar: 'education',
      unit: 'beneficiaries',
      direction: 'higher_is_better',
      metricKind: 'beneficiaries',
      reportingYear,
      quarterlyTargets: { Q1: 350, Q2: 450, Q3: 550, Q4: 600 },
      leadOwner: 'Ministry of Education',
    },
    {
      id: `kpi-hlt-${reportingYear}`,
      code: 'KPI-HLT-01',
      title: 'Health & Nutrition Pillar Reach',
      category: 'Pillar Delivery',
      pillar: 'health',
      unit: 'beneficiaries',
      direction: 'higher_is_better',
      metricKind: 'beneficiaries',
      reportingYear,
      quarterlyTargets: { Q1: 350, Q2: 450, Q3: 550, Q4: 600 },
      leadOwner: 'Ministry of Health',
    },
    {
      id: `kpi-voc-${reportingYear}`,
      code: 'KPI-VOC-01',
      title: 'Skills, Labour & Tech Trainees',
      category: 'Pillar Delivery',
      pillar: 'vocational',
      unit: 'beneficiaries',
      direction: 'higher_is_better',
      metricKind: 'beneficiaries',
      reportingYear,
      quarterlyTargets: { Q1: 300, Q2: 400, Q3: 450, Q4: 500 },
      leadOwner: 'Skills & Enterprise Directorate',
    },
    {
      id: `kpi-agr-${reportingYear}`,
      code: 'KPI-AGR-01',
      title: 'Agro-Enterprise & HCD Settings Reach',
      category: 'Pillar Delivery',
      pillar: 'agriculture',
      unit: 'beneficiaries',
      direction: 'higher_is_better',
      metricKind: 'beneficiaries',
      reportingYear,
      quarterlyTargets: { Q1: 400, Q2: 500, Q3: 550, Q4: 600 },
      leadOwner: 'Ministry of Agriculture',
    },
  ];
}

export interface UnifiedQuarterlyMilestoneRow {
  uid: string;
  sourceType: 'lga_project' | 'executive_council';
  activityId: string;
  activityTitle: string;
  activityStatus: string;
  milestoneId: string;
  phaseNumber: number;
  title: string;
  keyDeliverable: string;
  targetDate: string;
  completedDate?: string;
  year: number;
  quarter: FiscalQuarter;
  lgaId: string;
  lgaName: string;
  senatorialDistrict: string;
  pillar: PillarId;
  pillarName: string;
  leadOfficer: string;
  completionPercentage: number;
  status: MilestoneStatus;
  isOverdue: boolean;
  isEditableDirectly: boolean;
}

export function flattenQuarterlyMilestones(
  activities: HCDActivity[],
  executiveMilestones: ExecutiveQuarterlyMilestoneItem[],
  referenceTodayIso: string = new Date().toISOString().split('T')[0]
): UnifiedQuarterlyMilestoneRow[] {
  const rows: UnifiedQuarterlyMilestoneRow[] = [];

  for (const act of activities) {
    const lgaMeta = getLgaById(act.lgaId);
    const district = lgaMeta?.senatorialDistrict || 'Akwa Ibom State';
    const pillarName = PILLARS[act.pillar]?.name || act.pillar;

    if (Array.isArray(act.milestones) && act.milestones.length > 0) {
      for (const ms of act.milestones) {
        const parsed = getQuarterFromDate(ms.targetDate || act.completionDate || act.startDate);
        if (!parsed) continue;
        const pct = Math.min(100, Math.max(0, Number(ms.completionPercentage) || 0));
        const derivedStatus: MilestoneStatus =
          ms.status === 'COMPLETED' || pct === 100
            ? 'COMPLETED'
            : ms.status === 'IN_PROGRESS' || pct > 0
            ? 'IN_PROGRESS'
            : 'NOT_STARTED';
        const targetDate = ms.targetDate || act.completionDate || act.createdAt.split('T')[0];
        const isOverdue = derivedStatus !== 'COMPLETED' && targetDate < referenceTodayIso;

        rows.push({
          uid: `lga-${act.id}-${ms.id}`,
          sourceType: 'lga_project',
          activityId: act.id,
          activityTitle: act.title,
          activityStatus: act.status,
          milestoneId: ms.id,
          phaseNumber: ms.phaseNumber,
          title: ms.title,
          keyDeliverable: ms.keyDeliverable || ms.description || 'Verified phase deliverable',
          targetDate,
          completedDate: ms.completedDate,
          year: parsed.year,
          quarter: parsed.quarter,
          lgaId: act.lgaId,
          lgaName: act.lgaName,
          senatorialDistrict: district,
          pillar: act.pillar,
          pillarName,
          leadOfficer: act.leadOfficer || 'LGA Desk Officer',
          completionPercentage: pct,
          status: derivedStatus,
          isOverdue,
          isEditableDirectly: true,
        });
      }
    } else if (act.completionDate || act.startDate) {
      // Fallback single deliverable checkpoint for activities without granular phase rows
      const targetDate = act.completionDate || act.startDate;
      const parsed = getQuarterFromDate(targetDate);
      if (parsed) {
        const pct =
          act.status === 'PUBLISHED'
            ? 100
            : Math.min(100, Math.max(0, Number(act.overallProgress) || 0));
        const derivedStatus: MilestoneStatus =
          pct === 100 ? 'COMPLETED' : pct > 0 ? 'IN_PROGRESS' : 'NOT_STARTED';
        const isOverdue = derivedStatus !== 'COMPLETED' && targetDate < referenceTodayIso;

        rows.push({
          uid: `lga-${act.id}-summary`,
          sourceType: 'lga_project',
          activityId: act.id,
          activityTitle: act.title,
          activityStatus: act.status,
          milestoneId: 'summary',
          phaseNumber: 1,
          title: `Initiative Completion: ${act.title}`,
          keyDeliverable: act.projectDescription || 'Verified initiative delivery & attendance registry',
          targetDate,
          completedDate: act.status === 'PUBLISHED' ? targetDate : undefined,
          year: parsed.year,
          quarter: parsed.quarter,
          lgaId: act.lgaId,
          lgaName: act.lgaName,
          senatorialDistrict: district,
          pillar: act.pillar,
          pillarName,
          leadOfficer: act.leadOfficer || 'LGA Desk Officer',
          completionPercentage: pct,
          status: derivedStatus,
          isOverdue,
          isEditableDirectly: true,
        });
      }
    }
  }

  for (const em of executiveMilestones) {
    const lgaMeta = em.lgaId !== 'statewide' ? getLgaById(em.lgaId) : undefined;
    const pct = Math.min(100, Math.max(0, Number(em.completionPercentage) || 0));
    const derivedStatus: MilestoneStatus =
      em.status === 'COMPLETED' || pct === 100
        ? 'COMPLETED'
        : em.status === 'IN_PROGRESS' || pct > 0
        ? 'IN_PROGRESS'
        : 'NOT_STARTED';
    const isOverdue = derivedStatus !== 'COMPLETED' && em.targetDate < referenceTodayIso;

    rows.push({
      uid: `exec-${em.id}`,
      sourceType: 'executive_council',
      activityId: em.id,
      activityTitle: 'State Executive Council Checkpoint',
      activityStatus: 'EXECUTIVE_DIRECTIVE',
      milestoneId: em.id,
      phaseNumber: 1,
      title: em.title,
      keyDeliverable: em.keyDeliverable,
      targetDate: em.targetDate,
      completedDate: em.completedDate,
      year: em.reportingYear,
      quarter: em.quarter,
      lgaId: em.lgaId,
      lgaName: em.lgaId === 'statewide' ? 'Statewide (31 LGAs)' : em.lgaName,
      senatorialDistrict: lgaMeta?.senatorialDistrict || 'Statewide Mandate',
      pillar: em.pillar,
      pillarName: PILLARS[em.pillar]?.name || em.pillar,
      leadOfficer: em.leadOfficer,
      completionPercentage: pct,
      status: derivedStatus,
      isOverdue,
      isEditableDirectly: true,
    });
  }

  return rows.sort((a, b) => a.targetDate.localeCompare(b.targetDate));
}

export interface EvaluatedQuarterlyKpiRow {
  definition: ExecutiveQuarterlyKpiDefinition;
  target: number;
  actual: number | null;
  attainment: KpiAttainmentResult;
  previousQuarterRate: number | null;
  qoqDeltaPct: number | null;
  contributingActivitiesCount: number;
  contributingLgas: { lgaId: string; lgaName: string; value: number }[];
}

function getTargetForQuarter(
  def: ExecutiveQuarterlyKpiDefinition,
  quarter: FiscalQuarterFilter
): number {
  if (quarter !== 'ALL') {
    return Number(def.quarterlyTargets[quarter]) || 0;
  }
  const values = (['Q1', 'Q2', 'Q3', 'Q4'] as FiscalQuarter[]).map(
    (q) => Number(def.quarterlyTargets[q]) || 0
  );
  if (def.unit === 'percent' || def.metricKind === 'youth_share' || def.metricKind === 'female_share' || def.metricKind === 'milestone_completion_rate') {
    const nonZero = values.filter((v) => v > 0);
    return nonZero.length > 0
      ? Math.round((nonZero.reduce((a, b) => a + b, 0) / nonZero.length) * 10) / 10
      : 0;
  }
  if (def.metricKind === 'active_lgas') {
    return Math.max(...values, 0);
  }
  return Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100;
}

function computeMetricActualForSlice(
  def: ExecutiveQuarterlyKpiDefinition,
  activities: HCDActivity[],
  milestones: UnifiedQuarterlyMilestoneRow[],
  year: number,
  quarter: FiscalQuarterFilter,
  districtFilter: string
): {
  actual: number | null;
  contributingActivitiesCount: number;
  contributingLgas: { lgaId: string; lgaName: string; value: number }[];
} {
  if (def.metricKind === 'custom_manual') {
    if (quarter === 'ALL') {
      const vals = (['Q1', 'Q2', 'Q3', 'Q4'] as FiscalQuarter[])
        .map((q) => def.quarterlyManualActuals?.[q])
        .filter((v): v is number => v !== undefined && v !== null && !isNaN(v));
      if (vals.length === 0) return { actual: null, contributingActivitiesCount: 0, contributingLgas: [] };
      const agg =
        def.unit === 'percent'
          ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
          : vals.reduce((a, b) => a + b, 0);
      return { actual: agg, contributingActivitiesCount: vals.length, contributingLgas: [] };
    }
    const val = def.quarterlyManualActuals?.[quarter];
    return {
      actual: val !== undefined && val !== null && !isNaN(val) ? Number(val) : null,
      contributingActivitiesCount: val !== undefined && val !== null ? 1 : 0,
      contributingLgas: [],
    };
  }

  const scopedActs = activities.filter((a) => {
    if (a.status !== 'PUBLISHED') return false;
    if (def.pillar !== 'all' && a.pillar !== def.pillar) return false;
    if (districtFilter !== 'all') {
      const dist = getLgaById(a.lgaId)?.senatorialDistrict;
      if (dist !== districtFilter) return false;
    }
    const parsed = getQuarterFromDate(a.completionDate || a.startDate || a.createdAt);
    if (!parsed || parsed.year !== year) return false;
    if (quarter !== 'ALL' && parsed.quarter !== quarter) return false;
    return true;
  });

  const scopedMilestones = milestones.filter((m) => {
    if (def.pillar !== 'all' && m.pillar !== def.pillar) return false;
    if (districtFilter !== 'all' && m.senatorialDistrict !== districtFilter && m.senatorialDistrict !== 'Statewide Mandate') {
      return false;
    }
    if (m.year !== year) return false;
    if (quarter !== 'ALL' && m.quarter !== quarter) return false;
    return true;
  });

  // Build LGA contributions map
  const lgaMap = new Map<string, { lgaId: string; lgaName: string; value: number }>();

  if (def.metricKind === 'milestone_completion_rate') {
    if (scopedMilestones.length === 0) {
      return { actual: null, contributingActivitiesCount: 0, contributingLgas: [] };
    }
    const completed = scopedMilestones.filter((m) => m.status === 'COMPLETED').length;
    const rate = Math.round((completed / scopedMilestones.length) * 1000) / 10;

    const byLga = new Map<string, { name: string; total: number; done: number }>();
    for (const m of scopedMilestones) {
      const entry = byLga.get(m.lgaId) || { name: m.lgaName, total: 0, done: 0 };
      entry.total += 1;
      if (m.status === 'COMPLETED') entry.done += 1;
      byLga.set(m.lgaId, entry);
    }
    const lgaRows = Array.from(byLga.entries())
      .map(([lgaId, e]) => ({
        lgaId,
        lgaName: e.name,
        value: Math.round((e.done / e.total) * 1000) / 10,
      }))
      .sort((a, b) => b.value - a.value);

    return {
      actual: rate,
      contributingActivitiesCount: scopedMilestones.length,
      contributingLgas: lgaRows,
    };
  }

  if (scopedActs.length === 0) {
    return { actual: 0, contributingActivitiesCount: 0, contributingLgas: [] };
  }

  let actual = 0;
  const totalBen = scopedActs.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);

  switch (def.metricKind) {
    case 'beneficiaries': {
      actual = totalBen;
      scopedActs.forEach((a) => {
        const cur = lgaMap.get(a.lgaId) || { lgaId: a.lgaId, lgaName: a.lgaName, value: 0 };
        cur.value += a.beneficiariesTotal || 0;
        lgaMap.set(a.lgaId, cur);
      });
      break;
    }
    case 'youth_share': {
      const youth = scopedActs.reduce((s, a) => s + (a.youthBeneficiaries || 0), 0);
      actual = totalBen > 0 ? Math.round((youth / totalBen) * 1000) / 10 : 0;
      const lgaAgg = new Map<string, { name: string; ben: number; youth: number }>();
      scopedActs.forEach((a) => {
        const cur = lgaAgg.get(a.lgaId) || { name: a.lgaName, ben: 0, youth: 0 };
        cur.ben += a.beneficiariesTotal || 0;
        cur.youth += a.youthBeneficiaries || 0;
        lgaAgg.set(a.lgaId, cur);
      });
      lgaAgg.forEach((v, id) => {
        lgaMap.set(id, {
          lgaId: id,
          lgaName: v.name,
          value: v.ben > 0 ? Math.round((v.youth / v.ben) * 1000) / 10 : 0,
        });
      });
      break;
    }
    case 'female_share': {
      const fem = scopedActs.reduce((s, a) => s + (a.beneficiariesFemale || 0), 0);
      actual = totalBen > 0 ? Math.round((fem / totalBen) * 1000) / 10 : 0;
      const lgaAgg = new Map<string, { name: string; ben: number; fem: number }>();
      scopedActs.forEach((a) => {
        const cur = lgaAgg.get(a.lgaId) || { name: a.lgaName, ben: 0, fem: 0 };
        cur.ben += a.beneficiariesTotal || 0;
        cur.fem += a.beneficiariesFemale || 0;
        lgaAgg.set(a.lgaId, cur);
      });
      lgaAgg.forEach((v, id) => {
        lgaMap.set(id, {
          lgaId: id,
          lgaName: v.name,
          value: v.ben > 0 ? Math.round((v.fem / v.ben) * 1000) / 10 : 0,
        });
      });
      break;
    }
    case 'active_lgas': {
      const distinct = new Set<string>();
      scopedActs.forEach((a) => {
        distinct.add(a.lgaId);
        const cur = lgaMap.get(a.lgaId) || { lgaId: a.lgaId, lgaName: a.lgaName, value: 0 };
        cur.value += 1;
        lgaMap.set(a.lgaId, cur);
      });
      actual = distinct.size;
      break;
    }
    case 'budget_millions': {
      const totalNgn = scopedActs.reduce((s, a) => s + (a.budgetNgn || 0), 0);
      actual = Math.round((totalNgn / 1_000_000) * 100) / 100;
      scopedActs.forEach((a) => {
        const cur = lgaMap.get(a.lgaId) || { lgaId: a.lgaId, lgaName: a.lgaName, value: 0 };
        cur.value = Math.round((cur.value + (a.budgetNgn || 0) / 1_000_000) * 100) / 100;
        lgaMap.set(a.lgaId, cur);
      });
      break;
    }
    case 'published_projects': {
      actual = scopedActs.length;
      scopedActs.forEach((a) => {
        const cur = lgaMap.get(a.lgaId) || { lgaId: a.lgaId, lgaName: a.lgaName, value: 0 };
        cur.value += 1;
        lgaMap.set(a.lgaId, cur);
      });
      break;
    }
  }

  const contributingLgas = Array.from(lgaMap.values()).sort((a, b) => b.value - a.value);
  return {
    actual,
    contributingActivitiesCount: scopedActs.length,
    contributingLgas,
  };
}

export function evaluateQuarterlyKpis(
  definitions: ExecutiveQuarterlyKpiDefinition[],
  activities: HCDActivity[],
  milestones: UnifiedQuarterlyMilestoneRow[],
  year: number,
  quarter: FiscalQuarterFilter,
  districtFilter: string = 'all',
  pillarFilter: string = 'all'
): EvaluatedQuarterlyKpiRow[] {
  const prevQuarterMap: Record<FiscalQuarter, FiscalQuarter | null> = {
    Q1: null,
    Q2: 'Q1',
    Q3: 'Q2',
    Q4: 'Q3',
  };

  return definitions
    .filter((d) => {
      if (d.reportingYear !== year) return false;
      if (pillarFilter !== 'all' && d.pillar !== 'all' && d.pillar !== pillarFilter) return false;
      return true;
    })
    .map((def) => {
      const target = getTargetForQuarter(def, quarter);
      const { actual, contributingActivitiesCount, contributingLgas } = computeMetricActualForSlice(
        def,
        activities,
        milestones,
        year,
        quarter,
        districtFilter
      );
      const attainment = computeKpiAttainment(actual, target, def.direction);

      let previousQuarterRate: number | null = null;
      let qoqDeltaPct: number | null = null;
      if (quarter !== 'ALL') {
        const prevQ = prevQuarterMap[quarter];
        if (prevQ) {
          const prevTarget = getTargetForQuarter(def, prevQ);
          const prevActual = computeMetricActualForSlice(
            def,
            activities,
            milestones,
            year,
            prevQ,
            districtFilter
          ).actual;
          const prevAttainment = computeKpiAttainment(prevActual, prevTarget, def.direction);
          previousQuarterRate = prevAttainment.rate;
          if (attainment.rate !== null && previousQuarterRate !== null) {
            qoqDeltaPct = Math.round((attainment.rate - previousQuarterRate) * 10) / 10;
          }
        }
      }

      return {
        definition: def,
        target,
        actual,
        attainment,
        previousQuarterRate,
        qoqDeltaPct,
        contributingActivitiesCount,
        contributingLgas,
      };
    });
}

export interface LgaQuarterlyMatrixRow {
  lgaId: string;
  lgaName: string;
  senatorialDistrict: string;
  milestonesTotal: number;
  milestonesCompleted: number;
  milestonesOverdue: number;
  milestoneCompletionRate: number | null;
  publishedProjects: number;
  beneficiaries: number;
  budgetMillions: number;
  supabaseTargetsCount: number;
  supabaseAvgAttainment: number | null;
  supabaseTargetsCompatible: boolean;
  supabaseTargetsReason: string | null;
  supabaseTargetRows: HCDLgaTargetPerformance[];
}

export function buildLgaQuarterlyMatrix(
  activities: HCDActivity[],
  milestones: UnifiedQuarterlyMilestoneRow[],
  supabasePerformance: HCDLgaTargetPerformance[],
  year: number,
  quarter: FiscalQuarterFilter,
  districtFilter: string = 'all',
  pillarFilter: string = 'all'
): LgaQuarterlyMatrixRow[] {
  return ALL_31_LGAS.filter((lga) => districtFilter === 'all' || lga.senatorialDistrict === districtFilter).map(
    (lga) => {
      const lgaActs = activities.filter((a) => {
        if (a.lgaId !== lga.id || a.status !== 'PUBLISHED') return false;
        if (pillarFilter !== 'all' && a.pillar !== pillarFilter) return false;
        const p = getQuarterFromDate(a.completionDate || a.startDate || a.createdAt);
        if (!p || p.year !== year) return false;
        if (quarter !== 'ALL' && p.quarter !== quarter) return false;
        return true;
      });

      const lgaMs = milestones.filter((m) => {
        if (m.lgaId !== lga.id) return false;
        if (pillarFilter !== 'all' && m.pillar !== pillarFilter) return false;
        if (m.year !== year) return false;
        if (quarter !== 'ALL' && m.quarter !== quarter) return false;
        return true;
      });

      const lgaPerf = supabasePerformance.filter(
        (p) =>
          p.lga_id === lga.id &&
          p.reporting_year === year &&
          p.target_status === 'approved' &&
          (pillarFilter === 'all' || !p.pillar || p.pillar === pillarFilter)
      );

      const agg = aggregateCompatibleTargets(lgaPerf);

      const completed = lgaMs.filter((m) => m.status === 'COMPLETED').length;
      const overdue = lgaMs.filter((m) => m.isOverdue).length;

      return {
        lgaId: lga.id,
        lgaName: lga.name,
        senatorialDistrict: lga.senatorialDistrict,
        milestonesTotal: lgaMs.length,
        milestonesCompleted: completed,
        milestonesOverdue: overdue,
        milestoneCompletionRate:
          lgaMs.length > 0 ? Math.round((completed / lgaMs.length) * 1000) / 10 : null,
        publishedProjects: lgaActs.length,
        beneficiaries: lgaActs.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0),
        budgetMillions:
          Math.round((lgaActs.reduce((s, a) => s + (a.budgetNgn || 0), 0) / 1_000_000) * 100) / 100,
        supabaseTargetsCount: lgaPerf.length,
        supabaseAvgAttainment: agg.compatible ? agg.achievementRate : null,
        supabaseTargetsCompatible: agg.compatible,
        supabaseTargetsReason: agg.nonComparabilityReason,
        supabaseTargetRows: lgaPerf,
      };
    }
  );
}

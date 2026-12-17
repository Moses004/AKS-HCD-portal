import assert from 'node:assert/strict';
import { sanitizeCsvCell, escapeCsvRow, stateActivitiesService } from '../src/services/stateActivitiesService';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../src/data/lgas';
import {
  getQuarterFromDate,
  computeKpiAttainment,
  buildDefaultQuarterlyKpiDefinitions,
  evaluateQuarterlyKpis,
  flattenQuarterlyMilestones,
  buildLgaQuarterlyMatrix,
} from '../src/utils/quarterlyKpiEngine';
import { INITIAL_ACTIVITIES } from '../src/data/initialActivities';
import { sanitizeSafeUrl } from '../src/lib/mediaResolver';
import * as d3 from 'd3';
import {
  AKWA_IBOM_BOUNDARY_METADATA,
  AKWA_IBOM_STATE_BOUNDARY,
  AKWA_IBOM_LGA_BOUNDARIES,
} from '../src/data/akwaIbomBoundaries';
import {
  ensureD3Winding,
  projectAkwaIbomMap,
  computeAkwaIbomLgaMetrics,
  getLeadPillarCode,
  canViewPendingForLga,
  buildLgaComparisonMatrix,
} from '../src/utils/akwaIbomGis';
import {
  CANONICAL_PILLAR_IDS,
  DEFAULT_PILLAR_FILTERS,
  isValidPillarId,
  computePillarDashboardStats,
  buildPillarLgaProfile,
  rankPillarLgas,
  resolveTargetUnit,
  resolveTargetAchievementTier,
} from '../src/utils/pillarAnalytics';
import { buildPillarCsvContent } from '../src/services/pillarReportExportService';
import { sanitizeSpreadsheetCell } from '../src/services/lgaReportExportService';
import {
  buildLgaQuickFilterOptions,
  filterLgaQuickFilterOptions,
} from '../src/components/common/HeaderLgaQuickFilter';
import {
  STATE_CATEGORY_LABELS,
  STATE_STATUS_LABELS,
  ACTION_ITEM_STATUS_LABELS,
  type ActivityMeasurement,
  type HCDActivity,
  type HCDLgaTargetPerformance,
  type StateHCDActivity,
  type UserSession,
} from '../src/types';

console.log('Running offline unit tests...');

// 1. CSV Formula Injection Protection
assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), "'=CMD|\"/C calc\"!A0");
assert.equal(sanitizeCsvCell('+1+1'), "'+1+1");
assert.equal(sanitizeCsvCell('@SUM(1+1)*cmd'), "'@SUM(1+1)*cmd");
assert.equal(sanitizeCsvCell('-SUM(A1:A5)'), "'-SUM(A1:A5)");
assert.equal(sanitizeCsvCell('\t=2+2'), "'=2+2"); // trim + neutralized
assert.equal(sanitizeCsvCell(-42.5), '-42.5');
assert.equal(sanitizeCsvCell('Uyo Primary School, Phase II'), 'Uyo Primary School, Phase II');
assert.equal(sanitizeCsvCell(null), '');

const row = escapeCsvRow(['=1+1', 'Uyo, Akwa Ibom', 'He said "Hello"', 1200]);
assert.equal(row, '\'=1+1,"Uyo, Akwa Ibom","He said ""Hello""",1200');

// 2. URL Protocol Sanitization
assert.equal(sanitizeSafeUrl('javascript:alert(1)'), null);
assert.equal(sanitizeSafeUrl(' \u0000javascript:alert(1)'), null);
assert.equal(sanitizeSafeUrl('vbscript:msgbox(1)'), null);
assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), null);
assert.equal(sanitizeSafeUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
assert.equal(sanitizeSafeUrl('//evil.example/payload'), null);
assert.equal(sanitizeSafeUrl('https://storage.example.com/file.pdf'), 'https://storage.example.com/file.pdf');
assert.equal(sanitizeSafeUrl('blob:https://portal.example/123'), 'blob:https://portal.example/123');
assert.equal(sanitizeSafeUrl('/pwa-192x192.png'), '/pwa-192x192.png');

// 3. Akwa Ibom 31 LGAs & Senatorial District Coverage
assert.equal(ALL_31_LGAS.length, 31, 'Must define all 31 Local Government Areas');
const districts = new Set(ALL_31_LGAS.map((l) => l.senatorialDistrict));
assert.equal(districts.size, 3, 'Must cover all 3 Senatorial Districts');
assert.ok(getLgaById('uyo'), 'Uyo LGA must resolve by ID');
assert.ok(getLgaById('eket'), 'Eket LGA must resolve by ID');
assert.ok(getLgaById('ikot-ekpene'), 'Ikot Ekpene LGA must resolve by ID');

// 4. Six HCD Strategic Pillars
const pillarKeys = Object.keys(PILLARS);
assert.equal(pillarKeys.length, 6, 'Must define all 6 HCD Strategic Pillars');
for (const key of pillarKeys) {
  assert.ok(PILLARS[key].name.length > 0, `Pillar ${key} must have a display name`);
  assert.match(PILLARS[key].color, /^#[0-9A-Fa-f]{6}$/, `Pillar ${key} must have a valid hex color`);
}

// 5. Quarterly Milestone & KPI Target Engine
assert.deepEqual(getQuarterFromDate('2026-01-01'), { year: 2026, quarter: 'Q1' });
assert.deepEqual(getQuarterFromDate('2026-04-01'), { year: 2026, quarter: 'Q2' });
assert.deepEqual(getQuarterFromDate('2026-09-30'), { year: 2026, quarter: 'Q3' });
assert.deepEqual(getQuarterFromDate('2026-12-09T05:01:20Z'), { year: 2026, quarter: 'Q4' });
assert.equal(getQuarterFromDate('invalid-date'), null);

const achieved = computeKpiAttainment(1250, 1000, 'higher_is_better');
assert.equal(achieved.rate, 125);
assert.equal(achieved.status, 'achieved');

const lowerBetterOnTrack = computeKpiAttainment(12, 10, 'lower_is_better');
assert.equal(lowerBetterOnTrack.status, 'on_track');

const noData = computeKpiAttainment(null, 500, 'higher_is_better');
assert.equal(noData.status, 'no_data');

const defs = buildDefaultQuarterlyKpiDefinitions(2026);
assert.ok(defs.length >= 6, 'Must define baseline quarterly KPIs');

const flattenedMs = flattenQuarterlyMilestones(INITIAL_ACTIVITIES, [], '2026-12-09');
assert.ok(flattenedMs.length > 0, 'Must flatten milestones from baseline activities');

const evaluated = evaluateQuarterlyKpis(defs, INITIAL_ACTIVITIES, flattenedMs, 2026, 'Q1');
assert.equal(evaluated.length, defs.length, 'Must evaluate every KPI definition for Q1 2026');

// 6. Akwa Ibom State-Only GIS Boundary Geometry & 31-LGA Validation
assert.equal(AKWA_IBOM_BOUNDARY_METADATA.lgaCount, 31, 'Boundary metadata must declare 31 LGAs');
assert.equal(AKWA_IBOM_LGA_BOUNDARIES.length, 31, 'Exactly 31 Akwa Ibom LGAs must have GIS boundary polygons');

const canonicalIds = new Set(ALL_31_LGAS.map((l) => l.id));
const boundaryIds = new Set(AKWA_IBOM_LGA_BOUNDARIES.map((b) => b.properties.lgaId));
assert.equal(boundaryIds.size, 31, 'All 31 LGA boundary IDs must be unique');
for (const id of canonicalIds) {
  assert.ok(boundaryIds.has(id), `Boundary geometry missing for canonical LGA: ${id}`);
}

// Validate closed rings and strict geographic scope inside Akwa Ibom State
const stateD3 = ensureD3Winding(AKWA_IBOM_STATE_BOUNDARY);
const projection = d3.geoMercator().fitExtent([[48, 44], [820 - 48, 780 - 56]], stateD3 as any);
const projectedMap = projectAkwaIbomMap(820, 780);

assert.ok(projectedMap.statePath.length > 100, 'Akwa Ibom State outer boundary SVG path must be generated');
assert.equal(projectedMap.lgaShapes.length, 31, 'Projected GIS map must render exactly 31 LGA polygons');

for (const feat of AKWA_IBOM_LGA_BOUNDARIES) {
  const rings = feat.geometry.coordinates as number[][][];
  assert.ok(rings.length >= 1 && rings[0].length >= 4, `${feat.properties.name} ring must have >= 4 vertices`);
  const firstPt = rings[0][0];
  const lastPt = rings[0][rings[0].length - 1];
  assert.equal(firstPt[0], lastPt[0], `${feat.properties.name} ring longitude must close`);
  assert.equal(firstPt[1], lastPt[1], `${feat.properties.name} ring latitude must close`);

  const featD3 = ensureD3Winding(feat);
  const centroid = d3.geoCentroid(featD3 as any);
  assert.ok(
    d3.geoContains(stateD3 as any, centroid),
    `${feat.properties.name} centroid must lie strictly inside Akwa Ibom State boundary`
  );

  const shape = projectedMap.lgaShapes.find((s) => s.lgaId === feat.properties.lgaId);
  assert.ok(shape && shape.path.length > 20, `${feat.properties.name} must have valid SVG path`);
  const labelGeo = projection.invert!([shape!.labelX, shape!.labelY])!;
  assert.ok(
    d3.geoContains(featD3 as any, labelGeo),
    `${feat.properties.name} label point must sit inside its LGA polygon`
  );
}

// Verify neighbouring states outside Akwa Ibom are rejected by projectLngLat
assert.equal(projectedMap.projectLngLat(7.0, 4.8), null, 'Port Harcourt (Rivers) coords must be outside state scope');
assert.ok(projectedMap.projectLngLat(7.9128, 5.0377) !== null, 'Uyo coordinates inside Akwa Ibom must project cleanly');
assert.equal(projectedMap.projectLngLat(8.55, 5.1), null, 'Cross River eastern coords must be outside state scope');

// 7. Live HCD Aggregation, Verified Zero vs Missing, & Pending RBAC Isolation
const sampleActs = INITIAL_ACTIVITIES;
const { lgaMetrics, stateAggregate } = computeAkwaIbomLgaMetrics(sampleActs);
const expectedPublished = sampleActs.filter((a) => a.status === 'PUBLISHED');
assert.equal(stateAggregate.publishedCount, expectedPublished.length, 'Published count must match strictly');
assert.equal(
  stateAggregate.totalBeneficiaries,
  expectedPublished.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0),
  'Total beneficiaries must sum only PUBLISHED activities'
);

// Verified zero check for an LGA with zero activities
const { lgaMetrics: emptyMetrics } = computeAkwaIbomLgaMetrics([]);
const uyoEmpty = emptyMetrics.get('uyo')!;
assert.equal(uyoEmpty.publishedCount, 0);
assert.equal(uyoEmpty.totalBeneficiaries, 0);
assert.equal(uyoEmpty.totalBudget, 0);
assert.equal(getLeadPillarCode(uyoEmpty.publishedActivities), null);

// Pending activity visibility authorization
const publicUser: UserSession = {
  id: 'pub',
  name: 'Public',
  email: 'pub@example.com',
  role: 'public',
  isAuthenticated: false,
  isPrivileged: false,
};
const unapprovedUser: UserSession = {
  id: 'unapp',
  name: 'Pending User',
  email: 'p@example.com',
  role: 'lga_admin',
  assignedLgaId: 'uyo',
  isAuthenticated: true,
  isPrivileged: false,
};
const lgaOfficerUyo: UserSession = {
  id: 'lga1',
  name: 'Uyo Officer',
  email: 'uyo@aks.gov.ng',
  role: 'lga_admin',
  assignedLgaId: 'uyo',
  isAuthenticated: true,
  isPrivileged: true,
};
const stateExec: UserSession = {
  id: 'exec1',
  name: 'Executive',
  email: 'exec@aks.gov.ng',
  role: 'state_admin',
  isAuthenticated: true,
  isPrivileged: true,
};

assert.equal(canViewPendingForLga(publicUser, 'uyo'), false, 'Public user must not see pending counts');
assert.equal(canViewPendingForLga(unapprovedUser, 'uyo'), false, 'Unapproved user must not see pending counts');
assert.equal(canViewPendingForLga(lgaOfficerUyo, 'uyo'), true, 'Uyo LGA officer can see Uyo pending count');
assert.equal(canViewPendingForLga(lgaOfficerUyo, 'eket'), false, 'Uyo LGA officer must not see Eket pending count');
assert.equal(canViewPendingForLga(stateExec, 'eket'), true, 'State executive can see all LGA pending counts');

// 8. Side-by-Side LGA Comparison Matrix Calculations & RBAC Enforcement
const uyoLga = getLgaById('uyo')!;
const eketLga = getLgaById('eket')!;
const pillarConfigs = Object.entries(PILLARS).map(([pillar_code, cfg]) => ({
  pillar_code,
  display_name: cfg.name,
}));

const uyoVsEketExec = buildLgaComparisonMatrix({
  lgaA: uyoLga,
  lgaB: eketLga,
  lgaMetrics,
  pillars: pillarConfigs,
  metricView: 'beneficiaries',
  currentUser: stateExec,
});

assert.equal(
  uyoVsEketExec.deltas.beneficiariesTotal,
  (lgaMetrics.get('uyo')?.totalBeneficiaries || 0) - (lgaMetrics.get('eket')?.totalBeneficiaries || 0),
  'Comparison beneficiary delta must equal A minus B'
);
assert.equal(
  uyoVsEketExec.deltas.publishedCount,
  (lgaMetrics.get('uyo')?.publishedCount || 0) - (lgaMetrics.get('eket')?.publishedCount || 0),
  'Comparison published activity delta must equal A minus B'
);
assert.equal(uyoVsEketExec.pillarRows.length, pillarConfigs.length, 'Comparison matrix must include all 6 pillars');
assert.equal(uyoVsEketExec.sideA.canSeePending, true, 'Executive sees Uyo pending status');
assert.equal(uyoVsEketExec.sideB.canSeePending, true, 'Executive sees Eket pending status');

// Uyo LGA admin comparing Uyo vs Eket must only see pending for Uyo, never Eket
const uyoVsEketOfficer = buildLgaComparisonMatrix({
  lgaA: uyoLga,
  lgaB: eketLga,
  lgaMetrics,
  pillars: pillarConfigs,
  metricView: 'beneficiaries',
  currentUser: lgaOfficerUyo,
});
assert.equal(uyoVsEketOfficer.sideA.canSeePending, true, 'Uyo officer sees Uyo pending');
assert.equal(uyoVsEketOfficer.sideB.canSeePending, false, 'Uyo officer must NOT see Eket pending');

// Verified empty LGA comparison reports null average instead of zero/NaN
const emptyComparison = buildLgaComparisonMatrix({
  lgaA: uyoLga,
  lgaB: eketLga,
  lgaMetrics: emptyMetrics,
  pillars: pillarConfigs,
  metricView: 'beneficiaries',
  currentUser: publicUser,
});
assert.equal(emptyComparison.sideA.avgBeneficiariesPerActivity, null, 'Empty LGA must yield null avg reach');
assert.equal(emptyComparison.sideA.leadPillarCode, null, 'Empty LGA must yield null lead pillar');
assert.equal(emptyComparison.sideA.canSeePending, false, 'Public visitor must not see pending');

// 9. Pillar Statistical Intelligence Engine & Export Integrity
assert.equal(CANONICAL_PILLAR_IDS.length, 6, 'Exactly 6 canonical HCD pillars supported');
assert.equal(isValidPillarId('education'), true);
assert.equal(isValidPillarId('values_ethics_social_behaviour'), true);
assert.equal(isValidPillarId('gender'), false, 'Cross-cutting segment must not masquerade as extra pillar');
assert.equal(isValidPillarId('invalid_pillar'), false);

const syntheticActivities: HCDActivity[] = [
  {
    id: 'act-edu-pub-1',
    lgaId: 'uyo',
    lgaName: 'Uyo',
    title: 'Uyo Primary STEM Lab',
    pillar: 'education',
    projectDescription: 'STEM equipment delivery',
    community: 'Ibiaku',
    beneficiariesTotal: 1000,
    beneficiariesMale: 450,
    beneficiariesFemale: 550,
    youthBeneficiaries: 800,
    budgetNgn: 15_000_000,
    startDate: '2026-02-01',
    completionDate: '2026-02-20',
    leadOfficer: 'Officer A',
    officerContact: '08000000001',
    status: 'PUBLISHED',
    mediaAssets: [],
    createdAt: '2026-02-20T00:00:00Z',
    updatedAt: '2026-02-21T00:00:00Z',
  },
  {
    id: 'act-edu-draft-2',
    lgaId: 'eket',
    lgaName: 'Eket',
    title: 'Eket Scholarship Draft',
    pillar: 'education',
    projectDescription: 'Pending approval bursary',
    community: 'Afaha Eket',
    beneficiariesTotal: 500,
    beneficiariesMale: 250,
    beneficiariesFemale: 250,
    youthBeneficiaries: 500,
    budgetNgn: 5_000_000,
    startDate: '2026-03-01',
    completionDate: '2026-03-15',
    leadOfficer: 'Officer B',
    officerContact: '08000000002',
    status: 'PENDING_APPROVAL',
    mediaAssets: [],
    createdAt: '2026-03-15T00:00:00Z',
    updatedAt: '2026-03-16T00:00:00Z',
  },
  {
    id: 'act-hlt-pub-3',
    lgaId: 'uyo',
    lgaName: 'Uyo',
    title: 'Maternal Immunization Drive',
    pillar: 'health',
    projectDescription: 'Clinic outreach',
    community: 'Nwaniba',
    beneficiariesTotal: 900,
    beneficiariesMale: 300,
    beneficiariesFemale: 600,
    youthBeneficiaries: 200,
    budgetNgn: 9_000_000,
    startDate: '2026-02-10',
    completionDate: '2026-02-12',
    leadOfficer: 'Officer C',
    officerContact: '08000000003',
    status: 'PUBLISHED',
    mediaAssets: [],
    createdAt: '2026-02-12T00:00:00Z',
    updatedAt: '2026-02-13T00:00:00Z',
  },
  {
    id: 'act-invalid-pillar',
    lgaId: 'abak',
    lgaName: 'Abak',
    title: '=CMD|calc Unassigned Record',
    pillar: 'unmapped_code' as any,
    projectDescription: 'Malformed pillar code',
    community: 'Abak Urban',
    beneficiariesTotal: 400,
    beneficiariesMale: 200,
    beneficiariesFemale: 200,
    youthBeneficiaries: 150,
    budgetNgn: 2_000_000,
    startDate: '2026-02-10',
    completionDate: '2026-02-12',
    leadOfficer: 'Officer D',
    officerContact: '08000000004',
    status: 'PUBLISHED',
    mediaAssets: [],
    createdAt: '2026-02-12T00:00:00Z',
    updatedAt: '2026-02-13T00:00:00Z',
  },
];

const syntheticTargets: HCDLgaTargetPerformance[] = [
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'EDU-01',
    indicator_name: 'Out-of-school enrolment',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 2000,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    measurement_unit: 'learners',
    actual_value: 1000,
    achievement_rate: 50,
  },
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'HLT-01',
    indicator_name: 'Clinic births',
    pillar: 'health',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 5000,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    measurement_unit: 'births',
    actual_value: 4500,
    achievement_rate: 90,
  },
];

const eduPublicStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: syntheticTargets,
  currentUser: publicUser,
  filters: DEFAULT_PILLAR_FILTERS,
});

assert.equal(eduPublicStats.all31LgaRows.length, 31, 'Pillar comparison must include all 31 LGAs');
assert.equal(eduPublicStats.publishedActivitiesCount, 1, 'Public education view isolates only published education activity');
assert.equal(eduPublicStats.totalBeneficiaries, 1000, 'Health & invalid pillar records excluded from education total');
assert.equal(eduPublicStats.pendingActivitiesCount, null, 'Public view must hide pending counts');
assert.equal(eduPublicStats.targetSummary.authorized, false, 'Public view must not expose restricted targets');
assert.equal(eduPublicStats.budgetAnalysis.actualExpenditure, null, 'Actual expenditure must be null when not in schema');
assert.equal(eduPublicStats.budgetAnalysis.approvedAllocation, null, 'Approved allocation must be null when not in schema');
assert.equal(eduPublicStats.periodOverPeriodDelta, null, 'Single period cannot produce fabricated prior-period delta');
assert.equal(eduPublicStats.unassignedPillarActivities.length, 1, 'Unassigned/malformed pillar records flagged cleanly');

const abakZeroRow = eduPublicStats.all31LgaRows.find((r) => r.lgaId === 'abak');
assert.equal(abakZeroRow?.reportingStatus, 'no_activity', 'Abak has 0 education activities cleanly');

const uyoProfile = buildPillarLgaProfile('uyo', eduPublicStats, []);
assert.ok(uyoProfile && uyoProfile.lgaRow.beneficiarySharePct === 100);
assert.equal(rankPillarLgas(eduPublicStats.all31LgaRows, 'lowest_reporting').length, 1);

const eduStateAdminStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: syntheticTargets,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(eduStateAdminStats.registeredActivitiesCount, 2, 'State admin sees both published and pending education records');
assert.equal(eduStateAdminStats.pendingActivitiesCount, 1);
assert.equal(eduStateAdminStats.targetSummary.authorized, true);
assert.equal(eduStateAdminStats.targetSummary.rows.length, 1, 'Only education targets included (HLT-01 excluded)');
assert.equal(eduStateAdminStats.targetSummary.achievementRate, 50);

const csvOutput = buildPillarCsvContent(eduPublicStats, DEFAULT_PILLAR_FILTERS);
assert.ok(!csvOutput.includes('Pending Review'), 'Public CSV must omit privileged pending column');
assert.ok(csvOutput.split('\r\n').length === 32, 'CSV header + 31 LGA rows');

// 10. Backend Remediation Alignment Tests
// 10a. Financial utilization = Actual Expenditure / Approved Allocation * 100 (never totalReportedBudget)
const financialMeasurements: ActivityMeasurement[] = [
  {
    id: 'meas-fin-1',
    activity_id: 'act-edu-pub-1', // budgetNgn is 15,000,000
    indicator_code: 'CC-DEM-03',
    reporting_period_start: '2026-01-01',
    reporting_period_end: '2026-03-31',
    disaggregation: {
      approved_budget_ngn: 10_000_000,
      actual_expenditure_ngn: 7_500_000,
    },
  },
];
const eduFinancialStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  measurements: financialMeasurements,
  targetPerformanceRows: syntheticTargets,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(eduFinancialStats.budgetAnalysis.totalReportedBudget, 15_000_000);
assert.equal(eduFinancialStats.budgetAnalysis.approvedAllocation, 10_000_000);
assert.equal(eduFinancialStats.budgetAnalysis.actualExpenditure, 7_500_000);
assert.equal(
  eduFinancialStats.budgetAnalysis.utilizationRatePct,
  75,
  'Utilization rate must equal Actual / Approved * 100 (75%), never Actual / TotalReportedBudget (50%)'
);

// Approved allocation = 0 -> zero-division guard yields null utilization
const zeroApprovedMeasurements: ActivityMeasurement[] = [
  {
    id: 'meas-fin-zero',
    activity_id: 'act-edu-pub-1',
    indicator_code: 'CC-DEM-03',
    reporting_period_start: '2026-01-01',
    reporting_period_end: '2026-03-31',
    disaggregation: {
      approved_budget_ngn: 0,
      actual_expenditure_ngn: 500_000,
    },
  },
];
const eduZeroApprovedStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  measurements: zeroApprovedMeasurements,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(eduZeroApprovedStats.budgetAnalysis.utilizationRatePct, null, 'Zero approved allocation must yield null utilization rate');

// 10b. Backend view columns (`target_unit`, `catalogue_unit`, `achievement_status === 'calculated'`)
const backendViewTargets: HCDLgaTargetPerformance[] = [
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'EDU-01',
    indicator_name: 'Literacy centres upgraded',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 20,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    target_unit: 'centres',
    catalogue_unit: 'facilities',
    aggregation_method: 'sum',
    has_numerator_denominator: false,
    target_status: 'approved',
    actual_value: 16,
    achievement_rate: 80,
    achievement_status: 'calculated',
  },
  {
    lga_id: 'eket',
    lga_name: 'Eket',
    indicator_code: 'EDU-02',
    indicator_name: 'Primary completion rate',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 90,
    target_direction: 'higher_is_better',
    target_metric_type: 'percentage',
    target_unit: 'percent',
    aggregation_method: 'weighted_rate',
    has_numerator_denominator: true,
    target_status: 'approved',
    actual_value: 85,
    achievement_rate: 94.4,
    achievement_status: 'calculated',
  },
];

assert.equal(resolveTargetUnit(backendViewTargets[0]), 'centres');
assert.equal(resolveTargetAchievementTier(backendViewTargets[0]), 'on_track');

// Multi-indicator targets across count + percentage must suppress aggregate totals/rate
const nonComparableStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: backendViewTargets,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(nonComparableStats.targetSummary.status, 'available');
assert.equal(nonComparableStats.targetSummary.compatible, false, 'Mixed count + percentage indicators must be marked non-comparable');
assert.equal(nonComparableStats.targetSummary.totalTargetValue, null);
assert.equal(nonComparableStats.targetSummary.totalActualValue, null);
assert.equal(nonComparableStats.targetSummary.achievementRate, null);
assert.equal(nonComparableStats.targetSummary.indicatorSummaries.length, 2, 'Per-indicator summaries preserved individually');

// Null actual_value must never coerce to 0
const missingActualTargets: HCDLgaTargetPerformance[] = [
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'EDU-01',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 100,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    target_unit: 'learners',
    target_status: 'approved',
    actual_value: null,
    achievement_rate: null,
    achievement_status: 'no_data',
  },
  {
    lga_id: 'eket',
    lga_name: 'Eket',
    indicator_code: 'EDU-01',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 200,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    target_unit: 'learners',
    target_status: 'approved',
    actual_value: null,
    achievement_rate: null,
    achievement_status: 'no_data',
  },
];
const nullActualStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: missingActualTargets,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(nullActualStats.targetSummary.totalTargetValue, 300);
assert.equal(nullActualStats.targetSummary.totalActualValue, null, 'All-null actuals must remain null, never 0');
assert.equal(nullActualStats.targetSummary.achievementRate, null, 'All-null actuals must not yield 0% achievement');

// 10c. Target error recovery: 'error' -> 'load_error' (distinct from 'no_targets_set')
const errorTargetStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: [],
  targetFetchStatus: 'error',
  targetFetchError: 'Connection timed out',
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(errorTargetStats.targetSummary.status, 'load_error', 'Failed target fetch must surface load_error, never no_targets_set');

// 10d. 5 LGA Reporting States + Officer Draft Filter Does Not Mark Unpublished As Published
const fiveStateActivities: HCDActivity[] = [
  ...syntheticActivities,
  {
    ...syntheticActivities[0],
    id: 'act-edu-draft-ikono',
    lgaId: 'ikono',
    lgaName: 'Ikono',
    status: 'DRAFT',
  },
  {
    ...syntheticActivities[0],
    id: 'act-edu-rejected-itu',
    lgaId: 'itu',
    lgaName: 'Itu',
    status: 'REJECTED_DRAFT',
  },
];
const fiveStateStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: fiveStateActivities,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(fiveStateStats.all31LgaRows.find((r) => r.lgaId === 'uyo')?.reportingStatus, 'reported');
assert.equal(fiveStateStats.all31LgaRows.find((r) => r.lgaId === 'eket')?.reportingStatus, 'pending_only');
assert.equal(fiveStateStats.all31LgaRows.find((r) => r.lgaId === 'ikono')?.reportingStatus, 'draft_only');
assert.equal(fiveStateStats.all31LgaRows.find((r) => r.lgaId === 'itu')?.reportingStatus, 'rejected_only');
assert.equal(fiveStateStats.all31LgaRows.find((r) => r.lgaId === 'abak')?.reportingStatus, 'no_activity');

// Filtering explicitly to DRAFT must still keep Ikono as 'draft_only' (never 'reported')
const draftFilterStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: fiveStateActivities,
  currentUser: stateExec,
  filters: { ...DEFAULT_PILLAR_FILTERS, status: 'DRAFT' },
});
assert.equal(
  draftFilterStats.all31LgaRows.find((r) => r.lgaId === 'ikono')?.reportingStatus,
  'draft_only',
  'Filtering by DRAFT must not promote draft_only council to reported'
);
assert.equal(draftFilterStats.qualifyingLgasCount, 0, 'No LGA has a published report under DRAFT filter');

// 10e. LGA Officer Target Isolation
const lgaScopedTargetsStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: fiveStateActivities,
  targetPerformanceRows: backendViewTargets, // has both 'uyo' and 'eket'
  currentUser: lgaOfficerUyo,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(lgaScopedTargetsStats.targetSummary.rows.length, 1);
assert.equal(lgaScopedTargetsStats.targetSummary.rows[0].lga_id, 'uyo', 'Uyo LGA officer must only see Uyo targets');

// 10f. Authorized CSV reflects all 5 labels + non-comparability wording cleanly
const execCsv = buildPillarCsvContent(nonComparableStats, DEFAULT_PILLAR_FILTERS);
assert.ok(execCsv.includes('Published Report'));
assert.ok(execCsv.includes('Pending Approval'));
assert.ok(execCsv.includes('No Activity'));
assert.ok(execCsv.includes('No target configured'));

// 11. Quarterly LGA Matrix Comparability Gating & State-Activity CSV Export Safety
const compatibleMatrixTargets: HCDLgaTargetPerformance[] = [
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'EDU-01',
    indicator_name: 'Out-of-school enrolment',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 200,
    target_direction: 'higher_is_better',
    target_metric_type: 'count',
    target_unit: 'learners',
    catalogue_unit: 'learners',
    target_status: 'approved',
    actual_value: 160,
    achievement_rate: 80,
    achievement_status: 'calculated',
  },
];

const compatibleMatrix = buildLgaQuarterlyMatrix(
  syntheticActivities,
  [],
  compatibleMatrixTargets,
  2026,
  'ALL',
  'all',
  'all'
);
const uyoCompatibleMatrixRow = compatibleMatrix.find((r) => r.lgaId === 'uyo')!;
assert.equal(uyoCompatibleMatrixRow.supabaseTargetsCount, 1);
assert.equal(uyoCompatibleMatrixRow.supabaseTargetsCompatible, true);
assert.equal(uyoCompatibleMatrixRow.supabaseAvgAttainment, 80);
assert.equal(uyoCompatibleMatrixRow.supabaseTargetsReason, null);
assert.equal(uyoCompatibleMatrixRow.supabaseTargetRows.length, 1);

const mixedMatrixTargets: HCDLgaTargetPerformance[] = [
  compatibleMatrixTargets[0],
  {
    lga_id: 'uyo',
    lga_name: 'Uyo',
    indicator_code: 'EDU-02',
    indicator_name: 'Primary completion rate',
    pillar: 'education',
    reporting_year: 2026,
    period_start: '2026-01-01',
    period_end: '2026-12-31',
    target_value: 90,
    target_direction: 'higher_is_better',
    target_metric_type: 'percentage',
    target_unit: 'percent',
    catalogue_unit: 'percent',
    target_status: 'approved',
    actual_value: 81,
    achievement_rate: 90,
    achievement_status: 'calculated',
  },
];

const mixedMatrix = buildLgaQuarterlyMatrix(
  syntheticActivities,
  [],
  mixedMatrixTargets,
  2026,
  'ALL',
  'all',
  'all'
);
const uyoMixedMatrixRow = mixedMatrix.find((r) => r.lgaId === 'uyo')!;
assert.equal(uyoMixedMatrixRow.supabaseTargetsCount, 2);
assert.equal(
  uyoMixedMatrixRow.supabaseTargetsCompatible,
  false,
  'Mixed count + percentage targets for an LGA must not be averaged together'
);
assert.equal(uyoMixedMatrixRow.supabaseAvgAttainment, null);
assert.ok(uyoMixedMatrixRow.supabaseTargetsReason !== null && uyoMixedMatrixRow.supabaseTargetsReason.length > 0);
assert.equal(
  uyoMixedMatrixRow.supabaseTargetRows.length,
  2,
  'Individual target rows must be preserved for drilldown modal inspection'
);

// Pure offline state-activity label dictionaries & CSV formula injection neutralization
assert.ok(Object.keys(STATE_CATEGORY_LABELS).length >= 5);
assert.equal(STATE_STATUS_LABELS.published, 'Published');
assert.equal(ACTION_ITEM_STATUS_LABELS.completed, 'Completed');

const stateActivitiesFixture: StateHCDActivity[] = [
  {
    id: 'st-1',
    activity_code: '=SUM(1+1)',
    title: '+MaliciousTitle',
    category: 'state_hcd_council_meetings',
    activity_date: '2026-03-10',
    location: '@Uyo Secretariat',
    lead_institution: '-MinistryOfHealth',
    participating_stakeholders: [],
    description: 'State steering review',
    key_outcomes: '-12345',
    decisions_resolutions: 'Approved Q2 rollout',
    status: 'published',
    evidence_files: [],
    created_by: '00000000-0000-4000-8000-000000000001',
    created_at: '2026-03-10T10:00:00Z',
    published_at: '2026-03-11T10:00:00Z',
  },
];

const stateCsv = stateActivitiesService.exportStateActivitiesCsv(stateActivitiesFixture);
assert.ok(stateCsv.includes("'=SUM(1+1)"), 'Leading = formula trigger must be escaped');
assert.ok(stateCsv.includes("'+MaliciousTitle"), 'Leading + formula trigger must be escaped');
assert.ok(stateCsv.includes("'@Uyo Secretariat"), 'Leading @ formula trigger must be escaped');
assert.ok(stateCsv.includes("'-MinistryOfHealth"), 'Leading - formula string must be escaped');
assert.ok(stateCsv.includes(',-12345,'), 'Pure negative numeric value must remain unescaped');

// 12. Excel / LGA Report Export Formula Injection Sanitization
assert.equal(sanitizeSpreadsheetCell('=IMPORTXML("https://evil.test","//a")'), '\'=IMPORTXML("https://evil.test","//a")');
assert.equal(sanitizeSpreadsheetCell('+2+3'), "'+2+3");
assert.equal(sanitizeSpreadsheetCell('@SUM(A1:A10)'), "'@SUM(A1:A10)");
assert.equal(sanitizeSpreadsheetCell('-CMD|calc'), "'-CMD|calc");
assert.equal(sanitizeSpreadsheetCell('\t=1+1'), "'=1+1");
assert.equal(sanitizeSpreadsheetCell(-1500), -1500);
assert.equal(sanitizeSpreadsheetCell('Uyo LGA'), 'Uyo LGA');

// 13. Header 31-LGA Quick-Filter Options, Senatorial Partitioning & Search Filtering
const publicQuickOptions = buildLgaQuickFilterOptions(syntheticActivities, false);
assert.equal(publicQuickOptions.length, 31, 'Header quick-filter must list all 31 LGAs');
assert.equal(publicQuickOptions[0].lga.name, 'Abak', 'Options must be sorted alphabetically starting with Abak');
assert.equal(publicQuickOptions[30].lga.name, 'Uyo', 'Options must end alphabetically with Uyo');

const uyoQuickPublic = publicQuickOptions.find((o) => o.lga.id === 'uyo')!;
assert.equal(uyoQuickPublic.activityCount, 2, 'Uyo has 2 published synthetic activities');
assert.equal(uyoQuickPublic.beneficiariesTotal, 1900, 'Uyo published beneficiaries must sum to 1900');

const eketQuickPublic = publicQuickOptions.find((o) => o.lga.id === 'eket')!;
assert.equal(eketQuickPublic.activityCount, 0, 'Public quick-filter must exclude Eket PENDING_APPROVAL activity');

const privilegedQuickOptions = buildLgaQuickFilterOptions(syntheticActivities, true);
const eketQuickPrivileged = privilegedQuickOptions.find((o) => o.lga.id === 'eket')!;
assert.equal(eketQuickPrivileged.activityCount, 1, 'Privileged quick-filter includes Eket PENDING_APPROVAL activity');
assert.equal(eketQuickPrivileged.beneficiariesTotal, 500);

const neCount = filterLgaQuickFilterOptions(publicQuickOptions, '', 'north-east').length;
const nwCount = filterLgaQuickFilterOptions(publicQuickOptions, '', 'north-west').length;
const southCount = filterLgaQuickFilterOptions(publicQuickOptions, '', 'south').length;
assert.equal(neCount + nwCount + southCount, 31, 'Three senatorial districts must partition all 31 LGAs cleanly');

const ikotMatches = filterLgaQuickFilterOptions(publicQuickOptions, 'ikot', 'all');
assert.ok(ikotMatches.some((o) => o.lga.id === 'ikot-ekpene'));
assert.ok(ikotMatches.some((o) => o.lga.id === 'ikot-abasi'));

const districtSearchMatches = filterLgaQuickFilterOptions(publicQuickOptions, 'Eket South', 'south');
assert.equal(districtSearchMatches.length, southCount, 'Searching by short district label must match all LGAs in that district');

console.log('All offline unit tests passed.');

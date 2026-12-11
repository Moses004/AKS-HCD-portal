import assert from 'node:assert/strict';
import { sanitizeCsvCell, escapeCsvRow } from '../src/services/stateActivitiesService';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../src/data/lgas';
import {
  getQuarterFromDate,
  computeKpiAttainment,
  buildDefaultQuarterlyKpiDefinitions,
  evaluateQuarterlyKpis,
  flattenQuarterlyMilestones,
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
} from '../src/utils/pillarAnalytics';
import { buildPillarCsvContent } from '../src/services/pillarReportExportService';
import type { HCDActivity, HCDLgaTargetPerformance, UserSession } from '../src/types';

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

// Mixed indicator units/definitions must not be added or averaged into one target KPI.
const mixedIndicatorTargets: HCDLgaTargetPerformance[] = [
  ...syntheticTargets,
  {
    ...syntheticTargets[0],
    indicator_code: 'EDU-02',
    indicator_name: 'Teacher training sessions',
    target_value: 4000,
    actual_value: 1000,
    achievement_rate: 25,
  },
];
const mixedTargetStats = computePillarDashboardStats({
  pillarId: 'education',
  activities: syntheticActivities,
  targetPerformanceRows: mixedIndicatorTargets,
  currentUser: stateExec,
  filters: DEFAULT_PILLAR_FILTERS,
});
assert.equal(mixedTargetStats.targetSummary.totalTargetValue, null, 'Different indicator values must not be summed');
assert.equal(mixedTargetStats.targetSummary.totalActualValue, null, 'Different indicator actuals must not be summed');
assert.equal(mixedTargetStats.targetSummary.achievementRate, null, 'Different indicator achievement rates must not be averaged');
assert.equal(
  eduStateAdminStats.all31LgaRows.find((row) => row.lgaId === 'eket')?.reportingStatus,
  'pending_only',
  'Pending approval must not be classified as a published report'
);

const csvOutput = buildPillarCsvContent(eduPublicStats, DEFAULT_PILLAR_FILTERS);
assert.ok(!csvOutput.includes('Pending Review'), 'Public CSV must omit privileged pending column');
assert.ok(csvOutput.split('\r\n').length === 32, 'CSV header + 31 LGA rows');

console.log('All offline unit tests passed.');

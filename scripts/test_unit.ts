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

console.log('All offline unit tests passed.');


import * as d3 from 'd3';
import {
  AKWA_IBOM_STATE_BOUNDARY,
  AKWA_IBOM_LGA_BOUNDARIES,
  AkwaIbomLgaBoundaryFeature,
  GeoPolygonGeometry,
} from '../data/akwaIbomBoundaries';
import { ALL_31_LGAS, PILLARS } from '../data/lgas';
import { HCDActivity, HCDPillar, LGA, UserSession } from '../types';

export interface LgaAggregate {
  totalBeneficiaries: number;
  maleBeneficiaries: number;
  femaleBeneficiaries: number;
  youthBeneficiaries: number;
  totalBudget: number;
  publishedCount: number;
  pendingCount: number;
  publishedActivities: HCDActivity[];
}

export interface ProjectedLgaShape {
  lgaId: string;
  name: string;
  shapeID: string;
  senatorialDistrict: string;
  path: string;
  centroidX: number;
  centroidY: number;
  labelX: number;
  labelY: number;
  bboxWidth: number;
  bboxHeight: number;
  labelLines: string[];
  fontSize: number;
}

export interface GraticuleTick {
  label: string;
  x: number;
  y: number;
  axis: 'lng' | 'lat';
}

export interface ProjectedAkwaIbomMap {
  width: number;
  height: number;
  statePath: string;
  coastalShelfPath: string;
  graticulePath: string;
  graticuleTicks: GraticuleTick[];
  lgaShapes: ProjectedLgaShape[];
  projectLngLat: (lng: number, lat: number) => [number, number] | null;
}

/**
 * Converts RFC 7946 polygons (counter-clockwise outer rings) into D3 spherical
 * clockwise winding order when needed so d3.geoCentroid / d3.geoContains / fitExtent
 * always evaluate the interior of Akwa Ibom State rather than its spherical complement.
 */
export function ensureD3Winding<
  T extends { type: 'Feature'; geometry: GeoPolygonGeometry }
>(feature: T): T {
  const area = d3.geoArea(feature as any);
  if (area <= 2 * Math.PI) {
    return feature;
  }
  const reverseGeom = (geom: GeoPolygonGeometry): GeoPolygonGeometry => {
    if (geom.type === 'Polygon') {
      return {
        type: 'Polygon',
        coordinates: (geom.coordinates as number[][][]).map((ring) => [...ring].reverse()),
      };
    }
    return {
      type: 'MultiPolygon',
      coordinates: (geom.coordinates as number[][][][]).map((poly) =>
        poly.map((ring) => [...ring].reverse())
      ),
    };
  };
  return {
    ...feature,
    geometry: reverseGeom(feature.geometry),
  };
}

// Fine-tuned visual offsets (in 820x780 SVG units) strictly preserving interior placement
// while separating adjacent dense central/coastal LGA labels cleanly.
const LABEL_ADJUSTMENTS: Record<string, { dx?: number; dy?: number; lines?: string[] }> = {
  'ibesikpo-asutan': { dx: 6, dy: -14, lines: ['Ibesikpo', 'Asutan'] },
  'nsit-ibom': { dx: 0, dy: 6, lines: ['Nsit', 'Ibom'] },
  'nsit-ubium': { lines: ['Nsit', 'Ubium'] },
  'nsit-atai': { dx: 4, lines: ['Nsit', 'Atai'] },
  'esit-eket': { lines: ['Esit', 'Eket'] },
  'urue-offong-oruko': { lines: ['Urue-Offong/', 'Oruko'] },
  'udung-uko': { lines: ['Udung', 'Uko'] },
  'eastern-obolo': { lines: ['Eastern', 'Obolo'] },
  'ikot-abasi': { dx: -4, dy: -4, lines: ['Ikot', 'Abasi'] },
  'ikot-ekpene': { lines: ['Ikot', 'Ekpene'] },
  'ibiono-ibom': { dy: -4, lines: ['Ibiono', 'Ibom'] },
  'essien-udim': { lines: ['Essien', 'Udim'] },
  'etim-ekpo': { lines: ['Etim', 'Ekpo'] },
  'obot-akara': { lines: ['Obot', 'Akara'] },
  'mkpat-enin': { lines: ['Mkpat', 'Enin'] },
  'oruk-anam': { lines: ['Oruk', 'Anam'] },
};

function splitLgaLabel(name: string): string[] {
  const custom = LABEL_ADJUSTMENTS[
    ALL_31_LGAS.find((l) => l.name === name)?.id || ''
  ]?.lines;
  if (custom) return custom;
  const parts = name.split(' ');
  if (parts.length === 2 && name.length > 9) {
    return parts;
  }
  return [name];
}

export function projectAkwaIbomMap(width = 820, height = 780): ProjectedAkwaIbomMap {
  const stateFeature = ensureD3Winding(AKWA_IBOM_STATE_BOUNDARY);
  const projection = d3
    .geoMercator()
    .fitExtent(
      [
        [48, 44],
        [width - 48, height - 56],
      ],
      stateFeature as any
    );

  const pathGen = d3.geoPath(projection);
  const statePath = pathGen(stateFeature as any) || '';

  // Subtle coastal water polygon strictly along the southern Atlantic Bight of Bonny edge
  const swCoast = projection([7.40, 4.42]) || [0, height - 70];
  const seCoast = projection([8.42, 4.42]) || [width, height - 70];
  const midCoast1 = projection([7.75, 4.53]) || [width * 0.35, height - 105];
  const midCoast2 = projection([8.08, 4.55]) || [width * 0.68, height - 100];
  const coastalShelfPath = [
    `M 0 ${Math.round(swCoast[1] - 32)}`,
    `Q ${Math.round(midCoast1[0])} ${Math.round(midCoast1[1] - 12)}, ${Math.round(midCoast2[0])} ${Math.round(midCoast2[1] - 14)}`,
    `T ${width} ${Math.round(seCoast[1] - 28)}`,
    `L ${width} ${height}`,
    `L 0 ${height} Z`,
  ].join(' ');

  // Graticule restricted cleanly to Akwa Ibom geographic extent
  const graticule = d3
    .geoGraticule()
    .extent([
      [7.40, 4.40],
      [8.40, 5.58],
    ])
    .step([0.25, 0.25]);
  const graticulePath = pathGen(graticule() as any) || '';

  const lngSteps = [7.5, 7.75, 8.0, 8.25];
  const latSteps = [4.5, 4.75, 5.0, 5.25, 5.5];
  const graticuleTicks: GraticuleTick[] = [];

  for (const lng of lngSteps) {
    const pt = projection([lng, 5.55]);
    if (pt) {
      graticuleTicks.push({
        label: `${lng.toFixed(2)}°E`,
        x: pt[0],
        y: 24,
        axis: 'lng',
      });
    }
  }
  for (const lat of latSteps) {
    const pt = projection([7.43, lat]);
    if (pt) {
      graticuleTicks.push({
        label: `${lat.toFixed(2)}°N`,
        x: 10,
        y: pt[1],
        axis: 'lat',
      });
    }
  }

  const lgaShapes: ProjectedLgaShape[] = AKWA_IBOM_LGA_BOUNDARIES.map(
    (rawFeat: AkwaIbomLgaBoundaryFeature) => {
      const feat = ensureD3Winding(rawFeat);
      const path = pathGen(feat as any) || '';
      const [cx, cy] = pathGen.centroid(feat as any);
      const [[x0, y0], [x1, y1]] = pathGen.bounds(feat as any);
      const bboxWidth = Math.max(1, x1 - x0);
      const bboxHeight = Math.max(1, y1 - y0);

      const adj = LABEL_ADJUSTMENTS[rawFeat.properties.lgaId];
      const candidateX = cx + (adj?.dx ?? 0);
      const candidateY = cy + (adj?.dy ?? 0);
      const candidateLngLat = projection.invert ? projection.invert([candidateX, candidateY]) : null;
      const keepCandidate =
        candidateLngLat != null && d3.geoContains(feat as any, candidateLngLat);
      const labelX = keepCandidate ? candidateX : cx;
      const labelY = keepCandidate ? candidateY : cy;
      const labelLines = splitLgaLabel(rawFeat.properties.name);

      // Keep label sizing legible yet proportionally fitted for compact LGAs
      const minDim = Math.min(bboxWidth, bboxHeight);
      const fontSize = minDim < 58 ? 7.6 : minDim < 82 ? 8.4 : 9.4;

      return {
        lgaId: rawFeat.properties.lgaId,
        name: rawFeat.properties.name,
        shapeID: rawFeat.properties.shapeID,
        senatorialDistrict: rawFeat.properties.senatorialDistrict,
        path,
        centroidX: cx,
        centroidY: cy,
        labelX,
        labelY,
        bboxWidth,
        bboxHeight,
        labelLines,
        fontSize,
      };
    }
  );

  const projectLngLat = (lng: number, lat: number): [number, number] | null => {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    if (lng < 7.43 || lng > 8.38 || lat < 4.44 || lat > 5.56) return null;
    const pt = projection([lng, lat]);
    return pt ? [pt[0], pt[1]] : null;
  };

  return {
    width,
    height,
    statePath,
    coastalShelfPath,
    graticulePath,
    graticuleTicks,
    lgaShapes,
    projectLngLat,
  };
}

/**
 * Authoritative RBAC gate for displaying pending submission counts on the map.
 * Public observers and unapproved accounts must NEVER see pending counts.
 */
export function canViewPendingForLga(user: UserSession | null | undefined, lgaId: string): boolean {
  if (!user || !user.isAuthenticated || !user.isPrivileged) return false;
  if (user.role === 'state_admin') return true;
  if (user.role === 'lga_admin') return user.assignedLgaId === lgaId;
  return false;
}

/**
 * Pure per-LGA aggregation using the exact rules of AkwaIbomStateMap.
 * Only PUBLISHED activities contribute to public beneficiary, project, and budget totals.
 */
export function computeAkwaIbomLgaMetrics(activities: HCDActivity[]): {
  lgaMetrics: Map<string, LgaAggregate>;
  stateAggregate: LgaAggregate;
  maxMetrics: { maxBen: number; maxActs: number; maxBudget: number };
} {
  const lgaMetrics = new Map<string, LgaAggregate>();

  ALL_31_LGAS.forEach((lga) => {
    lgaMetrics.set(lga.id, {
      totalBeneficiaries: 0,
      maleBeneficiaries: 0,
      femaleBeneficiaries: 0,
      youthBeneficiaries: 0,
      totalBudget: 0,
      publishedCount: 0,
      pendingCount: 0,
      publishedActivities: [],
    });
  });

  activities.forEach((act) => {
    const current = lgaMetrics.get(act.lgaId) || {
      totalBeneficiaries: 0,
      maleBeneficiaries: 0,
      femaleBeneficiaries: 0,
      youthBeneficiaries: 0,
      totalBudget: 0,
      publishedCount: 0,
      pendingCount: 0,
      publishedActivities: [],
    };
    if (act.status === 'PUBLISHED') {
      current.totalBeneficiaries += act.beneficiariesTotal || 0;
      current.maleBeneficiaries += act.beneficiariesMale || 0;
      current.femaleBeneficiaries += act.beneficiariesFemale || 0;
      current.youthBeneficiaries += act.youthBeneficiaries || 0;
      current.totalBudget += act.budgetNgn || 0;
      current.publishedCount += 1;
      current.publishedActivities.push(act);
    } else if (act.status === 'PENDING_APPROVAL') {
      current.pendingCount += 1;
    }
    lgaMetrics.set(act.lgaId, current);
  });

  const published = activities.filter((a) => a.status === 'PUBLISHED');
  const stateAggregate: LgaAggregate = {
    totalBeneficiaries: published.reduce((sum, a) => sum + (a.beneficiariesTotal || 0), 0),
    maleBeneficiaries: published.reduce((sum, a) => sum + (a.beneficiariesMale || 0), 0),
    femaleBeneficiaries: published.reduce((sum, a) => sum + (a.beneficiariesFemale || 0), 0),
    youthBeneficiaries: published.reduce((sum, a) => sum + (a.youthBeneficiaries || 0), 0),
    totalBudget: published.reduce((sum, a) => sum + (a.budgetNgn || 0), 0),
    publishedCount: published.length,
    pendingCount: activities.filter((a) => a.status === 'PENDING_APPROVAL').length,
    publishedActivities: published,
  };

  let maxBen = 1;
  let maxActs = 1;
  let maxBudget = 1;
  lgaMetrics.forEach((val) => {
    if (val.totalBeneficiaries > maxBen) maxBen = val.totalBeneficiaries;
    if (val.publishedCount > maxActs) maxActs = val.publishedCount;
    if (val.totalBudget > maxBudget) maxBudget = val.totalBudget;
  });

  return {
    lgaMetrics,
    stateAggregate,
    maxMetrics: { maxBen, maxActs, maxBudget },
  };
}

export function getLeadPillarCode(publishedActivities: HCDActivity[]): string | null {
  if (!publishedActivities || publishedActivities.length === 0) return null;
  const pillarCounts = new Map<string, number>();
  for (const act of publishedActivities) {
    pillarCounts.set(act.pillar, (pillarCounts.get(act.pillar) || 0) + (act.beneficiariesTotal || 1));
  }
  let leadPillarCode: string | null = null;
  let leadScore = -1;
  pillarCounts.forEach((score, code) => {
    if (score > leadScore) {
      leadScore = score;
      leadPillarCode = code;
    }
  });
  return leadPillarCode;
}

export interface LgaComparisonSideSummary {
  lga: LGA;
  aggregate: LgaAggregate;
  avgBeneficiariesPerActivity: number | null;
  maleSharePct: number | null;
  femaleSharePct: number | null;
  youthSharePct: number | null;
  leadPillarCode: string | null;
  canSeePending: boolean;
}

export interface LgaComparisonPillarRow {
  code: string;
  name: string;
  fullName: string;
  color: string;
  valueA: number;
  valueB: number;
  beneficiariesA: number;
  beneficiariesB: number;
  budgetMA: number;
  budgetMB: number;
  projectsA: number;
  projectsB: number;
}

export interface LgaComparisonMatrixResult {
  sideA: LgaComparisonSideSummary;
  sideB: LgaComparisonSideSummary;
  deltas: {
    beneficiariesTotal: number;
    beneficiariesMale: number;
    beneficiariesFemale: number;
    youthBeneficiaries: number;
    publishedCount: number;
    totalBudget: number;
  };
  pillarRows: LgaComparisonPillarRow[];
}

const EMPTY_LGA_AGGREGATE: LgaAggregate = {
  totalBeneficiaries: 0,
  maleBeneficiaries: 0,
  femaleBeneficiaries: 0,
  youthBeneficiaries: 0,
  totalBudget: 0,
  publishedCount: 0,
  pendingCount: 0,
  publishedActivities: [],
};

export function summarizeLgaForComparison(
  lga: LGA,
  lgaMetrics: Map<string, LgaAggregate>,
  currentUser?: UserSession | null
): LgaComparisonSideSummary {
  const aggregate = lgaMetrics.get(lga.id) || EMPTY_LGA_AGGREGATE;
  const genderTotal = aggregate.maleBeneficiaries + aggregate.femaleBeneficiaries;
  const maleSharePct =
    genderTotal > 0 ? Math.round((aggregate.maleBeneficiaries / genderTotal) * 100) : null;
  const femaleSharePct = maleSharePct !== null ? 100 - maleSharePct : null;
  const youthSharePct =
    aggregate.totalBeneficiaries > 0
      ? Math.min(100, Math.round((aggregate.youthBeneficiaries / aggregate.totalBeneficiaries) * 100))
      : null;
  const avgBeneficiariesPerActivity =
    aggregate.publishedCount > 0
      ? Math.round(aggregate.totalBeneficiaries / aggregate.publishedCount)
      : null;

  return {
    lga,
    aggregate,
    avgBeneficiariesPerActivity,
    maleSharePct,
    femaleSharePct,
    youthSharePct,
    leadPillarCode: getLeadPillarCode(aggregate.publishedActivities),
    canSeePending: canViewPendingForLga(currentUser, lga.id),
  };
}

export function buildLgaComparisonMatrix(params: {
  lgaA: LGA;
  lgaB: LGA;
  lgaMetrics: Map<string, LgaAggregate>;
  pillars: Pick<HCDPillar, 'pillar_code' | 'display_name'>[];
  metricView: 'beneficiaries' | 'activities' | 'budget';
  currentUser?: UserSession | null;
}): LgaComparisonMatrixResult {
  const { lgaA, lgaB, lgaMetrics, pillars, metricView, currentUser } = params;
  const sideA = summarizeLgaForComparison(lgaA, lgaMetrics, currentUser);
  const sideB = summarizeLgaForComparison(lgaB, lgaMetrics, currentUser);

  const pillarRows: LgaComparisonPillarRow[] = pillars
    .map((p) => {
      const matchA = sideA.aggregate.publishedActivities.filter((a) => a.pillar === p.pillar_code);
      const matchB = sideB.aggregate.publishedActivities.filter((a) => a.pillar === p.pillar_code);

      const beneficiariesA = matchA.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
      const beneficiariesB = matchB.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
      const budgetMA = Number(
        (matchA.reduce((s, a) => s + (a.budgetNgn || 0), 0) / 1_000_000).toFixed(2)
      );
      const budgetMB = Number(
        (matchB.reduce((s, a) => s + (a.budgetNgn || 0), 0) / 1_000_000).toFixed(2)
      );
      const projectsA = matchA.length;
      const projectsB = matchB.length;

      const valueA =
        metricView === 'beneficiaries'
          ? beneficiariesA
          : metricView === 'budget'
          ? budgetMA
          : projectsA;
      const valueB =
        metricView === 'beneficiaries'
          ? beneficiariesB
          : metricView === 'budget'
          ? budgetMB
          : projectsB;

      const shortName =
        p.display_name.length > 16 ? `${p.display_name.slice(0, 14)}…` : p.display_name;

      return {
        code: p.pillar_code,
        name: shortName,
        fullName: p.display_name,
        color: PILLARS[p.pillar_code]?.color || '#0E6B4D',
        valueA,
        valueB,
        beneficiariesA,
        beneficiariesB,
        budgetMA,
        budgetMB,
        projectsA,
        projectsB,
      };
    })
    .sort((a, b) => Math.max(b.valueA, b.valueB) - Math.max(a.valueA, a.valueB));

  return {
    sideA,
    sideB,
    deltas: {
      beneficiariesTotal:
        sideA.aggregate.totalBeneficiaries - sideB.aggregate.totalBeneficiaries,
      beneficiariesMale:
        sideA.aggregate.maleBeneficiaries - sideB.aggregate.maleBeneficiaries,
      beneficiariesFemale:
        sideA.aggregate.femaleBeneficiaries - sideB.aggregate.femaleBeneficiaries,
      youthBeneficiaries:
        sideA.aggregate.youthBeneficiaries - sideB.aggregate.youthBeneficiaries,
      publishedCount: sideA.aggregate.publishedCount - sideB.aggregate.publishedCount,
      totalBudget: sideA.aggregate.totalBudget - sideB.aggregate.totalBudget,
    },
    pillarRows,
  };
}

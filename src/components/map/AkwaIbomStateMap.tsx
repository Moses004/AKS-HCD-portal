import React, { useState, useMemo, useRef } from 'react';
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
  useSpring,
} from 'motion/react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from 'recharts';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../../data/lgas';
import { AKWA_IBOM_BOUNDARY_METADATA } from '../../data/akwaIbomBoundaries';
import { LGA, HCDActivity } from '../../types';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import {
  projectAkwaIbomMap,
  computeAkwaIbomLgaMetrics,
  getLeadPillarCode,
  canViewPendingForLga,
  buildLgaComparisonMatrix,
  LgaAggregate,
} from '../../utils/akwaIbomGis';
import { HcdLogo } from '../common/Logos';
import { KINETIC_EASE } from '../common/MotionPrimitives';
import {
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  CheckCircle2,
  Eye,
  Compass,
  MapPin,
  ArrowUpRight,
  Lock,
  Search,
  Users,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Columns2,
  ArrowLeftRight,
  X,
} from 'lucide-react';

interface AkwaIbomStateMapProps {
  activities: HCDActivity[];
  selectedLgaId: string | null;
  onSelectLga: (lgaId: string | null) => void;
  onViewActivity?: (activity: HCDActivity) => void;
  onJumpToRegistry?: () => void;
  lockedPillar?: { code: string; name: string; color?: string };
  lgaAchievementRates?: Map<string, number | null>;
  onInspectLgaProfile?: (lgaId: string) => void;
}

type MetricView = 'beneficiaries' | 'activities' | 'budget';

export const AkwaIbomStateMap: React.FC<AkwaIbomStateMapProps> = ({
  activities,
  selectedLgaId,
  onSelectLga,
  onViewActivity,
  onJumpToRegistry,
  lockedPillar,
  lgaAchievementRates,
  onInspectLgaProfile,
}) => {
  const { pillars, getPillarDisplayName } = useData();
  const { currentUser } = useAuth();
  const prefersReduced = useReducedMotion();
  const mapCanvasRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress: mapScrollProgress } = useScroll({
    target: mapCanvasRef,
    offset: ['start end', 'end start'],
  });
  const smoothMapScroll = useSpring(mapScrollProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });
  const gridParallaxY = useTransform(smoothMapScroll, [0, 1], [-18, 18]);
  const compassParallaxY = useTransform(smoothMapScroll, [0, 1], [18, -18]);
  const compassRotate = useTransform(smoothMapScroll, [0, 1], [-6, 6]);

  const [hoveredLga, setHoveredLga] = useState<LGA | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<'territory' | 'beacon'>('territory');
  const [tooltipFlip, setTooltipFlip] = useState<{ flipX: boolean; flipY: boolean }>({
    flipX: false,
    flipY: false,
  });
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [metricView, setMetricView] = useState<MetricView>('beneficiaries');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [mobileInspectorExpanded, setMobileInspectorExpanded] = useState<boolean>(true);
  const [isCompareMode, setIsCompareMode] = useState<boolean>(false);
  const [compareLgaId, setCompareLgaId] = useState<string | null>(null);

  const sortedLgas = useMemo(
    () => [...ALL_31_LGAS].sort((a, b) => a.name.localeCompare(b.name)),
    []
  );

  // Project verified Akwa Ibom State & 31 LGA polygons strictly to Akwa Ibom bounds
  const gisMap = useMemo(() => projectAkwaIbomMap(820, 780), []);

  // Framer Motion spring coordinates for smooth floating geospatial tooltip
  const rawTooltipX = useMotionValue(0);
  const rawTooltipY = useMotionValue(0);
  const smoothTooltipX = useSpring(rawTooltipX, { stiffness: 420, damping: 32, mass: 0.45 });
  const smoothTooltipY = useSpring(rawTooltipY, { stiffness: 420, damping: 32, mass: 0.45 });

  const updateTooltipAnchor = (clientX: number, clientY: number) => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    const clampedX = Math.max(16, Math.min(rect.width - 16, relX));
    const clampedY = Math.max(16, Math.min(rect.height - 16, relY));
    rawTooltipX.set(clampedX);
    rawTooltipY.set(clampedY);

    const nextFlipX = clampedX > rect.width - 315;
    const nextFlipY = clampedY < 245;
    setTooltipFlip((prev) =>
      prev.flipX === nextFlipX && prev.flipY === nextFlipY
        ? prev
        : { flipX: nextFlipX, flipY: nextFlipY }
    );
  };

  const anchorTooltipToElement = (el: Element) => {
    const elRect = el.getBoundingClientRect();
    updateTooltipAnchor(elRect.left + elRect.width / 2, elRect.top + elRect.height / 2);
  };

  // Compute rich per-LGA metrics from live activities using identical aggregation rules
  const { lgaMetrics, stateAggregate, maxMetrics } = useMemo(
    () => computeAkwaIbomLgaMetrics(activities),
    [activities]
  );

  // Pre-project verified activity GPS points strictly inside Akwa Ibom bounds
  const projectedActivityPins = useMemo(() => {
    const pins: Array<{ id: string; lgaId: string; x: number; y: number }> = [];
    for (const act of stateAggregate.publishedActivities) {
      if (!act.coordinates) continue;
      const pt = gisMap.projectLngLat(act.coordinates.lng, act.coordinates.lat);
      if (pt) {
        pins.push({ id: act.id, lgaId: act.lgaId, x: pt[0], y: pt[1] });
      }
    }
    return pins;
  }, [stateAggregate.publishedActivities, gisMap]);

  // Determine which LGA(s) are selected / inspected
  const selectedLgaObj = useMemo(
    () => (selectedLgaId ? getLgaById(selectedLgaId) || null : null),
    [selectedLgaId]
  );

  const effectiveCompareLgaId =
    isCompareMode && compareLgaId && compareLgaId !== selectedLgaId ? compareLgaId : null;

  const compareLgaObj = useMemo(
    () => (effectiveCompareLgaId ? getLgaById(effectiveCompareLgaId) || null : null),
    [effectiveCompareLgaId]
  );

  const handleToggleCompareMode = () => {
    setIsCompareMode((prev) => {
      const next = !prev;
      if (next) {
        setMobileInspectorExpanded(true);
      } else {
        setCompareLgaId(null);
      }
      return next;
    });
  };

  const handleSwapCompareLgas = () => {
    const nextA = effectiveCompareLgaId;
    const nextB = selectedLgaId;
    onSelectLga(nextA || null);
    setCompareLgaId(nextB || null);
  };

  const handleLgaPolygonInteract = (lgaId: string) => {
    if (!isCompareMode) {
      onSelectLga(selectedLgaId === lgaId ? null : lgaId);
      return;
    }
    if (selectedLgaId === lgaId) {
      onSelectLga(null);
      return;
    }
    if (effectiveCompareLgaId === lgaId) {
      setCompareLgaId(null);
      return;
    }
    if (!selectedLgaId) {
      onSelectLga(lgaId);
      return;
    }
    setCompareLgaId(lgaId);
  };

  const comparisonMatrix = useMemo(() => {
    if (!isCompareMode || !selectedLgaObj || !compareLgaObj) return null;
    return buildLgaComparisonMatrix({
      lgaA: selectedLgaObj,
      lgaB: compareLgaObj,
      lgaMetrics,
      pillars,
      metricView,
      currentUser,
    });
  }, [isCompareMode, selectedLgaObj, compareLgaObj, lgaMetrics, pillars, metricView, currentUser]);

  const compareShapeA = useMemo(
    () => (isCompareMode && selectedLgaId ? gisMap.lgaShapes.find((s) => s.lgaId === selectedLgaId) || null : null),
    [isCompareMode, selectedLgaId, gisMap.lgaShapes]
  );

  const compareShapeB = useMemo(
    () =>
      isCompareMode && effectiveCompareLgaId
        ? gisMap.lgaShapes.find((s) => s.lgaId === effectiveCompareLgaId) || null
        : null,
    [isCompareMode, effectiveCompareLgaId, gisMap.lgaShapes]
  );

  const inspectedLga: LGA | null = hoveredLga || selectedLgaObj;
  const isLockedSelection = Boolean(selectedLgaObj && (!hoveredLga || hoveredLga.id === selectedLgaObj.id));

  const inspectedStats: LgaAggregate = useMemo(() => {
    if (inspectedLga) {
      return (
        lgaMetrics.get(inspectedLga.id) || {
          totalBeneficiaries: 0,
          maleBeneficiaries: 0,
          femaleBeneficiaries: 0,
          youthBeneficiaries: 0,
          totalBudget: 0,
          publishedCount: 0,
          pendingCount: 0,
          publishedActivities: [],
        }
      );
    }
    return stateAggregate;
  }, [inspectedLga, lgaMetrics, stateAggregate]);

  const canSeePendingInInspector = useMemo(() => {
    if (inspectedLga) {
      return canViewPendingForLga(currentUser, inspectedLga.id);
    }
    return Boolean(
      currentUser.isAuthenticated &&
        currentUser.isPrivileged &&
        currentUser.role === 'state_admin'
    );
  }, [currentUser, inspectedLga]);

  // Pillar or Senatorial Distribution mini-chart dataset for the Live Side Inspector
  const pillarChartData = useMemo(() => {
    const sourceActs = inspectedStats.publishedActivities;
    if (lockedPillar) {
      // When isolated to one pillar, chart shows breakdown across the 3 Senatorial Districts (statewide)
      // or top communities within the selected LGA
      if (inspectedLga) {
        const commMap = new Map<string, { beneficiaries: number; budgetM: number; projects: number }>();
        sourceActs.forEach((a) => {
          const key = (a.community || a.title || 'Community Site').trim();
          const cur = commMap.get(key) || { beneficiaries: 0, budgetM: 0, projects: 0 };
          cur.beneficiaries += a.beneficiariesTotal || 0;
          cur.budgetM += (a.budgetNgn || 0) / 1_000_000;
          cur.projects += 1;
          commMap.set(key, cur);
        });
        return Array.from(commMap.entries())
          .map(([commName, d]) => ({
            code: commName,
            name: commName.length > 18 ? `${commName.slice(0, 16)}…` : commName,
            fullName: commName,
            value:
              metricView === 'beneficiaries'
                ? d.beneficiaries
                : metricView === 'budget'
                ? Number(d.budgetM.toFixed(2))
                : d.projects,
            beneficiaries: d.beneficiaries,
            budgetM: Number(d.budgetM.toFixed(2)),
            projects: d.projects,
            color: lockedPillar.color || '#0E6B4D',
          }))
          .sort((a, b) => b.value - a.value)
          .slice(0, 6);
      }

      const distBuckets = [
        { code: 'Uyo', match: 'North-East', color: '#0E6B4D' },
        { code: 'Ikot Ekpene', match: 'North-West', color: '#0E7490' },
        { code: 'Eket', match: 'South', color: '#D97706' },
      ];
      return distBuckets.map((dist) => {
        const distActs = sourceActs.filter((a) => {
          const lga = getLgaById(a.lgaId);
          return lga?.senatorialDistrict.includes(dist.match);
        });
        const beneficiaries = distActs.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
        const budgetM = Number((distActs.reduce((s, a) => s + (a.budgetNgn || 0), 0) / 1_000_000).toFixed(2));
        const projects = distActs.length;
        return {
          code: dist.code,
          name: `${dist.code} District`,
          fullName: `${dist.code} Senatorial District`,
          value:
            metricView === 'beneficiaries'
              ? beneficiaries
              : metricView === 'budget'
              ? budgetM
              : projects,
          beneficiaries,
          budgetM,
          projects,
          color: dist.color,
        };
      });
    }

    return pillars
      .map((p) => {
        const matching = sourceActs.filter((a) => a.pillar === p.pillar_code);
        const beneficiaries = matching.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
        const budgetM = Number((matching.reduce((s, a) => s + (a.budgetNgn || 0), 0) / 1_000_000).toFixed(2));
        const projects = matching.length;
        const shortName =
          p.display_name.length > 18 ? `${p.display_name.slice(0, 16)}…` : p.display_name;

        return {
          code: p.pillar_code,
          name: shortName,
          fullName: p.display_name,
          value:
            metricView === 'beneficiaries'
              ? beneficiaries
              : metricView === 'budget'
              ? budgetM
              : projects,
          beneficiaries,
          budgetM,
          projects,
          color: PILLARS[p.pillar_code]?.color || '#0E6B4D',
        };
      })
      .sort((a, b) => b.value - a.value);
  }, [inspectedStats, pillars, metricView, lockedPillar, inspectedLga]);

  const hasChartValues = pillarChartData.some((d) => d.value > 0);

  // Top projects for quick inspection in the side drawer
  const topProjects = useMemo(() => {
    return [...inspectedStats.publishedActivities]
      .sort((a, b) => (b.beneficiariesTotal || 0) - (a.beneficiariesTotal || 0))
      .slice(0, 3);
  }, [inspectedStats]);

  // Precomputed summary snapshot for the floating Framer Motion geospatial hover tooltip
  const hoveredTooltipSummary = useMemo(() => {
    if (!hoveredLga) return null;
    const metrics = lgaMetrics.get(hoveredLga.id) || {
      totalBeneficiaries: 0,
      maleBeneficiaries: 0,
      femaleBeneficiaries: 0,
      youthBeneficiaries: 0,
      totalBudget: 0,
      publishedCount: 0,
      pendingCount: 0,
      publishedActivities: [],
    };

    const leadPillarCode = getLeadPillarCode(metrics.publishedActivities);

    const leadProject =
      metrics.publishedActivities.length > 0
        ? [...metrics.publishedActivities].sort(
            (a, b) => (b.beneficiariesTotal || 0) - (a.beneficiariesTotal || 0)
          )[0]
        : null;

    return {
      lga: hoveredLga,
      metrics,
      leadPillarCode,
      leadPillarName: leadPillarCode ? getPillarDisplayName(leadPillarCode) : null,
      leadPillarColor: leadPillarCode ? PILLARS[leadPillarCode]?.color || '#10b981' : '#94A3B8',
      leadProject,
      isSelected: selectedLgaId === hoveredLga.id,
      isCompareB: isCompareMode && effectiveCompareLgaId === hoveredLga.id,
      canSeePending: canViewPendingForLga(currentUser, hoveredLga.id),
    };
  }, [hoveredLga, lgaMetrics, getPillarDisplayName, selectedLgaId, isCompareMode, effectiveCompareLgaId, currentUser]);

  const matchesDistrictFilter = (lga: LGA) => {
    if (districtFilter === 'all') return true;
    if (districtFilter === 'uyo') return lga.senatorialDistrict.includes('North-East');
    if (districtFilter === 'ikot-ekpene') return lga.senatorialDistrict.includes('North-West');
    if (districtFilter === 'eket') return lga.senatorialDistrict.includes('South');
    return true;
  };

  // Choropleth color interpolation
  const getLgaFillColor = (lga: LGA, isSelectedA: boolean, isSelectedB: boolean, isHovered: boolean) => {
    if (isSelectedA) return '#E59A1A';
    if (isSelectedB) return '#0E7490';
    if (isHovered) return '#10B981';

    if (!matchesDistrictFilter(lga)) return '#E3E6DF';

    const metrics = lgaMetrics.get(lga.id);
    if (!metrics || metrics.publishedCount === 0) return '#ECEEE8';

    const ratio =
      metricView === 'beneficiaries'
        ? metrics.totalBeneficiaries / maxMetrics.maxBen
        : metricView === 'budget'
        ? metrics.totalBudget / maxMetrics.maxBudget
        : metrics.publishedCount / maxMetrics.maxActs;

    if (ratio > 0.62) return '#093326';
    if (ratio > 0.28) return '#0E6B4D';
    return '#10B981';
  };

  const formatTileSubLabel = (metrics: LgaAggregate | undefined) => {
    if (!metrics || metrics.publishedCount === 0) return '0 published';
    if (metricView === 'beneficiaries') return `${metrics.totalBeneficiaries.toLocaleString()} ben.`;
    if (metricView === 'budget') return `₦${(metrics.totalBudget / 1_000_000).toFixed(1)}M`;
    return `${metrics.publishedCount} ${metrics.publishedCount === 1 ? 'proj.' : 'projs.'}`;
  };

  const formatBudgetLabel = (budgetNgn: number) => {
    if (budgetNgn <= 0) return '₦0.0M';
    if (budgetNgn >= 1_000_000) return `₦${(budgetNgn / 1_000_000).toFixed(1)}M`;
    return `₦${budgetNgn.toLocaleString()}`;
  };

  const genderTotal = inspectedStats.maleBeneficiaries + inspectedStats.femaleBeneficiaries;
  const malePct = genderTotal > 0 ? Math.round((inspectedStats.maleBeneficiaries / genderTotal) * 100) : 0;
  const femalePct = genderTotal > 0 ? 100 - malePct : 0;
  const youthPct =
    inspectedStats.totalBeneficiaries > 0
      ? Math.min(100, Math.round((inspectedStats.youthBeneficiaries / inspectedStats.totalBeneficiaries) * 100))
      : 0;

  const districtOptions = [
    { id: 'all', label: 'All 31 LGAs' },
    { id: 'uyo', label: 'Uyo (NE)' },
    { id: 'ikot-ekpene', label: 'Ikot Ekpene (NW)' },
    { id: 'eket', label: 'Eket (South)' },
  ];

  const metricOptions: { id: MetricView; label: string }[] = [
    { id: 'beneficiaries', label: 'Beneficiaries' },
    { id: 'activities', label: 'Published Activities' },
    { id: 'budget', label: 'Project Budget (₦)' },
  ];

  const legendMetricTitle =
    metricView === 'beneficiaries'
      ? 'Beneficiaries Scale:'
      : metricView === 'budget'
      ? 'Project Budget Scale:'
      : 'Published Activities Scale:';

  return (
    <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-sm overflow-hidden flex flex-col">
      {/* Map Control Bar */}
      <div className="p-3.5 sm:p-5 border-b border-[#ECEEE8] bg-[#FAF9F5]/85 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center bg-white p-1.5 rounded-xl border border-[#E59A1A]/70 shadow-xs shrink-0">
            <HcdLogo className="w-6 h-6 object-contain" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
              <span>
                {lockedPillar
                  ? `${lockedPillar.name} · 31-LGA Geospatial Map`
                  : 'Akwa Ibom State-Only GIS Intelligence Map'}
              </span>
              <span className="text-xs font-semibold text-emerald-900 bg-emerald-100/80 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                31 LGAs
              </span>
            </h3>
            <p className="text-xs text-slate-600 text-justified">
              {lockedPillar
                ? `Isolated strictly to ${lockedPillar.name} records across all 31 Akwa Ibom councils`
                : 'Verified Akwa Ibom administrative boundaries · Hover or click any LGA to inspect live HCD data'}
            </p>
          </div>
        </div>

        {/* Dynamic Controls: District Filter, Layer Switcher, Quick LGA Jump, Zoom */}
        <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto">
          {/* Senatorial District Segmented Filter */}
          <div
            role="tablist"
            aria-label="Filter map by senatorial district"
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-white border border-[#E3E6DF] p-1 rounded-xl text-[11px] sm:text-xs font-medium w-full sm:w-auto max-w-full"
          >
            {districtOptions.map((opt) => {
              const active = districtFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDistrictFilter(opt.id)}
                  className={`relative min-h-[36px] sm:min-h-0 flex items-center justify-center text-center px-2 sm:px-2.5 py-1.5 rounded-lg transition-colors whitespace-normal sm:whitespace-nowrap leading-tight cursor-pointer ${
                    active ? 'text-white font-semibold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mapDistrictActiveBg"
                      transition={{ duration: prefersReduced ? 0 : 0.25, ease: KINETIC_EASE }}
                      className="absolute inset-0 bg-[#0E6B4D] rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* 3-Layer Metric Switcher */}
          <div
            role="tablist"
            aria-label="Switch geospatial choropleth metric"
            className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-white border border-[#E3E6DF] p-1 rounded-xl text-[11px] sm:text-xs w-full sm:w-auto max-w-full"
          >
            {metricOptions.map((opt) => {
              const active = metricView === opt.id;
              return (
                <button
                  key={opt.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMetricView(opt.id)}
                  className={`relative min-h-[36px] sm:min-h-0 flex items-center justify-center text-center px-2 sm:px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-normal sm:whitespace-nowrap leading-tight cursor-pointer ${
                    active ? 'text-emerald-950 font-bold' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="mapMetricActiveBg"
                      transition={{ duration: prefersReduced ? 0 : 0.25, ease: KINETIC_EASE }}
                      className="absolute inset-0 bg-[#E59A1A]/25 border border-[#E59A1A]/60 rounded-lg"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick LGA Search-Jump Select */}
          <div className="relative flex-1 sm:flex-initial min-w-[155px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="Jump to Local Government Area"
              value={selectedLgaId || ''}
              onChange={(e) => {
                const nextId = e.target.value || null;
                if (nextId && nextId === compareLgaId) {
                  setCompareLgaId(null);
                }
                onSelectLga(nextId);
              }}
              className="w-full sm:w-auto text-xs pl-8 pr-7 py-2 rounded-xl border border-[#E3E6DF] bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D] cursor-pointer"
            >
              <option value="">{isCompareMode ? 'LGA A…' : 'Jump to LGA…'}</option>
              {sortedLgas.map((lga) => (
                <option key={lga.id} value={lga.id}>
                  {lga.name}
                </option>
              ))}
            </select>
          </div>

          {/* Side-by-Side Comparison Mode Toggle */}
          <button
            type="button"
            onClick={handleToggleCompareMode}
            aria-pressed={isCompareMode}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              isCompareMode
                ? 'bg-[#093326] text-white border-[#093326] shadow-xs'
                : 'bg-white text-slate-700 border-[#E3E6DF] hover:border-[#0E6B4D] hover:text-[#0E6B4D]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5 shrink-0" />
            <span>{isCompareMode ? 'Comparing 2 LGAs' : 'Compare LGAs'}</span>
          </button>

          {/* Zoom & Reset Controls */}
          <div className="flex items-center gap-1 bg-white border border-[#E3E6DF] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.min(Number((z + 0.2).toFixed(2)), 1.8))}
              title="Zoom In"
              aria-label="Zoom In Map"
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomLevel((z) => Math.max(Number((z - 0.2).toFixed(2)), 0.8))}
              title="Zoom Out"
              aria-label="Zoom Out Map"
              className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            {(selectedLgaId || effectiveCompareLgaId || isCompareMode || zoomLevel !== 1 || districtFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onSelectLga(null);
                  setCompareLgaId(null);
                  setIsCompareMode(false);
                  setZoomLevel(1);
                  setDistrictFilter('all');
                }}
                title="Reset Map View"
                className="flex items-center gap-1 px-2.5 py-1.5 bg-amber-50 text-amber-950 hover:bg-amber-100 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Two-Column Geospatial Workbench: Interactive Map First (7 cols) + Live Side Inspector (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* LEFT COLUMN: Interactive 31-LGA State-Only Geographic Vector Canvas */}
        <div
          ref={mapCanvasRef}
          className={`order-1 lg:col-span-7 relative bg-gradient-to-b from-[#F5F7F4] via-[#FAFAF7] to-[#EFF5F1] p-3 sm:p-5 min-h-[340px] sm:min-h-[540px] flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-[#ECEEE8] ${
            zoomLevel > 1 ? 'overflow-auto touch-pan-x touch-pan-y' : 'overflow-hidden'
          }`}
        >
          {/* Cartographic Coordinate Grid with Scroll Parallax */}
          <motion.div
            aria-hidden="true"
            style={prefersReduced ? undefined : { y: gridParallaxY, willChange: 'transform' }}
            className="absolute -inset-y-8 inset-x-0 pointer-events-none opacity-45"
          >
            <svg className="w-full h-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <pattern id="aks-grid-pattern" width="36" height="36" patternUnits="userSpaceOnUse">
                  <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#DCE3DD" strokeWidth="0.7" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#aks-grid-pattern)" />
            </svg>
          </motion.div>

          {/* Subtle Parallax Cartographic Compass Rose Accent */}
          <motion.svg
            aria-hidden="true"
            style={
              prefersReduced
                ? undefined
                : { y: compassParallaxY, rotate: compassRotate, willChange: 'transform' }
            }
            className="no-print pointer-events-none absolute -right-10 -bottom-10 w-44 h-44 text-[#0E6B4D]/12"
            viewBox="0 0 200 200"
            fill="none"
          >
            <circle cx="100" cy="100" r="88" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
            <circle cx="100" cy="100" r="56" stroke="currentColor" strokeWidth="0.8" />
            <path d="M 100 12 V 188 M 12 100 H 188" stroke="currentColor" strokeWidth="0.7" />
          </motion.svg>

          {/* Status Hint Bar Above Map Canvas */}
          <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-[11px] font-medium text-slate-700 bg-white/95 backdrop-blur-sm border border-[#E3E6DF] rounded-lg px-3 py-1.5 shadow-xs max-w-full min-w-0">
              <Compass className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
              <span className="truncate sm:whitespace-normal">
                {isCompareMode
                  ? selectedLgaObj && compareLgaObj
                    ? `Comparing A (${selectedLgaObj.name}) vs B (${compareLgaObj.name}) — click any council to update Slot B`
                    : selectedLgaObj
                    ? `Slot A locked (${selectedLgaObj.name}) — click a second LGA on the map to assign Slot B`
                    : 'Compare Mode · Click two Akwa Ibom councils on the map to compare metrics side by side'
                  : selectedLgaObj
                  ? `Selected: ${selectedLgaObj.name} LGA (${selectedLgaObj.senatorialDistrict}) — click again to reset`
                  : 'Akwa Ibom State-Only Map · Hover or click any of the 31 LGAs to inspect'}
              </span>
            </div>

            {zoomLevel !== 1 && (
              <span className="text-[11px] font-mono tabular-nums font-semibold text-[#093326] bg-white/95 border border-[#E3E6DF] rounded-lg px-2.5 py-1 shadow-xs">
                {Math.round(zoomLevel * 100)}%
              </span>
            )}
          </div>

          {/* Zoomable State-Only Verified GIS Map */}
          <motion.div
            animate={{ scale: zoomLevel }}
            transition={{ duration: prefersReduced ? 0 : 0.28, ease: KINETIC_EASE }}
            className="relative w-full max-w-[640px] origin-center"
          >
            <svg
              viewBox={`0 0 ${gisMap.width} ${gisMap.height}`}
              className="w-full h-auto select-none drop-shadow-xs"
              style={{ maxHeight: '590px' }}
              role="img"
              aria-label="Interactive state-only geographic boundary map of Akwa Ibom State and its 31 Local Government Areas"
            >
              <defs>
                <filter id="aks-state-shadow" x="-6%" y="-6%" width="112%" height="112%">
                  <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#093326" floodOpacity="0.14" />
                </filter>
              </defs>

              {/* Atlantic Ocean / Bight of Bonny Coastal Shelf Strictly South of State Coastline */}
              <path
                d={gisMap.coastalShelfPath}
                fill="#E2F1F8"
                stroke="#BAE6FD"
                strokeWidth="1.2"
              />

              {/* Subtle Geographic Graticule (0.25° Grid within Akwa Ibom Extent) */}
              <path
                d={gisMap.graticulePath}
                fill="none"
                stroke="#CBD5CE"
                strokeWidth="0.65"
                strokeDasharray="3 5"
                opacity={0.75}
              />

              {/* Coordinate Edge Ticks */}
              {gisMap.graticuleTicks.map((tick, idx) => (
                <text
                  key={`${tick.axis}-${idx}`}
                  x={tick.x}
                  y={tick.y}
                  textAnchor={tick.axis === 'lng' ? 'middle' : 'start'}
                  dominantBaseline="middle"
                  className="text-[9px] font-mono fill-slate-400 pointer-events-none"
                >
                  {tick.label}
                </text>
              ))}

              {/* Official Akwa Ibom State Base Shadow Layer */}
              <path
                d={gisMap.statePath}
                fill="#FAF9F5"
                filter="url(#aks-state-shadow)"
              />

              {/* 31 Verified Akwa Ibom LGA Boundary Polygons (State-Only Interactive Layer) */}
              {gisMap.lgaShapes.map((shape) => {
                const lga = getLgaById(shape.lgaId);
                if (!lga) return null;

                const isSelectedA = selectedLgaId === lga.id;
                const isSelectedB = isCompareMode && effectiveCompareLgaId === lga.id;
                const isSelected = isSelectedA || isSelectedB;
                const isHovered = hoveredLga?.id === lga.id;
                const isInActiveDistrict = matchesDistrictFilter(lga);
                const fillColor = getLgaFillColor(lga, isSelectedA, isSelectedB, isHovered);
                const metrics = lgaMetrics.get(lga.id);
                const hasProjects = (metrics?.publishedCount || 0) > 0;
                const isDarkFill =
                  fillColor === '#093326' || fillColor === '#0E6B4D' || fillColor === '#0E7490';
                const labelHalo = isDarkFill
                  ? 'rgba(9, 51, 38, 0.72)'
                  : 'rgba(255, 255, 255, 0.9)';

                return (
                  <g
                    key={lga.id}
                    tabIndex={0}
                    role="button"
                    data-lga-id={lga.id}
                    aria-label={`${lga.name} LGA, ${lga.senatorialDistrict} — ${formatTileSubLabel(metrics)}`}
                    aria-pressed={isSelected}
                    onClick={() => handleLgaPolygonInteract(lga.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleLgaPolygonInteract(lga.id);
                      }
                    }}
                    onMouseEnter={(e) => {
                      setHoveredLga(lga);
                      setHoveredTarget('territory');
                      updateTooltipAnchor(e.clientX, e.clientY);
                    }}
                    onMouseMove={(e) => {
                      updateTooltipAnchor(e.clientX, e.clientY);
                    }}
                    onMouseLeave={() => {
                      setHoveredLga(null);
                      setHoveredTarget('territory');
                    }}
                    onFocus={(e) => {
                      setHoveredLga(lga);
                      setHoveredTarget('territory');
                      anchorTooltipToElement(e.currentTarget);
                    }}
                    onBlur={() => {
                      setHoveredLga(null);
                      setHoveredTarget('territory');
                    }}
                    className="cursor-pointer outline-none"
                  >
                    <path
                      d={shape.path}
                      fill={fillColor}
                      fillOpacity={isInActiveDistrict || isSelected || isHovered ? 1 : 0.55}
                      stroke={isSelectedB ? '#083344' : isSelectedA ? '#093326' : isHovered ? '#093326' : '#FFFFFF'}
                      strokeWidth={isSelected ? 2.6 : isHovered ? 2.2 : 1.15}
                      strokeLinejoin="round"
                      style={{
                        transition: 'fill 240ms ease, fill-opacity 200ms ease, stroke 160ms ease',
                      }}
                    />

                    {/* Verified Geo-located Activity Micro-Markers Inside LGA */}
                    {projectedActivityPins
                      .filter((pin) => pin.lgaId === lga.id)
                      .map((pin) => (
                        <circle
                          key={pin.id}
                          cx={pin.x}
                          cy={pin.y}
                          r={2.5}
                          fill="#E59A1A"
                          stroke="#093326"
                          strokeWidth={0.9}
                          className="pointer-events-none"
                        />
                      ))}

                    {/* Live Activity Investment Beacon on Councils with Published Reports */}
                    {hasProjects && (
                      <g
                        onMouseEnter={(e) => {
                          e.stopPropagation();
                          setHoveredLga(lga);
                          setHoveredTarget('beacon');
                          updateTooltipAnchor(e.clientX, e.clientY);
                        }}
                        onMouseLeave={() => setHoveredTarget('territory')}
                      >
                        {(isSelected || isHovered || (metrics?.publishedCount || 0) >= 2) && (
                          <circle
                            cx={shape.labelX}
                            cy={shape.labelY - (shape.labelLines.length > 1 ? 14 : 11)}
                            r={isHovered ? 5 : 4}
                            fill="none"
                            stroke={isSelected ? '#093326' : '#D95D39'}
                            strokeWidth="1.2"
                            className="map-beacon-pulse"
                          />
                        )}
                        <circle
                          cx={shape.labelX}
                          cy={shape.labelY - (shape.labelLines.length > 1 ? 14 : 11)}
                          r={
                            isHovered
                              ? 3.8
                              : metrics && metrics.publishedCount > 1
                              ? 3.2
                              : 2.5
                          }
                          fill={isSelected ? '#093326' : '#D95D39'}
                          stroke="#FFFFFF"
                          strokeWidth="1"
                        />
                      </g>
                    )}

                    {/* Interior LGA Name Label (with crisp cartographic halo) */}
                    <text
                      x={shape.labelX}
                      y={shape.labelY}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      style={{
                        fontSize: `${shape.fontSize}px`,
                        paintOrder: 'stroke',
                        stroke: labelHalo,
                        strokeWidth: 2.4,
                        strokeLinejoin: 'round',
                      }}
                      className={`font-bold pointer-events-none transition-colors ${
                        isSelectedA
                          ? 'fill-slate-950 font-extrabold'
                          : isSelectedB
                          ? 'fill-white font-extrabold'
                          : isHovered
                          ? 'fill-slate-950 font-extrabold'
                          : isDarkFill
                          ? 'fill-white'
                          : isInActiveDistrict
                          ? 'fill-slate-800'
                          : 'fill-slate-500'
                      }`}
                    >
                      {shape.labelLines.length === 1 ? (
                        <tspan x={shape.labelX} dy="0">
                          {shape.labelLines[0]}
                        </tspan>
                      ) : (
                        <>
                          <tspan x={shape.labelX} dy="-0.35em">
                            {shape.labelLines[0]}
                          </tspan>
                          <tspan x={shape.labelX} dy="1.08em">
                            {shape.labelLines[1]}
                          </tspan>
                        </>
                      )}
                    </text>

                    {/* Show Compact Metric Count Inside Polygons When Zoomed In */}
                    {zoomLevel >= 1.2 && (
                      <text
                        x={shape.labelX}
                        y={shape.labelY + (shape.labelLines.length > 1 ? 13 : 10)}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        style={{
                          fontSize: '7px',
                          paintOrder: 'stroke',
                          stroke: labelHalo,
                          strokeWidth: 2,
                        }}
                        className={`font-mono tabular-nums pointer-events-none ${
                          isSelected
                            ? 'fill-slate-900 font-bold'
                            : isDarkFill
                            ? 'fill-emerald-100'
                            : 'fill-slate-600'
                        }`}
                      >
                        {formatTileSubLabel(metrics)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Side-by-Side Comparison Centroid Link & Slot Badges (A vs B) */}
              {isCompareMode && (
                <g className="pointer-events-none">
                  {compareShapeA && compareShapeB && (
                    <line
                      x1={compareShapeA.centroidX}
                      y1={compareShapeA.centroidY}
                      x2={compareShapeB.centroidX}
                      y2={compareShapeB.centroidY}
                      stroke="#093326"
                      strokeOpacity={0.55}
                      strokeWidth={1.6}
                      strokeDasharray="4 4"
                    />
                  )}
                  {compareShapeA && (
                    <g transform={`translate(${compareShapeA.centroidX}, ${compareShapeA.centroidY - 18})`}>
                      <circle r="9.5" fill="#E59A1A" stroke="#093326" strokeWidth="1.6" />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="text-[9.5px] font-extrabold fill-[#093326]"
                      >
                        A
                      </text>
                    </g>
                  )}
                  {compareShapeB && (
                    <g transform={`translate(${compareShapeB.centroidX}, ${compareShapeB.centroidY - 18})`}>
                      <circle r="9.5" fill="#0E7490" stroke="#FFFFFF" strokeWidth="1.6" />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        className="text-[9.5px] font-extrabold fill-white"
                      >
                        B
                      </text>
                    </g>
                  )}
                </g>
              )}

              {/* Prominent Official Akwa Ibom State Outer Boundary Overlay */}
              <path
                d={gisMap.statePath}
                fill="none"
                stroke="#093326"
                strokeOpacity={0.14}
                strokeWidth={7}
                strokeLinejoin="round"
                className="pointer-events-none"
              />
              <path
                d={gisMap.statePath}
                fill="none"
                stroke="#093326"
                strokeWidth={2.2}
                strokeLinejoin="round"
                className="pointer-events-none"
              />

              {/* Subtle North Compass Arrow Inside Canvas Top-Right */}
              <g transform={`translate(${gisMap.width - 54}, 40)`} className="pointer-events-none">
                <circle cx="0" cy="0" r="16" fill="#FFFFFF" fillOpacity={0.9} stroke="#E3E6DF" strokeWidth="1" />
                <path d="M 0 -10 L 4 4 L 0 1 L -4 4 Z" fill="#093326" />
                <text x="0" y="-12.5" textAnchor="middle" className="text-[7px] font-bold fill-[#093326]">
                  N
                </text>
              </g>
            </svg>
          </motion.div>

          {/* Atlantic Coastline Marker */}
          <div className="relative z-10 mt-1.5 w-full px-3 text-center text-[9px] sm:text-[10px] tracking-[0.1em] sm:tracking-[0.18em] uppercase font-semibold text-sky-900/70 pointer-events-none">
            Atlantic Ocean · Bight of Bonny Maritime Boundary · State-Only Scope
          </div>

          {/* Framer Motion Floating Interactive Geospatial Hover Tooltip (Mandatory Complete Stats) */}
          <AnimatePresence>
            {hoveredTooltipSummary && (
              <motion.div
                key="geospatial-floating-tooltip"
                role="tooltip"
                aria-live="polite"
                style={{
                  left: 0,
                  top: 0,
                  x: smoothTooltipX,
                  y: smoothTooltipY,
                  willChange: 'transform, opacity',
                }}
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                animate={prefersReduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                transition={{
                  opacity: { duration: 0.14, ease: KINETIC_EASE },
                  scale: { type: 'spring', stiffness: 420, damping: 28 },
                }}
                className="no-print hidden sm:block pointer-events-none absolute z-30"
              >
                <div
                  style={{
                    transform: `translate(${tooltipFlip.flipX ? 'calc(-100% - 16px)' : '16px'}, ${
                      tooltipFlip.flipY ? '16px' : 'calc(-100% - 14px)'
                    })`,
                    transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className="w-[300px] rounded-xl bg-[#093326]/96 backdrop-blur-md border border-[#E59A1A]/50 text-white shadow-2xl shadow-[#093326]/45 overflow-hidden"
                >
                  {/* Crest Gold Accent Hairline */}
                  <div className="h-[2.5px] w-full bg-gradient-to-r from-[#E59A1A] via-amber-300 to-emerald-400" />

                  <div className="p-3.5 space-y-2.5">
                    {/* Tooltip Header: LGA Name + Senatorial District */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39] shrink-0" />
                          <span className="truncate">
                            {hoveredTarget === 'beacon'
                              ? `Investment Beacon · ${hoveredTooltipSummary.metrics.publishedCount} Published`
                              : hoveredTooltipSummary.lga.senatorialDistrict}
                          </span>
                        </div>
                        <div className="font-display text-base font-bold text-white leading-tight mt-0.5 truncate">
                          {hoveredTooltipSummary.lga.name} LGA
                        </div>
                        <div className="text-[11px] text-emerald-200/80 flex items-center gap-1.5 mt-0.5">
                          <span className="truncate">HQ: {hoveredTooltipSummary.lga.headquarters}</span>
                          <span aria-hidden="true" className="text-white/30">·</span>
                          <span className="font-mono text-[10px] shrink-0">
                            {hoveredTooltipSummary.lga.centerCoordinates.lat.toFixed(2)}°N,{' '}
                            {hoveredTooltipSummary.lga.centerCoordinates.lng.toFixed(2)}°E
                          </span>
                        </div>
                      </div>

                      {(hoveredTooltipSummary.isSelected || hoveredTooltipSummary.isCompareB) && (
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                            hoveredTooltipSummary.isCompareB
                              ? 'text-white bg-[#0E7490]'
                              : 'text-[#093326] bg-[#E59A1A]'
                          }`}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          {isCompareMode
                            ? hoveredTooltipSummary.isCompareB
                              ? 'Slot B'
                              : 'Slot A'
                            : 'Selected'}
                        </span>
                      )}
                    </div>

                    {/* Top Quantitative Metrics: Published Activities, Total Beneficiaries, Budget */}
                    <div className="grid grid-cols-3 gap-1.5 pt-1.5 border-t border-white/12">
                      <div
                        className={`rounded-lg px-2 py-1.5 border ${
                          metricView === 'activities'
                            ? 'bg-[#E59A1A]/16 border-[#E59A1A]/45'
                            : 'bg-white/6 border-white/10'
                        }`}
                      >
                        <span className="text-[9.5px] text-emerald-200/80 block">Published</span>
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${
                            metricView === 'activities' ? 'text-[#FDE68A]' : 'text-white'
                          }`}
                        >
                          {hoveredTooltipSummary.metrics.publishedCount}
                        </span>
                      </div>

                      <div
                        className={`rounded-lg px-2 py-1.5 border ${
                          metricView === 'beneficiaries'
                            ? 'bg-[#E59A1A]/16 border-[#E59A1A]/45'
                            : 'bg-white/6 border-white/10'
                        }`}
                      >
                        <span className="text-[9.5px] text-emerald-200/80 block">Beneficiaries</span>
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${
                            metricView === 'beneficiaries' ? 'text-[#FDE68A]' : 'text-white'
                          }`}
                        >
                          {hoveredTooltipSummary.metrics.totalBeneficiaries.toLocaleString()}
                        </span>
                      </div>

                      <div
                        className={`rounded-lg px-2 py-1.5 border ${
                          metricView === 'budget'
                            ? 'bg-[#E59A1A]/16 border-[#E59A1A]/45'
                            : 'bg-white/6 border-white/10'
                        }`}
                      >
                        <span className="text-[9.5px] text-emerald-200/80 block">Budget</span>
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${
                            metricView === 'budget' ? 'text-[#FDE68A]' : 'text-white'
                          }`}
                        >
                          {formatBudgetLabel(hoveredTooltipSummary.metrics.totalBudget)}
                        </span>
                      </div>
                    </div>

                    {/* Mandatory Demographic Breakdown: Male / Female / Youth Beneficiaries */}
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] bg-white/5 rounded-lg px-2.5 py-1.5 border border-white/10">
                      <div>
                        <span className="text-emerald-200/75 block">Male</span>
                        <span className="font-mono tabular-nums font-bold text-white">
                          {hoveredTooltipSummary.metrics.maleBeneficiaries.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-emerald-200/75 block">Female</span>
                        <span className="font-mono tabular-nums font-bold text-white">
                          {hoveredTooltipSummary.metrics.femaleBeneficiaries.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-emerald-200/75 block">Youth</span>
                        <span className="font-mono tabular-nums font-bold text-[#FDE68A]">
                          {hoveredTooltipSummary.metrics.youthBeneficiaries.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Leading HCD Pillar or Target Achievement + Authorized-Only Pending Count */}
                    <div className="pt-1 border-t border-white/12 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-emerald-100">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: lockedPillar
                              ? lockedPillar.color || '#10b981'
                              : hoveredTooltipSummary.leadPillarColor,
                          }}
                        />
                        <span className="truncate">
                          {lockedPillar
                            ? `Pillar Scope: ${lockedPillar.name}`
                            : hoveredTooltipSummary.leadPillarName
                            ? `Leading Pillar: ${hoveredTooltipSummary.leadPillarName}`
                            : 'Leading Pillar: None (0 published activities)'}
                        </span>
                      </div>

                      {lgaAchievementRates &&
                        lgaAchievementRates.has(hoveredTooltipSummary.lga.id) &&
                        lgaAchievementRates.get(hoveredTooltipSummary.lga.id) !== null && (
                          <div className="text-[10px] font-mono tabular-nums text-emerald-200">
                            Target Achievement Rate:{' '}
                            {lgaAchievementRates.get(hoveredTooltipSummary.lga.id)}%
                          </div>
                        )}

                      {hoveredTooltipSummary.leadProject && (
                        <p className="text-[10.5px] text-white/85 line-clamp-1">
                          {hoveredTooltipSummary.leadProject.title}
                        </p>
                      )}

                      {hoveredTooltipSummary.canSeePending && (
                        <div className="text-[10px] font-mono tabular-nums text-amber-200/95">
                          Pending Review (Authorized): {hoveredTooltipSummary.metrics.pendingCount}
                        </div>
                      )}
                    </div>

                    {/* Subtle Footer Cue */}
                    <div className="flex items-center justify-between text-[10px] text-emerald-300/80 pt-0.5">
                      <span>
                        {isCompareMode
                          ? hoveredTooltipSummary.isSelected
                            ? 'Click again to clear Slot A'
                            : hoveredTooltipSummary.isCompareB
                            ? 'Click again to clear Slot B'
                            : !selectedLgaId
                            ? 'Click LGA to assign Comparison Slot A'
                            : 'Click LGA to assign Comparison Slot B'
                          : hoveredTooltipSummary.isSelected
                          ? 'Click LGA again to return to 31-LGA view'
                          : 'Click LGA to lock Side Inspector'}
                      </span>
                      <ArrowUpRight className="w-3 h-3 text-[#F59E0B]" />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* RIGHT COLUMN: Live Side Inspector & Side-by-Side Comparison Matrix */}
        <div className="order-2 lg:col-span-5 bg-white p-4 sm:p-6 flex flex-col justify-between">
          {isCompareMode ? (
            <motion.div
              key="compare-matrix-inspector"
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: KINETIC_EASE }}
              className="space-y-4 flex-1 flex flex-col"
            >
              {/* Comparison Header */}
              <div className="flex flex-wrap items-start justify-between gap-2.5 pb-3.5 border-b border-[#ECEEE8]">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="font-semibold text-[#0E6B4D]">Side-by-Side Comparison</span>
                    <span aria-hidden="true">·</span>
                    <span>Executive Matrix</span>
                  </div>
                  <h4 className="font-display text-xl sm:text-2xl font-bold text-slate-950 tracking-tight leading-tight">
                    LGA Impact Comparison
                  </h4>
                  <p className="text-xs text-slate-600 text-justified">
                    Evaluate verified beneficiaries, capital reach, and pillar focus across two councils simultaneously.
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleCompareMode}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-[#FAF9F5] hover:bg-slate-100 border border-[#E3E6DF] rounded-lg transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Exit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileInspectorExpanded((prev) => !prev)}
                    aria-expanded={mobileInspectorExpanded}
                    className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-[#FAF9F5] border border-[#E3E6DF] rounded-lg cursor-pointer"
                  >
                    <span>{mobileInspectorExpanded ? 'Collapse' : 'Details'}</span>
                    {mobileInspectorExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* Dual LGA Picker Controls (Always Visible) */}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2 bg-[#FAF9F5] p-2.5 rounded-xl border border-[#ECEEE8]">
                <label className="block min-w-0">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 mb-1">
                    <span className="w-2 h-2 rounded-full bg-[#E59A1A] border border-[#093326] shrink-0" />
                    <span className="truncate">LGA A</span>
                  </span>
                  <select
                    aria-label="Select first Local Government Area (Slot A)"
                    value={selectedLgaId || ''}
                    onChange={(e) => {
                      const nextA = e.target.value || null;
                      if (nextA && nextA === compareLgaId) {
                        setCompareLgaId(null);
                      }
                      onSelectLga(nextA);
                    }}
                    className="w-full text-xs px-2.5 py-2 rounded-lg border border-[#E3E6DF] bg-white font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#E59A1A] cursor-pointer"
                  >
                    <option value="">Choose LGA A…</option>
                    {sortedLgas.map((lga) => (
                      <option
                        key={lga.id}
                        value={lga.id}
                        disabled={lga.id === effectiveCompareLgaId}
                      >
                        {lga.name}
                      </option>
                    ))}
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handleSwapCompareLgas}
                  disabled={!selectedLgaId && !effectiveCompareLgaId}
                  title="Swap LGA A and LGA B"
                  aria-label="Swap LGA A and LGA B"
                  className="min-h-[34px] px-2.5 py-2 rounded-lg border border-[#E3E6DF] bg-white hover:bg-emerald-50 text-slate-700 hover:text-[#0E6B4D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center self-center min-[420px]:self-end"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                </button>

                <label className="block min-w-0">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 mb-1">
                    <span className="w-2 h-2 rounded-full bg-[#0E7490] shrink-0" />
                    <span className="truncate">LGA B</span>
                  </span>
                  <select
                    aria-label="Select second Local Government Area (Slot B)"
                    value={effectiveCompareLgaId || ''}
                    onChange={(e) => setCompareLgaId(e.target.value || null)}
                    className="w-full text-xs px-2.5 py-2 rounded-lg border border-[#E3E6DF] bg-white font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490] cursor-pointer"
                  >
                    <option value="">Choose LGA B…</option>
                    {sortedLgas.map((lga) => (
                      <option
                        key={lga.id}
                        value={lga.id}
                        disabled={lga.id === selectedLgaId}
                      >
                        {lga.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Comparison Content Body */}
              <div className={`${mobileInspectorExpanded ? 'flex' : 'hidden lg:flex'} flex-col space-y-4 flex-1`}>
                {!comparisonMatrix ? (
                  <div className="flex-1 min-h-[220px] rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5]/65 p-5 flex flex-col items-center justify-center text-center space-y-2.5">
                    <Columns2 className="w-6 h-6 text-[#0E6B4D]" />
                    <div className="space-y-1 max-w-xs">
                      <p className="text-xs font-bold text-slate-900">
                        {selectedLgaObj
                          ? `LGA A locked: ${selectedLgaObj.name} LGA`
                          : compareLgaObj
                          ? `LGA B locked: ${compareLgaObj.name} LGA`
                          : 'Select two councils to compare'}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        {selectedLgaObj
                          ? 'Click a second council on the 31-LGA map or choose LGA B above to generate the head-to-head comparison matrix.'
                          : 'Click any two LGAs on the Akwa Ibom map or use the Slot A and Slot B selectors above.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  (() => {
                    const { sideA, sideB, deltas, pillarRows } = comparisonMatrix;
                    const combinedBen =
                      sideA.aggregate.totalBeneficiaries + sideB.aggregate.totalBeneficiaries;
                    const shareAPct =
                      combinedBen > 0
                        ? Math.round((sideA.aggregate.totalBeneficiaries / combinedBen) * 100)
                        : 50;
                    const shareBPct = combinedBen > 0 ? 100 - shareAPct : 50;

                    const formatSignedCount = (val: number) =>
                      val > 0
                        ? `+${val.toLocaleString()}`
                        : val < 0
                        ? `−${Math.abs(val).toLocaleString()}`
                        : '0';

                    const formatSignedBudget = (val: number) => {
                      if (val === 0) return '₦0';
                      const prefix = val > 0 ? '+' : '−';
                      return `${prefix}${formatBudgetLabel(Math.abs(val))}`;
                    };

                    const hasComparisonChartData = pillarRows.some(
                      (r) => r.valueA > 0 || r.valueB > 0
                    );

                    const matrixRows: Array<{
                      label: string;
                      deltaText: string;
                      valA: string;
                      valB: string;
                      winner: 'a' | 'b' | 'tie';
                    }> = [
                      {
                        label: 'Total Beneficiaries',
                        deltaText: `Gap: ${formatSignedCount(deltas.beneficiariesTotal)}`,
                        valA: sideA.aggregate.totalBeneficiaries.toLocaleString(),
                        valB: sideB.aggregate.totalBeneficiaries.toLocaleString(),
                        winner:
                          deltas.beneficiariesTotal > 0
                            ? 'a'
                            : deltas.beneficiariesTotal < 0
                            ? 'b'
                            : 'tie',
                      },
                      {
                        label: 'Male Reach',
                        deltaText: `Gap: ${formatSignedCount(deltas.beneficiariesMale)}`,
                        valA:
                          sideA.maleSharePct !== null
                            ? `${sideA.aggregate.maleBeneficiaries.toLocaleString()} (${sideA.maleSharePct}%)`
                            : '0',
                        valB:
                          sideB.maleSharePct !== null
                            ? `${sideB.aggregate.maleBeneficiaries.toLocaleString()} (${sideB.maleSharePct}%)`
                            : '0',
                        winner:
                          deltas.beneficiariesMale > 0
                            ? 'a'
                            : deltas.beneficiariesMale < 0
                            ? 'b'
                            : 'tie',
                      },
                      {
                        label: 'Female Reach',
                        deltaText: `Gap: ${formatSignedCount(deltas.beneficiariesFemale)}`,
                        valA:
                          sideA.femaleSharePct !== null
                            ? `${sideA.aggregate.femaleBeneficiaries.toLocaleString()} (${sideA.femaleSharePct}%)`
                            : '0',
                        valB:
                          sideB.femaleSharePct !== null
                            ? `${sideB.aggregate.femaleBeneficiaries.toLocaleString()} (${sideB.femaleSharePct}%)`
                            : '0',
                        winner:
                          deltas.beneficiariesFemale > 0
                            ? 'a'
                            : deltas.beneficiariesFemale < 0
                            ? 'b'
                            : 'tie',
                      },
                      {
                        label: 'Youth Reach',
                        deltaText: `Gap: ${formatSignedCount(deltas.youthBeneficiaries)}`,
                        valA:
                          sideA.youthSharePct !== null
                            ? `${sideA.aggregate.youthBeneficiaries.toLocaleString()} (${sideA.youthSharePct}%)`
                            : '0',
                        valB:
                          sideB.youthSharePct !== null
                            ? `${sideB.aggregate.youthBeneficiaries.toLocaleString()} (${sideB.youthSharePct}%)`
                            : '0',
                        winner:
                          deltas.youthBeneficiaries > 0
                            ? 'a'
                            : deltas.youthBeneficiaries < 0
                            ? 'b'
                            : 'tie',
                      },
                      {
                        label: 'Published Activities',
                        deltaText: `Gap: ${formatSignedCount(deltas.publishedCount)}`,
                        valA: String(sideA.aggregate.publishedCount),
                        valB: String(sideB.aggregate.publishedCount),
                        winner:
                          deltas.publishedCount > 0
                            ? 'a'
                            : deltas.publishedCount < 0
                            ? 'b'
                            : 'tie',
                      },
                      {
                        label: 'Reported Budget',
                        deltaText: `Gap: ${formatSignedBudget(deltas.totalBudget)}`,
                        valA: formatBudgetLabel(sideA.aggregate.totalBudget),
                        valB: formatBudgetLabel(sideB.aggregate.totalBudget),
                        winner:
                          deltas.totalBudget > 0 ? 'a' : deltas.totalBudget < 0 ? 'b' : 'tie',
                      },
                      {
                        label: 'Avg. Reach / Activity',
                        deltaText: 'Per published report',
                        valA:
                          sideA.avgBeneficiariesPerActivity !== null
                            ? sideA.avgBeneficiariesPerActivity.toLocaleString()
                            : 'N/A (0 pub.)',
                        valB:
                          sideB.avgBeneficiariesPerActivity !== null
                            ? sideB.avgBeneficiariesPerActivity.toLocaleString()
                            : 'N/A (0 pub.)',
                        winner:
                          sideA.avgBeneficiariesPerActivity !== null &&
                          sideB.avgBeneficiariesPerActivity !== null
                            ? sideA.avgBeneficiariesPerActivity > sideB.avgBeneficiariesPerActivity
                              ? 'a'
                              : sideA.avgBeneficiariesPerActivity < sideB.avgBeneficiariesPerActivity
                              ? 'b'
                              : 'tie'
                            : 'tie',
                      },
                      {
                        label: 'Leading HCD Pillar',
                        deltaText: 'Highest reach focus',
                        valA: sideA.leadPillarCode
                          ? getPillarDisplayName(sideA.leadPillarCode)
                          : 'None (0 pub.)',
                        valB: sideB.leadPillarCode
                          ? getPillarDisplayName(sideB.leadPillarCode)
                          : 'None (0 pub.)',
                        winner: 'tie',
                      },
                    ];

                    if (sideA.canSeePending || sideB.canSeePending) {
                      matrixRows.push({
                        label: 'Pending Review (Auth.)',
                        deltaText: 'Authorized executives only',
                        valA: sideA.canSeePending
                          ? String(sideA.aggregate.pendingCount)
                          : 'Restricted',
                        valB: sideB.canSeePending
                          ? String(sideB.aggregate.pendingCount)
                          : 'Restricted',
                        winner: 'tie',
                      });
                    }

                    return (
                      <>
                        {/* Head-to-Head Proportional Beneficiaries Share Bar */}
                        <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <span className="text-amber-900 truncate">
                              A · {sideA.lga.name} ({combinedBen > 0 ? `${shareAPct}%` : '0%'})
                            </span>
                            <span className="text-cyan-900 truncate text-right">
                              B · {sideB.lga.name} ({combinedBen > 0 ? `${shareBPct}%` : '0%'})
                            </span>
                          </div>
                          {combinedBen > 0 ? (
                            <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-200 flex">
                              <div
                                style={{ width: `${shareAPct}%` }}
                                className="bg-[#E59A1A] h-full transition-all duration-300"
                                title={`${sideA.lga.name}: ${sideA.aggregate.totalBeneficiaries.toLocaleString()}`}
                              />
                              <div
                                style={{ width: `${shareBPct}%` }}
                                className="bg-[#0E7490] h-full transition-all duration-300"
                                title={`${sideB.lga.name}: ${sideB.aggregate.totalBeneficiaries.toLocaleString()}`}
                              />
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-500">
                              Verified 0 published beneficiaries recorded across both councils.
                            </p>
                          )}
                        </div>

                        {/* Structured Comparison Matrix Table */}
                        <div className="border border-[#ECEEE8] rounded-xl overflow-hidden bg-white">
                          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] bg-[#FAF9F5] border-b border-[#ECEEE8] px-3 py-2 text-[11px] font-bold text-slate-700 gap-2">
                            <span>Metric (A − B)</span>
                            <span className="text-amber-900 truncate">A · {sideA.lga.name}</span>
                            <span className="text-cyan-900 truncate text-right">B · {sideB.lga.name}</span>
                          </div>

                          <div className="divide-y divide-[#ECEEE8]">
                            {matrixRows.map((row) => (
                              <div
                                key={row.label}
                                className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] items-center px-3 py-2 text-xs gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 text-[11px] leading-tight">
                                    {row.label}
                                  </div>
                                  <div className="text-[10px] font-mono tabular-nums text-slate-500 truncate mt-0.5">
                                    {row.deltaText}
                                  </div>
                                </div>

                                <div
                                  className={`font-mono tabular-nums text-[11.5px] break-words ${
                                    row.winner === 'a'
                                      ? 'font-bold text-amber-900'
                                      : 'font-medium text-slate-700'
                                  }`}
                                >
                                  {row.valA}
                                </div>

                                <div
                                  className={`font-mono tabular-nums text-[11.5px] text-right break-words ${
                                    row.winner === 'b'
                                      ? 'font-bold text-cyan-900'
                                      : 'font-medium text-slate-700'
                                  }`}
                                >
                                  {row.valB}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Grouped Side-by-Side 6-Pillar Comparison Chart */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                            <span className="font-semibold text-slate-900">
                              Pillar Breakdown (
                              {metricView === 'beneficiaries'
                                ? 'Beneficiaries'
                                : metricView === 'budget'
                                ? 'Capital ₦M'
                                : 'Published Activities'}
                              )
                            </span>
                            <div className="flex items-center gap-2.5 text-[10.5px] font-semibold">
                              <span className="inline-flex items-center gap-1 text-amber-900">
                                <span className="w-2 h-2 rounded-xs bg-[#E59A1A]" />
                                {sideA.lga.name}
                              </span>
                              <span className="inline-flex items-center gap-1 text-cyan-900">
                                <span className="w-2 h-2 rounded-xs bg-[#0E7490]" />
                                {sideB.lga.name}
                              </span>
                            </div>
                          </div>

                          {hasComparisonChartData ? (
                            <div className="h-[190px] w-full bg-[#FAF9F5]/65 rounded-xl border border-[#ECEEE8] px-2 pt-2 pb-1">
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                  data={pillarRows}
                                  layout="vertical"
                                  margin={{ top: 2, right: 12, left: 2, bottom: 2 }}
                                >
                                  <XAxis type="number" hide />
                                  <YAxis
                                    type="category"
                                    dataKey="name"
                                    width={82}
                                    tick={{ fontSize: 10, fill: '#334155', fontWeight: 500 }}
                                    axisLine={false}
                                    tickLine={false}
                                  />
                                  <Tooltip
                                    cursor={{ fill: 'rgba(14, 107, 77, 0.05)' }}
                                    contentStyle={{
                                      backgroundColor: '#093326',
                                      border: '1px solid rgba(229, 154, 26, 0.45)',
                                      borderRadius: '10px',
                                      fontSize: '11px',
                                      color: '#ffffff',
                                    }}
                                    formatter={(val: any, name: any) => {
                                      if (metricView === 'beneficiaries') {
                                        return [`${Number(val).toLocaleString()} ben.`, String(name)];
                                      }
                                      if (metricView === 'budget') {
                                        return [`₦${Number(val).toFixed(2)}M`, String(name)];
                                      }
                                      return [`${val} published`, String(name)];
                                    }}
                                  />
                                  <Bar
                                    dataKey="valueA"
                                    name={sideA.lga.name}
                                    fill="#E59A1A"
                                    radius={[0, 4, 4, 0]}
                                    barSize={8}
                                    isAnimationActive={!prefersReduced}
                                  />
                                  <Bar
                                    dataKey="valueB"
                                    name={sideB.lga.name}
                                    fill="#0E7490"
                                    radius={[0, 4, 4, 0]}
                                    barSize={8}
                                    isAnimationActive={!prefersReduced}
                                  />
                                </BarChart>
                              </ResponsiveContainer>
                            </div>
                          ) : (
                            <div className="min-h-[96px] rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5]/50 flex flex-col items-center justify-center text-center px-4 py-3">
                              <p className="text-xs font-semibold text-slate-700">
                                Verified Zero across all 6 pillars for {sideA.lga.name} & {sideB.lga.name}
                              </p>
                            </div>
                          )}
                        </div>

                        {/* Quick Registry Drilldown Links */}
                        {onJumpToRegistry && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLga(sideA.lga.id);
                                onJumpToRegistry();
                              }}
                              className="px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-amber-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
                            >
                              <span className="truncate">Open {sideA.lga.name} ({sideA.aggregate.publishedCount})</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectLga(sideB.lga.id);
                                onJumpToRegistry();
                              }}
                              className="px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-cyan-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
                            >
                              <span className="truncate">Open {sideB.lga.name} ({sideB.aggregate.publishedCount})</span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-cyan-800 shrink-0" />
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={inspectedLga ? inspectedLga.id : 'statewide'}
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
                transition={{ duration: 0.22, ease: KINETIC_EASE }}
                className="space-y-4 sm:space-y-5 flex-1 flex flex-col"
              >
                {/* Inspector Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#ECEEE8]">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#0E6B4D]">
                        {inspectedLga ? 'Territorial Inspector' : 'Statewide Overview'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {inspectedLga
                          ? isLockedSelection
                            ? 'Selected LGA'
                            : 'Live Hover Preview'
                          : 'All 31 Councils'}
                      </span>
                    </div>

                    <h4 className="font-display text-xl sm:text-2xl font-bold text-slate-950 tracking-tight leading-tight break-words">
                      {inspectedLga ? `${inspectedLga.name} LGA` : 'Akwa Ibom State'}
                    </h4>

                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5">
                      {inspectedLga ? (
                        <>
                          <span>HQ: {inspectedLga.headquarters}</span>
                          <span aria-hidden="true">·</span>
                          <span>{inspectedLga.senatorialDistrict}</span>
                        </>
                      ) : (
                        <span>
                          Uyo (NE) · Ikot Ekpene (NW) · Eket (South) Senatorial Districts
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleCompareMode}
                      title="Compare two LGAs side by side"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0E6B4D] bg-[#FAF9F5] hover:bg-emerald-50 border border-[#E3E6DF] rounded-lg transition-colors cursor-pointer"
                    >
                      <Columns2 className="w-3 h-3" />
                      <span>Compare</span>
                    </button>

                    {selectedLgaObj && (
                      <button
                        type="button"
                        onClick={() => onSelectLga(null)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-950 bg-[#FAF9F5] hover:bg-emerald-50 border border-[#E3E6DF] rounded-lg transition-colors cursor-pointer"
                      >
                        <Lock className="w-3 h-3 text-[#B45309]" />
                        Unpin
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setMobileInspectorExpanded((prev) => !prev)}
                      aria-expanded={mobileInspectorExpanded}
                      className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-[#FAF9F5] border border-[#E3E6DF] rounded-lg cursor-pointer"
                    >
                      <span>{mobileInspectorExpanded ? 'Collapse' : 'Details'}</span>
                      {mobileInspectorExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* 3 Tabular Territory KPIs (Always Visible on Mobile & Desktop) */}
                <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2 sm:gap-3">
                  <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 block truncate">Beneficiaries</span>
                    <div className="text-base sm:text-xl font-bold text-[#0E6B4D] font-mono tabular-nums mt-0.5 break-words">
                      {inspectedStats.totalBeneficiaries.toLocaleString()}
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 block truncate">Project Budget</span>
                    <div className="text-base sm:text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5 break-words">
                      {formatBudgetLabel(inspectedStats.totalBudget)}
                    </div>
                  </div>

                  <div className="p-2.5 sm:p-3 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] min-w-0">
                    <span className="text-[11px] font-medium text-slate-500 block truncate">Published</span>
                    <div className="text-base sm:text-xl font-bold text-slate-900 font-mono tabular-nums mt-0.5 break-words">
                      {inspectedStats.publishedCount}
                    </div>
                  </div>
                </div>

                {/* Collapsible on Mobile (< lg), Always Open on Desktop (lg+) */}
                <div className={`${mobileInspectorExpanded ? 'flex' : 'hidden lg:flex'} flex-col space-y-4 sm:space-y-5 flex-1`}>
                  {/* Authorized-Only Pending Submission Notice */}
                  {canSeePendingInInspector && inspectedStats.pendingCount > 0 && (
                    <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium flex items-center justify-between gap-2">
                      <span>Pending Executive Review (Authorized View)</span>
                      <span className="font-mono tabular-nums font-bold">
                        {inspectedStats.pendingCount}
                      </span>
                    </div>
                  )}

                  {/* Open Full Pillar LGA Profile Action (when embedded in Pillar Intelligence Dashboard) */}
                  {inspectedLga && onInspectLgaProfile && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-emerald-50/80 border border-emerald-200">
                      <div className="text-xs text-emerald-950 min-w-0">
                        <span className="font-semibold block truncate">
                          {inspectedLga.name} LGA Pillar Dossier
                        </span>
                        <span className="text-[11px] text-emerald-800">
                          {lgaAchievementRates &&
                          lgaAchievementRates.get(inspectedLga.id) !== null &&
                          lgaAchievementRates.get(inspectedLga.id) !== undefined
                            ? `Target Achievement: ${lgaAchievementRates.get(inspectedLga.id)}%`
                            : 'Inspect full LGA activity register & demographic profile'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInspectLgaProfile(inspectedLga.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                      >
                        <span>Open Profile</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Pillar / District Distribution Mini-Chart (Recharts) */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      <span className="font-semibold text-slate-900">
                        {lockedPillar
                          ? inspectedLga
                            ? `Community Breakdown (${metricView === 'beneficiaries' ? 'Beneficiaries' : metricView === 'budget' ? 'Capital ₦M' : 'Published Activities'})`
                            : `District Distribution (${metricView === 'beneficiaries' ? 'Beneficiaries' : metricView === 'budget' ? 'Capital ₦M' : 'Published Activities'})`
                          : `Pillar Distribution (${metricView === 'beneficiaries' ? 'Beneficiaries' : metricView === 'budget' ? 'Capital ₦M' : 'Published Activities'})`}
                      </span>
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {lockedPillar
                          ? inspectedLga
                            ? `${pillarChartData.length} Community Site(s)`
                            : '3 Districts'
                          : `${pillars.length} Pillars`}
                      </span>
                    </div>

                    {hasChartValues ? (
                      <div className="h-[168px] w-full bg-[#FAF9F5]/65 rounded-xl border border-[#ECEEE8] px-2 pt-2 pb-1">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={pillarChartData}
                            layout="vertical"
                            margin={{ top: 2, right: 14, left: 2, bottom: 2 }}
                          >
                            <XAxis type="number" hide />
                            <YAxis
                              type="category"
                              dataKey="name"
                              width={84}
                              tick={{ fontSize: 10, fill: '#334155', fontWeight: 500 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: 'rgba(14, 107, 77, 0.05)' }}
                              contentStyle={{
                                backgroundColor: '#093326',
                                border: '1px solid rgba(229, 154, 26, 0.45)',
                                borderRadius: '10px',
                                fontSize: '11px',
                                color: '#ffffff',
                              }}
                              formatter={(val: any, _name: any, entry: any) => {
                                const item = entry?.payload;
                                if (metricView === 'beneficiaries') {
                                  return [`${Number(val).toLocaleString()} beneficiaries`, item?.fullName || 'Pillar'];
                                }
                                if (metricView === 'budget') {
                                  return [`₦${Number(val).toFixed(2)}M deployed`, item?.fullName || 'Pillar'];
                                }
                                return [`${val} published activities`, item?.fullName || 'Pillar'];
                              }}
                            />
                            <Bar dataKey="value" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive={!prefersReduced}>
                              {pillarChartData.map((entry) => (
                                <Cell key={entry.code} fill={entry.color} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="min-h-[112px] rounded-xl border border-dashed border-[#CBD5D1] bg-[#FAF9F5]/50 flex flex-col items-center justify-center text-center px-4 py-3">
                        <MapPin className="w-5 h-5 text-slate-400 mb-1" />
                        <p className="text-xs font-semibold text-slate-700">
                          Verified Zero: 0 published activities in {inspectedLga ? `${inspectedLga.name} LGA` : 'selection'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          0 recorded beneficiaries · Pillar and demographic breakdowns will populate once verified reports are published.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Demographic Reach Split Bar (Strict Verified Zero vs Breakdown Distinction) */}
                  {inspectedStats.totalBeneficiaries > 0 ? (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                        <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#0E6B4D]" />
                          Demographic Reach
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-slate-600">
                          M {inspectedStats.maleBeneficiaries.toLocaleString()} ({malePct}%) · F {inspectedStats.femaleBeneficiaries.toLocaleString()} ({femalePct}%) · Youth {inspectedStats.youthBeneficiaries.toLocaleString()} ({youthPct}%)
                        </span>
                      </div>

                      <div className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 flex">
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: prefersReduced ? 0 : 0.45, ease: KINETIC_EASE }}
                          style={{ width: `${malePct}%`, transformOrigin: 'left' }}
                          className="bg-[#0E6B4D] h-full"
                          title={`Male: ${inspectedStats.maleBeneficiaries.toLocaleString()}`}
                        />
                        <motion.div
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: prefersReduced ? 0 : 0.45, delay: 0.08, ease: KINETIC_EASE }}
                          style={{ width: `${femalePct}%`, transformOrigin: 'left' }}
                          className="bg-[#D95D39] h-full"
                          title={`Female: ${inspectedStats.femaleBeneficiaries.toLocaleString()}`}
                        />
                      </div>
                    </div>
                  ) : null}

                  {/* Clickable Verified Projects in Territory */}
                  <div className="space-y-2 pt-2 border-t border-[#ECEEE8] flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                      <span className="font-semibold text-slate-900">
                        {inspectedLga ? `Published Activities in ${inspectedLga.name}` : 'Leading Published Activities'}
                      </span>
                      {inspectedStats.publishedCount > 0 && onJumpToRegistry && (
                        <button
                          type="button"
                          onClick={() => {
                            if (inspectedLga && selectedLgaId !== inspectedLga.id) {
                              onSelectLga(inspectedLga.id);
                            }
                            onJumpToRegistry();
                          }}
                          className="text-[11px] font-semibold text-[#0E6B4D] hover:text-[#09523A] inline-flex items-center gap-0.5 cursor-pointer"
                        >
                          Open all ({inspectedStats.publishedCount})
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {topProjects.length > 0 ? (
                      <div className="divide-y divide-[#ECEEE8] border border-[#ECEEE8] rounded-xl overflow-hidden">
                        {topProjects.map((act) => (
                          <button
                            key={act.id}
                            type="button"
                            onClick={() => onViewActivity && onViewActivity(act)}
                            className="w-full text-left px-3.5 py-2.5 bg-white hover:bg-[#FAF9F5] transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 group-hover:text-[#0E6B4D] truncate">
                                {act.title}
                              </div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1.5 truncate mt-0.5">
                                <span>{getPillarDisplayName(act.pillar)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-700 font-medium">
                                  {act.beneficiariesTotal.toLocaleString()} ben.
                                </span>
                              </div>
                            </div>
                            <Eye className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0E6B4D] shrink-0 transition-colors" />
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 py-2 text-justified">
                        {inspectedLga
                          ? `No published community records exist for ${inspectedLga.name} LGA yet. Select another shaded council to inspect verified impact.`
                          : 'Hover or click any of the 31 Akwa Ibom councils on the map to inspect verified community dossiers.'}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Dynamic Metric Legend & Authoritative GIS Boundary Attribution Footer */}
      <div className="px-4 sm:px-6 py-3 bg-[#FAF9F5] border-t border-[#ECEEE8] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="flex items-center gap-3.5 sm:gap-4 flex-wrap">
          <span className="font-semibold text-slate-900 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#0E6B4D]" />
            {legendMetricTitle}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#ECEEE8] border border-slate-300" />
            <span>Verified 0</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#10B981]" />
            <span>Moderate</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#0E6B4D]" />
            <span>Strong</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#093326]" />
            <span>High Concentration</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#E59A1A] border border-[#093326]" />
            <span>{isCompareMode ? 'LGA A' : 'Selected LGA'}</span>
          </div>
          {isCompareMode && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-[#0E7490] border border-[#083344]" />
              <span>LGA B (Compare)</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 text-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>{AKWA_IBOM_BOUNDARY_METADATA.source} · 31 LGAs</span>
          </span>
          <a
            href="https://maps.app.goo.gl/gkXRv7uwiceE78Jm7"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#0E6B4D] hover:underline"
          >
            <span>Google Maps Reference</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
};

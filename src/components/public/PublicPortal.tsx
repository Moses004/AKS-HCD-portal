import React, { useState, useMemo, useEffect, useRef, Suspense, lazy } from 'react';
import {
  motion,
  AnimatePresence,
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
  CartesianGrid,
  Cell,
} from 'recharts';
import {
  HCDActivity,
  StateHCDActivity,
  StateHCDPublicActionItem,
  StateActivityCategory,
  STATE_CATEGORY_LABELS,
} from '../../types';
import { stateActivitiesService } from '../../services/stateActivitiesService';
import {
  useHeroDossierReel,
  HeroDossierBackdropCanvas,
  HeroDossierReelBar,
  CuratedFallbackVisual,
} from './HeroDossierBackdropReel';
import { PILLARS, getLgaById } from '../../data/lgas';
import { useData } from '../../context/DataContext';
import { AriseLogo } from '../common/Logos';
import { ActivityMediaImage } from '../common/ActivityMediaImage';
import { ImpactPulse } from '../common/ImpactPulse';
import type { TrendFocusMetric } from '../common/HistoricalImpactTrendOverlay';

const PublicStateActivityModal = lazy(() =>
  import('./PublicStateActivityModal').then((m) => ({ default: m.PublicStateActivityModal }))
);
const LivelihoodImpactFlow = lazy(() =>
  import('./LivelihoodImpactFlow').then((m) => ({ default: m.LivelihoodImpactFlow }))
);
const AkwaIbomStateMap = lazy(() =>
  import('../map/AkwaIbomStateMap').then((m) => ({ default: m.AkwaIbomStateMap }))
);
const HistoricalImpactTrendOverlay = lazy(() =>
  import('../common/HistoricalImpactTrendOverlay').then((m) => ({
    default: m.HistoricalImpactTrendOverlay,
  }))
);
import {
  AnimatedCounter,
  ScrollReveal,
  ShowcaseImage,
  ParallaxLayer,
  ParallaxDecorativeField,
  AmbientParallaxGeometry,
  KineticSectionHeader,
  KineticActivityCard,
  SectionSnapRail,
  SnapSectionDefinition,
  KINETIC_EASE,
} from '../common/MotionPrimitives';
import {
  Search,
  GraduationCap,
  HeartPulse,
  Wrench,
  Sprout,
  Users,
  MapPin,
  CheckCircle2,
  Download,
  Eye,
  Building2,
  ArrowRight,
  Flag,
  Layers,
  ShieldCheck,
  Paperclip,
  Clock,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  X,
  ArrowUpRight,
  BarChart3,
  TrendingUp,
  Info,
  Map as MapIcon,
  Globe,
  ExternalLink,
} from 'lucide-react';

import heroImpactImg from '../../assets/images/hero_akwa_ibom_impact_1795446602763.jpg';
import educationImg from '../../assets/images/pillar_education_learning_1795446602071.jpg';
import healthImg from '../../assets/images/pillar_health_wellness_1795446606506.jpg';
import skillsAgriImg from '../../assets/images/pillar_skills_agriculture_1795446599881.jpg';

interface PublicPortalFiltersState {
  selectedPillar: string;
  districtFilter: string;
  selectedLgaId: string | null;
  spotlightPillarCode: string;
}

interface PublicPortalProps {
  activities: HCDActivity[];
  onViewActivity: (activity: HCDActivity) => void;
  onOpenReportExport: () => void;
  onNavigateToLga: (lgaId: string) => void;
  onOpenPillarDashboard?: (pillarId: string) => void;
  persistedFilters?: PublicPortalFiltersState;
  onPersistedFiltersChange?: (next: PublicPortalFiltersState) => void;
  externalSelectedLgaId?: string | null;
  onClearExternalLga?: () => void;
  externalSearchQuery?: string;
  onExternalSearchQueryChange?: (query: string) => void;
  externalStateActivityId?: string | null;
  onClearExternalStateActivity?: () => void;
}

type DistrictMetric = 'beneficiaries' | 'budget' | 'projects';

const PILLAR_VISUALS: Record<string, { src: string; alt: string }> = {
  education: {
    src: educationImg,
    alt: 'Akwa Ibom students and educators engaging with digital learning resources in a sunlit classroom',
  },
  health: {
    src: healthImg,
    alt: 'Primary healthcare consultation supporting mothers and families in Akwa Ibom State',
  },
  vocational: {
    src: skillsAgriImg,
    alt: 'Young Akwa Ibom technicians building modern engineering and vocational competencies',
  },
  agriculture: {
    src: skillsAgriImg,
    alt: 'Agri-entrepreneurs cultivating high-yield seedlings in a solar-assisted training center',
  },
  cross_cutting_enablers: {
    src: heroImpactImg,
    alt: 'Modern civic innovation campus advancing cross-cutting digital and social infrastructure in Uyo',
  },
  values_ethics_social_behaviour: {
    src: heroImpactImg,
    alt: 'Community youth and civic leaders gathering across Akwa Ibom State public learning spaces',
  },
};

const HERO_CURATED_FALLBACKS: CuratedFallbackVisual[] = [
  {
    src: heroImpactImg,
    alt: 'Modern civic innovation campus advancing cross-cutting digital and social infrastructure in Uyo',
    pillarKey: 'cross_cutting_enablers',
    title: 'ARISE Agenda Civic & Digital Human Capital Hub',
    locationLabel: 'Uyo Senatorial District',
  },
  {
    src: educationImg,
    alt: 'Akwa Ibom students and educators engaging with digital learning resources in a sunlit classroom',
    pillarKey: 'education',
    title: 'Smart Classroom & Digital Literacy Transformation',
    locationLabel: 'Akwa Ibom Public Schools',
  },
  {
    src: healthImg,
    alt: 'Primary healthcare consultation supporting mothers and families in Akwa Ibom State',
    pillarKey: 'health',
    title: 'Maternal, Newborn & Primary Healthcare Outreach',
    locationLabel: 'Community Health Centres',
  },
  {
    src: skillsAgriImg,
    alt: 'Young Akwa Ibom technicians and agri-entrepreneurs advancing vocational and agricultural productivity',
    pillarKey: 'vocational',
    title: 'Youth Technical Skills & Modern Agro-Enterprise Centres',
    locationLabel: 'Across 31 LGAs',
  },
];

const PUBLIC_SNAP_SECTIONS: SnapSectionDefinition[] = [
  { id: 'hero-section', label: 'Civic Showcase' },
  { id: 'pillars-section', label: 'Six HCD Pillars' },
  { id: 'districts-section', label: 'Senatorial Districts' },
  { id: 'livelihood-flow-section', label: 'Livelihood Flow' },
  { id: 'map-section', label: '31-LGA Impact Map' },
  { id: 'registry-section', label: 'Verified Dossiers' },
  { id: 'assurance-section', label: 'Verification Standard' },
];

export const PublicPortal: React.FC<PublicPortalProps> = ({
  activities,
  onViewActivity,
  onOpenReportExport,
  onNavigateToLga,
  onOpenPillarDashboard,
  persistedFilters,
  onPersistedFiltersChange,
  externalSelectedLgaId,
  onClearExternalLga,
  externalSearchQuery,
  onExternalSearchQueryChange,
  externalStateActivityId,
  onClearExternalStateActivity,
}) => {
  const { pillars, getPillarDisplayName, dataSourceMode, isLoading: isDataLoading } = useData();
  const prefersReduced = useReducedMotion();
  const [isDesktopLg, setIsDesktopLg] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktopLg(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Scroll-triggered Parallax Refs & Transforms
  const heroRef = useRef<HTMLElement | null>(null);
  const assuranceRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const smoothHeroScroll = useSpring(heroScrollProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });

  const heroBgY = useTransform(smoothHeroScroll, [0, 1], ['0%', '22%']);
  const heroBgScale = useTransform(smoothHeroScroll, [0, 1], [1.04, 1.13]);
  const heroDecorY = useTransform(smoothHeroScroll, [0, 1], ['0%', '-18%']);
  const heroDecorRotate = useTransform(smoothHeroScroll, [0, 1], [0, 9]);
  const heroDecorOpacity = useTransform(smoothHeroScroll, [0, 1], [0.22, 0.04]);
  const heroLeftY = useTransform(smoothHeroScroll, [0, 1], [0, 26]);
  const heroRightY = useTransform(smoothHeroScroll, [0, 1], [0, -22]);
  const enableHeroColumnParallax = !prefersReduced && isDesktopLg;

  const { scrollYProgress: assuranceScrollProgress } = useScroll({
    target: assuranceRef,
    offset: ['start end', 'end start'],
  });
  const smoothAssuranceScroll = useSpring(assuranceScrollProgress, {
    stiffness: 110,
    damping: 26,
    restDelta: 0.001,
  });
  const assuranceDecorY = useTransform(smoothAssuranceScroll, [0, 1], [-28, 28]);
  const assuranceDecorRotate = useTransform(smoothAssuranceScroll, [0, 1], [-5, 5]);

  const [selectedLgaId, setSelectedLgaId] = useState<string | null>(
    persistedFilters?.selectedLgaId ?? null
  );
  const [mapExplorerView, setMapExplorerView] = useState<'explorer' | 'google'>('explorer');
  const [settledMapView, setSettledMapView] = useState<'explorer' | 'google'>('explorer');
  const [hasOpenedGoogleMap, setHasOpenedGoogleMap] = useState<boolean>(false);

  const handleSwitchMapExplorerView = (nextView: 'explorer' | 'google') => {
    setMapExplorerView(nextView);
    if (nextView === 'google') {
      setHasOpenedGoogleMap(true);
    }
    if (prefersReduced) {
      setSettledMapView(nextView);
    }
  };
  const [selectedPillar, setSelectedPillar] = useState<string>(
    persistedFilters?.selectedPillar ?? 'all'
  );
  const [isTrendOverlayOpen, setIsTrendOverlayOpen] = useState<boolean>(false);
  const [trendOverlayMetric, setTrendOverlayMetric] = useState<TrendFocusMetric>('activities');
  const [spotlightPillarCode, setSpotlightPillarCode] = useState<string>(
    persistedFilters?.spotlightPillarCode ?? 'education'
  );
  const [internalSearchQuery, setInternalSearchQuery] = useState<string>('');
  const searchQuery = externalSearchQuery !== undefined ? externalSearchQuery : internalSearchQuery;
  const setSearchQuery = (next: string) => {
    setInternalSearchQuery(next);
    onExternalSearchQueryChange?.(next);
  };
  const [districtFilter, setDistrictFilter] = useState<string>(
    persistedFilters?.districtFilter ?? 'all'
  );

  // Sync external Header / App persisted filter changes without forcing map scroll
  useEffect(() => {
    if (!persistedFilters) return;
    if (persistedFilters.selectedLgaId !== selectedLgaId) {
      setSelectedLgaId(persistedFilters.selectedLgaId);
      setHeroSlideIdx(0);
    }
    if (persistedFilters.districtFilter !== districtFilter) {
      setDistrictFilter(persistedFilters.districtFilter);
    }
  }, [persistedFilters?.selectedLgaId, persistedFilters?.districtFilter]);

  useEffect(() => {
    onPersistedFiltersChange?.({
      selectedPillar,
      districtFilter,
      selectedLgaId,
      spotlightPillarCode,
    });
  }, [selectedPillar, districtFilter, selectedLgaId, spotlightPillarCode, onPersistedFiltersChange]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [districtChartMetric, setDistrictChartMetric] = useState<DistrictMetric>('beneficiaries');

  // Hero Spotlight Carousel State
  const [heroSlideIdx, setHeroSlideIdx] = useState<number>(0);
  const [heroPaused, setHeroPaused] = useState<boolean>(false);

  // State-Level Activities Transparency for Citizens
  const [portalScope, setPortalScope] = useState<'lga' | 'state'>('lga');

  // Automatically bring LGA activities into view when typing in the header predictive search
  useEffect(() => {
    if (externalSearchQuery && externalSearchQuery.trim().length > 0 && portalScope !== 'lga') {
      setPortalScope('lga');
    }
  }, [externalSearchQuery, portalScope]);
  const [publishedStateActivities, setPublishedStateActivities] = useState<StateHCDActivity[]>([]);
  const [publicActionItems, setPublicActionItems] = useState<StateHCDPublicActionItem[]>([]);
  const [selectedStateCategory, setSelectedStateCategory] = useState<StateActivityCategory | 'all'>('all');
  const [stateSearchQuery, setStateSearchQuery] = useState('');
  const [inspectedStateActivity, setInspectedStateActivity] = useState<StateHCDActivity | null>(null);
  const [isStateLoading, setIsStateLoading] = useState(false);

  // Sync Footer / External LGA selection directly to the Geospatial Impact Map
  useEffect(() => {
    if (externalSelectedLgaId) {
      setSelectedLgaId(externalSelectedLgaId);
      setMapExplorerView('explorer');
      if (prefersReduced) {
        setSettledMapView('explorer');
      }
      const mapEl = document.getElementById('map-section');
      if (mapEl) {
        mapEl.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      }
      onClearExternalLga?.();
    }
  }, [externalSelectedLgaId, onClearExternalLga, prefersReduced]);

  // Keep spotlightPillarCode aligned with available pillars
  useEffect(() => {
    if (pillars.length > 0 && !pillars.some((p) => p.pillar_code === spotlightPillarCode)) {
      setSpotlightPillarCode(pillars[0].pillar_code);
    }
  }, [pillars, spotlightPillarCode]);

  useEffect(() => {
    const loadPublishedStateActivities = async () => {
      setIsStateLoading(true);
      try {
        const [actRes, actionRes] = await Promise.all([
          stateActivitiesService.fetchStateActivities({ status: 'published' }),
          stateActivitiesService.fetchActionItems({}, false),
        ]);
        if (actRes.success) {
          setPublishedStateActivities(actRes.data);
        }
        if (actionRes.success) {
          setPublicActionItems(actionRes.data as StateHCDPublicActionItem[]);
        }
      } catch {
        // Non-blocking for public visitor portal
      } finally {
        setIsStateLoading(false);
      }
    };
    loadPublishedStateActivities();
  }, []);

  // Resolve ?state-activity=<id> deep links smoothly
  useEffect(() => {
    if (!externalStateActivityId || publishedStateActivities.length === 0) return;
    const match = publishedStateActivities.find(
      (a) =>
        a.id === externalStateActivityId ||
        a.activity_code.toLowerCase() === externalStateActivityId.toLowerCase()
    );
    if (match) {
      setPortalScope('state');
      setInspectedStateActivity(match);
    }
  }, [externalStateActivityId, publishedStateActivities]);

  // Only published activities are displayed on the public transparency portal
  const publishedActivities = useMemo(() => {
    return activities.filter((a) => a.status === 'PUBLISHED');
  }, [activities]);

  // Instant LGA-scoped published activities for all Public Portal KPIs, charts, spotlight, and pillars
  const lgaScopedActivities = useMemo(() => {
    if (!selectedLgaId) return publishedActivities;
    return publishedActivities.filter(
      (a) => a.lgaId.toLowerCase() === selectedLgaId.toLowerCase()
    );
  }, [publishedActivities, selectedLgaId]);

  // Dynamic background reel cycling through all verified project dossier photos & videos
  const heroBackdropReel = useHeroDossierReel({
    publishedActivities: lgaScopedActivities,
    publishedStateActivities,
    curatedFallbacks: HERO_CURATED_FALLBACKS,
  });

  // Featured Spotlight items for the Living Hero Carousel
  const spotlightActivities = useMemo(() => {
    return [...lgaScopedActivities]
      .sort((a, b) => (b.beneficiariesTotal || 0) - (a.beneficiariesTotal || 0))
      .slice(0, 6);
  }, [lgaScopedActivities]);

  // Auto-cycle hero spotlight when not paused and reduced motion is off
  useEffect(() => {
    if (prefersReduced || heroPaused || spotlightActivities.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % spotlightActivities.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [prefersReduced, heroPaused, spotlightActivities.length]);

  const currentHeroSpotlight =
    spotlightActivities.length > 0
      ? spotlightActivities[heroSlideIdx % spotlightActivities.length]
      : null;

  // Aggregate Key Counters (instantaneously scoped to selected LGA when filtered)
  const totalBeneficiaries = useMemo(
    () => lgaScopedActivities.reduce((acc, a) => acc + (a.beneficiariesTotal || 0), 0),
    [lgaScopedActivities]
  );

  const totalBudget = useMemo(
    () => lgaScopedActivities.reduce((acc, a) => acc + (a.budgetNgn || 0), 0),
    [lgaScopedActivities]
  );

  const activeLgasCount = useMemo(() => {
    const set = new Set(lgaScopedActivities.map((a) => a.lgaId));
    return set.size;
  }, [lgaScopedActivities]);

  // Senatorial District live comparison dataset
  const districtAnalytics = useMemo(() => {
    const buckets = [
      {
        id: 'uyo',
        label: 'Uyo (North-East)',
        shortLabel: 'Uyo NE',
        councils: 9,
        beneficiaries: 0,
        budgetNgn: 0,
        projects: 0,
        color: '#0E6B4D',
      },
      {
        id: 'ikot-ekpene',
        label: 'Ikot Ekpene (North-West)',
        shortLabel: 'Ikot Ekpene NW',
        councils: 10,
        beneficiaries: 0,
        budgetNgn: 0,
        projects: 0,
        color: '#0E7490',
      },
      {
        id: 'eket',
        label: 'Eket (South)',
        shortLabel: 'Eket South',
        councils: 12,
        beneficiaries: 0,
        budgetNgn: 0,
        projects: 0,
        color: '#D97706',
      },
    ];

    lgaScopedActivities.forEach((act) => {
      const lga = getLgaById(act.lgaId);
      const dist = lga?.senatorialDistrict || '';
      const target = dist.includes('North-East')
        ? buckets[0]
        : dist.includes('North-West')
        ? buckets[1]
        : dist.includes('South')
        ? buckets[2]
        : null;
      if (target) {
        target.beneficiaries += act.beneficiariesTotal || 0;
        target.budgetNgn += act.budgetNgn || 0;
        target.projects += 1;
      }
    });

    return buckets.map((b) => ({
      ...b,
      budgetM: Number((b.budgetNgn / 1_000_000).toFixed(2)),
      metricValue:
        districtChartMetric === 'beneficiaries'
          ? b.beneficiaries
          : districtChartMetric === 'budget'
          ? Number((b.budgetNgn / 1_000_000).toFixed(2))
          : b.projects,
    }));
  }, [lgaScopedActivities, districtChartMetric]);

  // Active Spotlight Pillar Analytics
  const activeSpotlightPillar = useMemo(() => {
    const pObj = pillars.find((p) => p.pillar_code === spotlightPillarCode) || pillars[0];
    if (!pObj) return null;

    const pActs = lgaScopedActivities.filter((a) => a.pillar === pObj.pillar_code);
    const totalBen = pActs.reduce((acc, a) => acc + (a.beneficiariesTotal || 0), 0);
    const maleBen = pActs.reduce((acc, a) => acc + (a.beneficiariesMale || 0), 0);
    const femaleBen = pActs.reduce((acc, a) => acc + (a.beneficiariesFemale || 0), 0);
    const youthBen = pActs.reduce((acc, a) => acc + (a.youthBeneficiaries || 0), 0);
    const budgetNgn = pActs.reduce((acc, a) => acc + (a.budgetNgn || 0), 0);
    const lgaSet = new Set(pActs.map((a) => a.lgaName));
    const topLgas = Array.from(lgaSet).slice(0, 4);

    const genderTotal = maleBen + femaleBen;
    const malePct = genderTotal > 0 ? Math.round((maleBen / genderTotal) * 100) : 0;
    const femalePct = genderTotal > 0 ? 100 - malePct : 0;
    const youthPct = totalBen > 0 ? Math.min(100, Math.round((youthBen / totalBen) * 100)) : 0;

    return {
      pillar: pObj,
      meta: PILLARS[pObj.pillar_code],
      visual: PILLAR_VISUALS[pObj.pillar_code] || { src: heroImpactImg, alt: pObj.display_name },
      activitiesCount: pActs.length,
      totalBen,
      malePct,
      femalePct,
      youthPct,
      budgetNgn,
      councilsCount: lgaSet.size,
      topLgas,
    };
  }, [pillars, spotlightPillarCode, lgaScopedActivities]);

  // Filtered LGA Activities
  const filteredActivities = useMemo(() => {
    return publishedActivities.filter((a) => {
      const matchLga = !selectedLgaId || a.lgaId.toLowerCase() === selectedLgaId.toLowerCase();
      const matchPillar = selectedPillar === 'all' || a.pillar === selectedPillar;
      const matchSearch =
        !searchQuery ||
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.lgaName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.community.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (a.projectDescription || a.subCategory || '').toLowerCase().includes(searchQuery.toLowerCase());

      const lgaObj = getLgaById(a.lgaId);
      const matchDistrict =
        districtFilter === 'all' ||
        (districtFilter === 'uyo' && lgaObj?.senatorialDistrict.includes('North-East')) ||
        (districtFilter === 'ikot-ekpene' && lgaObj?.senatorialDistrict.includes('North-West')) ||
        (districtFilter === 'eket' && lgaObj?.senatorialDistrict.includes('South'));

      return matchLga && matchPillar && matchSearch && matchDistrict;
    });
  }, [publishedActivities, selectedLgaId, selectedPillar, searchQuery, districtFilter]);

  const filteredStateActivities = useMemo(() => {
    return publishedStateActivities.filter((act) => {
      const matchCategory = selectedStateCategory === 'all' || act.category === selectedStateCategory;
      const matchSearch =
        !stateSearchQuery ||
        act.title.toLowerCase().includes(stateSearchQuery.toLowerCase()) ||
        act.lead_institution.toLowerCase().includes(stateSearchQuery.toLowerCase()) ||
        (act.location && act.location.toLowerCase().includes(stateSearchQuery.toLowerCase())) ||
        (act.description && act.description.toLowerCase().includes(stateSearchQuery.toLowerCase()));
      return matchCategory && matchSearch;
    });
  }, [publishedStateActivities, selectedStateCategory, stateSearchQuery]);

  const selectedLgaObj = selectedLgaId ? getLgaById(selectedLgaId) : null;

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const renderPillarIcon = (code: string, className = 'w-4 h-4') => {
    if (code === 'education') return <GraduationCap className={className} />;
    if (code === 'health') return <HeartPulse className={className} />;
    if (code === 'vocational') return <Wrench className={className} />;
    if (code === 'agriculture') return <Sprout className={className} />;
    if (code === 'cross_cutting_enablers') return <Layers className={className} />;
    return <ShieldCheck className={className} />;
  };

  const marqueeItems = useMemo(() => {
    if (lgaScopedActivities.length === 0) return [];
    const base = lgaScopedActivities.slice(0, 10);
    return [...base, ...base];
  }, [lgaScopedActivities]);

  const hasActiveFilters =
    Boolean(selectedLgaId) || selectedPillar !== 'all' || districtFilter !== 'all' || Boolean(searchQuery);

  return (
    <div className="relative bg-[#FAF9F5] text-slate-900 pb-20 overflow-x-clip">
      {/* Global Ambient Scroll-Parallax Abstract Civic Geometry */}
      <AmbientParallaxGeometry />

      {/* =====================================================================
          1. KINETIC CIVIC HERO STAGE (Multi-Plane Scroll Parallax)
          ===================================================================== */}
      <section
        id="hero-section"
        ref={heroRef}
        className="kinetic-snap-section relative z-10 overflow-hidden bg-[#093326] text-white border-b-4 border-[#E59A1A]"
      >
        {/* Plane 1: Dynamic Verified Project Dossier Photos & Videos Reel with Scroll Parallax Depth */}
        <motion.div
          style={
            prefersReduced
              ? undefined
              : { y: heroBgY, scale: heroBgScale, willChange: 'transform' }
          }
          className="absolute inset-0 pointer-events-none origin-center"
        >
          <HeroDossierBackdropCanvas reel={heroBackdropReel} />
        </motion.div>

        {/* Measured Directional Contrast Scrims — Keeps Headline Crisp While Letting Dossier Media Shine Clearly */}
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-[#093326]/78 via-[#093326]/38 to-[#093326]/16" />
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#093326]/86 via-transparent to-[#093326]/30" />

        {/* Plane 2: Subtle Mid-Ground Crest Gold Architectural Lattice & Luminous Arcs */}
        <motion.div
          aria-hidden="true"
          style={
            prefersReduced
              ? undefined
              : {
                  y: heroDecorY,
                  opacity: heroDecorOpacity,
                  willChange: 'transform, opacity',
                }
          }
          className="no-print absolute inset-0 pointer-events-none overflow-hidden"
        >
          <svg className="w-full h-full opacity-15" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <pattern id="hero-kinetic-lattice" width="56" height="56" patternUnits="userSpaceOnUse">
                <circle cx="28" cy="28" r="1.2" fill="#D97706" />
                <path d="M 56 0 L 0 0 0 56" fill="none" stroke="#D97706" strokeWidth="0.3" opacity="0.28" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#hero-kinetic-lattice)" />
          </svg>

          <motion.svg
            style={prefersReduced ? undefined : { rotate: heroDecorRotate, willChange: 'transform' }}
            className="absolute -right-28 -top-24 w-[520px] h-[520px] text-[#F59E0B]/20"
            viewBox="0 0 400 400"
            fill="none"
          >
            <circle cx="200" cy="200" r="185" stroke="currentColor" strokeWidth="1" strokeDasharray="5 10" />
            <circle cx="200" cy="200" r="138" stroke="currentColor" strokeWidth="0.8" />
            <circle cx="200" cy="200" r="90" stroke="currentColor" strokeWidth="0.6" strokeDasharray="2 6" />
          </motion.svg>

          <div className="absolute -left-24 bottom-0 w-96 h-96 rounded-full bg-radial from-[#D97706]/14 via-emerald-500/8 to-transparent blur-3xl" />
        </motion.div>

        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-5 pb-8 sm:pt-8 sm:pb-14 lg:pt-10 lg:pb-16 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 lg:gap-10 items-stretch">
            {/* Left Dominant Focal Carrier (7 cols) with Subtle Foreground Parallax on Desktop */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              style={enableHeroColumnParallax ? { y: heroLeftY, willChange: 'transform' } : undefined}
              transition={{ duration: 0.6, ease: KINETIC_EASE }}
              className="lg:col-span-7 flex flex-col justify-center space-y-3.5 sm:space-y-4 lg:space-y-5"
            >
              {/* Clean Editorial Kicker (Zero-Pill Discipline) */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-semibold tracking-wide text-[#FBBF24] drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
                <span>Akwa Ibom State Government</span>
                <span aria-hidden="true" className="text-white/50">·</span>
                <span className="text-emerald-100">ARISE Agenda Human Capital Blueprint</span>
                <span aria-hidden="true" className="hidden sm:inline text-white/50">·</span>
                <span className="hidden sm:inline text-emerald-100/95">31 Autonomous Councils</span>
              </div>

              <h1
                className="font-display font-bold text-white tracking-tight leading-[1.12] text-balance break-words drop-shadow-[0_2px_16px_rgba(0,0,0,0.68)]"
                style={{ fontSize: 'clamp(1.55rem, 4.4vw, 3.5rem)' }}
              >
                ARISE Human Capital Development Implementation Dashboard
              </h1>

              <p className="text-[13px] sm:text-[15px] text-white/95 leading-relaxed max-w-2xl drop-shadow-[0_1px_10px_rgba(0,0,0,0.7)] text-justified">
                Track verified grassroots investments in Education, Healthcare, Skills &amp; labour, Cross-Cutting Enablers, HCD settings, and Civic Values—complete with geospatial coordinates, photographic proof, and biometric beneficiary rolls.
              </p>

              {/* Single Dominant Primary CTA + Crisp Secondary Action */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3.5 pt-1 sm:pt-2">
                <button
                  type="button"
                  onClick={() => scrollToSection('map-section')}
                  className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-4 sm:px-6 py-3 sm:py-3.5 rounded-xl bg-[#E59A1A] hover:bg-[#F59E0B] text-[#093326] font-extrabold text-xs sm:text-sm shadow-lg shadow-black/30 transition-all duration-200 active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap text-center"
                >
                  <MapPin className="w-4 h-4 shrink-0" />
                  <span>Explore 31-LGA Impact Map</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenReportExport}
                  className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0 px-4 sm:px-5 py-3 sm:py-3.5 rounded-xl bg-[#093326]/65 hover:bg-[#093326]/80 text-white font-semibold text-xs sm:text-sm border border-white/30 backdrop-blur-md shadow-lg shadow-black/20 transition-all duration-200 inline-flex items-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap text-center"
                >
                  <Download className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>Executive Briefing Report</span>
                </button>
              </div>
            </motion.div>

            {/* Right Living ARISE Showcase & Verified Field Spotlight Card (5 cols) */}
            <motion.div
              initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              style={enableHeroColumnParallax ? { y: heroRightY, willChange: 'transform' } : undefined}
              transition={{ duration: 0.65, delay: 0.1, ease: KINETIC_EASE }}
              onMouseEnter={() => setHeroPaused(true)}
              onMouseLeave={() => setHeroPaused(false)}
              className="lg:col-span-5 flex flex-col"
            >
              <div className="h-full bg-[#093326]/68 backdrop-blur-md rounded-2xl border border-white/20 p-4 sm:p-6 shadow-2xl flex flex-col justify-between gap-3.5 sm:gap-5">
                {/* Official ARISE Agenda Crest Header */}
                <div className="flex items-center gap-3 sm:gap-4 pb-3.5 sm:pb-4 border-b border-white/12">
                  <div className="w-14 h-14 sm:w-20 sm:h-20 aspect-square rounded-full bg-white p-1.5 sm:p-2 shadow-xl border-[3px] border-[#E59A1A] flex items-center justify-center shrink-0 transition-transform duration-300 hover:scale-105">
                    <AriseLogo className="w-full h-full object-contain" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] sm:text-xs font-semibold text-[#F59E0B] tracking-wide">
                      ARISE AGENDA
                    </div>
                    <h2 className="font-display text-base sm:text-xl font-bold text-white leading-snug">
                      Live Verified Spotlight
                    </h2>
                    <p className="text-xs text-emerald-200/85 mt-0.5 leading-snug text-justified">
                      Real-time community interventions across Akwa Ibom State.
                    </p>
                  </div>
                </div>

                {/* Live Cycling Verified Activity Spotlight */}
                <div className="flex-1 flex flex-col justify-between">
                  {currentHeroSpotlight ? (
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={currentHeroSpotlight.id}
                        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, x: 14 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={prefersReduced ? { opacity: 1 } : { opacity: 0, x: -14 }}
                        transition={{ duration: 0.3, ease: KINETIC_EASE }}
                        className="space-y-4"
                      >
                        <div className="text-xs text-emerald-200/90 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#F59E0B]">
                            {currentHeroSpotlight.lgaName} LGA
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getPillarDisplayName(currentHeroSpotlight.pillar)}</span>
                        </div>

                        <h3 className="font-display text-base sm:text-xl font-semibold text-white leading-snug line-clamp-2">
                          {currentHeroSpotlight.title}
                        </h3>

                        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 sm:gap-3 pt-1">
                          <div className="p-2.5 sm:p-3 rounded-xl bg-white/8 border border-white/10 min-w-0">
                            <span className="text-[11px] text-emerald-200/80 block">
                              Verified Reach
                            </span>
                            <span className="text-base sm:text-lg font-bold text-white font-mono tabular-nums break-words">
                              {currentHeroSpotlight.beneficiariesTotal.toLocaleString()}
                            </span>
                          </div>
                          <div className="p-2.5 sm:p-3 rounded-xl bg-white/8 border border-white/10 min-w-0">
                            <span className="text-[11px] text-emerald-200/80 block">
                              Invested Capital
                            </span>
                            <span className="text-base sm:text-lg font-bold text-[#F59E0B] font-mono tabular-nums break-words">
                              ₦{(currentHeroSpotlight.budgetNgn / 1_000_000).toFixed(1)}M
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => onViewActivity(currentHeroSpotlight)}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F59E0B] hover:text-amber-200 transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Inspect Dossier & Proof</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                          </button>

                          {spotlightActivities.length > 1 && (
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-mono tabular-nums text-emerald-200/80 mr-1">
                                {(heroSlideIdx % spotlightActivities.length) + 1}/{spotlightActivities.length}
                              </span>
                              <button
                                type="button"
                                aria-label="Previous featured project"
                                onClick={() =>
                                  setHeroSlideIdx(
                                    (prev) => (prev - 1 + spotlightActivities.length) % spotlightActivities.length
                                  )
                                }
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Next featured project"
                                onClick={() =>
                                  setHeroSlideIdx((prev) => (prev + 1) % spotlightActivities.length)
                                }
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    <div className="py-4 text-xs text-emerald-100/85 leading-relaxed text-justified">
                      Published grassroots activities across all 31 Local Government Areas will appear here automatically upon State Executive verification.
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>

          {/* Interactive Background Dossier Reel Caption, Progress & Controls */}
          <HeroDossierReelBar
            reel={heroBackdropReel}
            onInspectActivity={onViewActivity}
            onInspectStateActivity={(act) => setInspectedStateActivity(act)}
          />
        </div>
      </section>

      {/* =====================================================================
          2. ROLLING SPRING KPI STRIP + IMPACT PULSE + GRASSROOTS MARQUEE
          ===================================================================== */}
      <section className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg mt-4 sm:-mt-6 lg:-mt-8 relative z-20 space-y-4">
        {selectedLgaObj && (
          <div className="no-print px-4 py-2.5 rounded-xl bg-white border border-[#0E6B4D]/35 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
              <span className="font-bold text-[#093326]">
                Active LGA Scope: {selectedLgaObj.name} LGA
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-500">{selectedLgaObj.senatorialDistrict}</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums text-[#0E6B4D] font-semibold">
                {lgaScopedActivities.length} {lgaScopedActivities.length === 1 ? 'project' : 'projects'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollToSection('map-section')}
                className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-[#F2F6F3] text-slate-700 font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Inspect Map
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalScope('lga');
                  scrollToSection('registry-section');
                }}
                className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-[#F2F6F3] text-slate-700 font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                View Dossiers
              </button>
              <button
                type="button"
                onClick={() => setSelectedLgaId(null)}
                className="px-2.5 py-1 rounded-lg bg-[#0E6B4D] hover:bg-[#09523A] text-white font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                All 31 LGAs
              </button>
            </div>
          </div>
        )}

        <div className="relative bg-white rounded-2xl shadow-lg shadow-[#093326]/8 border border-[#E3E6DF] overflow-hidden">
          {/* Grassroots HCD Heartbeat Bar */}
          <ImpactPulse
            variant="bar"
            projectCount={lgaScopedActivities.length}
            activeLgasCount={activeLgasCount}
            beneficiariesTotal={totalBeneficiaries}
            className="hidden!"
          />

          <div className="p-card-pad grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-0 lg:divide-x lg:divide-[#ECEEE8]">
            <div className="space-y-1 lg:pr-6 min-w-0">
              <span className="text-xs font-semibold text-slate-500 block">
                Verified Beneficiaries
              </span>
              <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0E6B4D] font-mono tabular-nums break-words">
                <AnimatedCounter value={totalBeneficiaries} />
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-800 font-medium">
                Biometrically documented citizens
              </p>
            </div>

            <div className="space-y-1 lg:px-6 min-w-0">
              <span className="text-xs font-semibold text-slate-500 block">
                Published Grassroots Projects
              </span>
              <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-950 font-mono tabular-nums break-words">
                <AnimatedCounter value={lgaScopedActivities.length} />
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500">
                Cabinet approved & EXIF verified
              </p>
            </div>

            <div className="space-y-1 lg:px-6 min-w-0">
              <span className="text-xs font-semibold text-slate-500 block">
                {selectedLgaObj ? 'Filtered LGA Scope' : 'Active Local Governments'}
              </span>
              <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-950 font-mono tabular-nums break-words">
                <AnimatedCounter
                  value={activeLgasCount}
                  suffix={selectedLgaObj ? ' / 1 Selected' : ' / 31'}
                />
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-800 font-medium">
                {selectedLgaObj ? selectedLgaObj.name : 'Across 3 Senatorial Districts'}
              </p>
            </div>

            <div className="space-y-1 lg:pl-6 min-w-0">
              <span className="text-xs font-semibold text-slate-500 block">
                Capacity Capital Deployed
              </span>
              <div className="text-xl sm:text-2xl lg:text-3xl font-bold text-[#0E6B4D] font-mono tabular-nums break-words">
                <AnimatedCounter value={totalBudget / 1_000_000} prefix="₦" suffix="M" decimals={1} />
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500">
                Direct grassroots investments
              </p>
            </div>
          </div>

          {/* Historical Impact Trend Overlay Trigger Bar */}
          <div className="no-print px-card-pad py-3 bg-[#FAF9F5]/80 border-t border-[#ECEEE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 min-w-0">
              <TrendingUp className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
              <span className="font-semibold text-slate-800">Historical Impact Trend</span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300">·</span>
              <span className="leading-snug">Month-over-month capacity building growth &amp; cumulative citizen trajectory</span>
            </div>

            <button
              type="button"
              onClick={() => {
                setTrendOverlayMetric('activities');
                setIsTrendOverlayOpen(true);
              }}
              className="w-full sm:w-auto justify-center inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-lg bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap text-center shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span>View MoM Trend Overlay</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
            </button>
          </div>
        </div>

        {/* Honest Snapshot / Offline Cache Indicator Bar */}
        {!isDataLoading && (dataSourceMode === 'offline_cache' || dataSourceMode === 'baseline_snapshot') && (
          <div className="px-4 py-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs flex items-center gap-2.5">
            <Info className="w-4 h-4 text-[#B45309] shrink-0" />
            <span className="text-justified">
              {dataSourceMode === 'offline_cache'
                ? 'Offline Cached View: Displaying verified records cached locally while cloud connectivity is unavailable.'
                : 'Reference Snapshot View: Displaying verified 31-LGA baseline dataset pending live database synchronization.'}
            </span>
          </div>
        )}

        {/* Pause-on-Hover Interactive Grassroots Highlights Strip (hidden on small mobile viewports to keep UI calm) */}
        {marqueeItems.length > 0 && (
          <div
            aria-label="Verified grassroots impact stream"
            className="hidden sm:block kinetic-marquee-viewport overflow-hidden bg-white rounded-xl border border-[#E3E6DF] py-2.5"
          >
            <div className="kinetic-marquee-track items-center gap-3 px-3">
              {marqueeItems.map((act, idx) => (
                <button
                  key={`${act.id}-${idx}`}
                  type="button"
                  onClick={() => onViewActivity(act)}
                  className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-lg bg-[#FAF9F5] hover:bg-[#F2F6F3] border border-[#ECEEE8] hover:border-emerald-300 transition-colors text-xs whitespace-nowrap shrink-0 cursor-pointer group"
                >
                  <span className="font-semibold text-[#0E6B4D]">{act.lgaName}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-800 font-medium max-w-[230px] truncate group-hover:text-[#0E6B4D]">
                    {act.title}
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-600">
                    {act.beneficiariesTotal.toLocaleString()} reached
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          3. INTERACTIVE 6-PILLAR SPOTLIGHT STAGE (01. – 06.)
          ===================================================================== */}
      <section id="pillars-section" className="kinetic-snap-section relative overflow-x-clip scroll-mt-24">
        <ParallaxDecorativeField variant="gold-contours" />
        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 space-y-subsection relative z-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#E3E6DF] pb-4">
          <KineticSectionHeader
            kicker="Strategic Mandate · Six Pillars"
            title="Human Capital Development Pillars & Cross-Cutting Enablers"
            description="Select any pillar to inspect live beneficiary reach, demographic balance, and council coverage across the ARISE HCD Blueprint."
            className="max-w-2xl"
          />

          {selectedPillar !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedPillar('all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0E6B4D] text-white text-xs font-semibold hover:bg-[#09523A] transition-colors cursor-pointer whitespace-nowrap self-start md:self-auto"
            >
              Clear Pillar Filter
            </button>
          )}
        </div>

        <ScrollReveal delay={0.06}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-card-gap lg:gap-card-gap-lg items-stretch">
            {/* Left: Numbered Interactive Pillar Selector Rail (5 cols) */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 h-full">
              {pillars.map((p, index) => {
                const isSpotlight = activeSpotlightPillar?.pillar.pillar_code === p.pillar_code;
                const pActs = lgaScopedActivities.filter((a) => a.pillar === p.pillar_code);
                const pBen = pActs.reduce((acc, a) => acc + (a.beneficiariesTotal || 0), 0);
                const color = PILLARS[p.pillar_code]?.color || '#0E6B4D';

                return (
                  <div
                    key={p.pillar_code}
                    onMouseEnter={() => setSpotlightPillarCode(p.pillar_code)}
                    className={`relative flex-1 rounded-xl border transition-all duration-200 flex items-center justify-between gap-2 ${
                      isSpotlight
                        ? 'border-[#0E6B4D] bg-white shadow-md shadow-[#093326]/6'
                        : 'border-[#E3E6DF] bg-white/70 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    {isSpotlight && (
                      <motion.div
                        layoutId="activePillarHighlight"
                        transition={{ duration: 0.25, ease: KINETIC_EASE }}
                        className="absolute inset-0 rounded-xl ring-2 ring-[#0E6B4D]/20 pointer-events-none"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setSpotlightPillarCode(p.pillar_code);
                        if (onOpenPillarDashboard) {
                          onOpenPillarDashboard(p.pillar_code);
                        }
                      }}
                      onFocus={() => setSpotlightPillarCode(p.pillar_code)}
                      className="flex-1 text-left p-3 sm:p-4 cursor-pointer flex items-center justify-between gap-2.5 sm:gap-3 min-w-0 group"
                    >
                      <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-slate-400 tabular-nums shrink-0">
                          0{index + 1}.
                        </span>
                        <div
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: color }}
                        >
                          {renderPillarIcon(p.pillar_code, 'w-4 h-4')}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 group-hover:text-[#0E6B4D] line-clamp-2 sm:truncate leading-snug transition-colors">
                            {p.display_name}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                            <span className="font-mono tabular-nums">{pActs.length} projects</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums font-medium text-slate-700">
                              {pBen.toLocaleString()} reached
                            </span>
                          </div>
                        </div>
                      </div>

                      <ChevronRight
                        className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                          isSpotlight ? 'text-[#0E6B4D] translate-x-0.5' : 'text-slate-300 group-hover:text-[#0E6B4D]'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSpotlightPillarCode(p.pillar_code);
                      }}
                      aria-label={`Quick preview ${p.display_name}`}
                      title="Update Spotlight Preview"
                      className={`mr-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer shrink-0 ${
                        isSpotlight
                          ? 'bg-emerald-50 border-emerald-200 text-[#0E6B4D]'
                          : 'bg-[#FAF9F5] border-[#E3E6DF] text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Preview
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Right: Animated Pillar Spotlight Stage (7 cols) */}
            <div className="lg:col-span-7 flex">
              {activeSpotlightPillar && (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeSpotlightPillar.pillar.pillar_code}
                    initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -10 }}
                    transition={{ duration: 0.26, ease: KINETIC_EASE }}
                    className="w-full bg-white rounded-2xl border border-[#E3E6DF] overflow-hidden flex flex-col justify-between shadow-sm"
                  >
                    {/* Editorial Visual Header with Scroll Parallax & Measured Contrast Scrim */}
                    <div className="relative h-56 sm:h-64 w-full overflow-hidden">
                      <ParallaxLayer
                        offsetY={[-16, 16]}
                        scaleRange={[1.08, 1.14]}
                        className="w-full h-full"
                      >
                        <ShowcaseImage
                          src={activeSpotlightPillar.visual.src}
                          alt={activeSpotlightPillar.visual.alt}
                          fallbackTitle={activeSpotlightPillar.pillar.display_name}
                          className="w-full h-full"
                          imgClassName="transition-transform duration-700 hover:scale-105"
                        />
                      </ParallaxLayer>
                      <div className="absolute inset-0 bg-gradient-to-t from-[#093326]/95 via-[#093326]/48 to-transparent pointer-events-none" />
                      <div className="absolute bottom-3.5 left-4 right-4 sm:bottom-5 sm:left-6 sm:right-6 text-white space-y-1 sm:space-y-1.5">
                        <div className="text-[11px] sm:text-xs font-semibold text-[#F59E0B] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>Active Pillar Spotlight</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {activeSpotlightPillar.councilsCount} Active Councils
                          </span>
                        </div>
                        <h3 className="font-display text-lg sm:text-2xl lg:text-3xl font-bold text-white leading-tight text-balance break-words">
                          {activeSpotlightPillar.pillar.display_name}
                        </h3>
                      </div>
                    </div>

                    {/* Spotlight Body & Live Metrics */}
                    <div className="p-card-pad space-y-subsection flex-1 flex flex-col justify-between">
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed text-justified">
                        {activeSpotlightPillar.pillar.pillar_code === 'agriculture'
                          ? 'Building Human Capital Development in Homes, Communities, Learning Institutions & Workplaces through modern agricultural empowerment and food security skills.'
                          : activeSpotlightPillar.pillar.description ||
                            activeSpotlightPillar.meta?.tagline ||
                            'Targeted grassroots human capital investments tracked across all 31 Local Government Areas.'}
                      </p>

                      {/* 3 Crisp Tabular Metrics */}
                      <div className="grid grid-cols-1 min-[360px]:grid-cols-3 gap-2.5 sm:gap-4 py-3.5 sm:py-4 border-y border-[#ECEEE8]">
                        <div className="min-w-0">
                          <span className="text-[11px] sm:text-xs text-slate-500 block">Beneficiaries</span>
                          <strong className="text-base sm:text-xl lg:text-2xl font-bold text-[#0E6B4D] font-mono tabular-nums block break-words">
                            {activeSpotlightPillar.totalBen.toLocaleString()}
                          </strong>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] sm:text-xs text-slate-500 block">Capital Deployed</span>
                          <strong className="text-base sm:text-xl lg:text-2xl font-bold text-slate-900 font-mono tabular-nums block break-words">
                            ₦{(activeSpotlightPillar.budgetNgn / 1_000_000).toFixed(1)}M
                          </strong>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] sm:text-xs text-slate-500 block">Verified Projects</span>
                          <strong className="text-base sm:text-xl lg:text-2xl font-bold text-slate-900 font-mono tabular-nums block break-words">
                            {activeSpotlightPillar.activitiesCount}
                          </strong>
                        </div>
                      </div>

                      {/* Animated Gender & Youth Proportion Bar */}
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800">
                            Beneficiary Demographic Mix
                          </span>
                          <span className="font-mono tabular-nums text-slate-600">
                            Male {activeSpotlightPillar.malePct}% · Female {activeSpotlightPillar.femalePct}% · Youth {activeSpotlightPillar.youthPct}%
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full overflow-hidden bg-[#ECEEE8] flex">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{ duration: prefersReduced ? 0 : 0.45, ease: KINETIC_EASE }}
                            style={{
                              width: `${activeSpotlightPillar.malePct}%`,
                              transformOrigin: 'left',
                            }}
                            className="bg-[#0E6B4D] h-full"
                          />
                          <motion.div
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: 1 }}
                            transition={{
                              duration: prefersReduced ? 0 : 0.45,
                              delay: 0.08,
                              ease: KINETIC_EASE,
                            }}
                            style={{
                              width: `${activeSpotlightPillar.femalePct}%`,
                              transformOrigin: 'left',
                            }}
                            className="bg-[#D95D39] h-full"
                          />
                        </div>
                      </div>

                      {/* Active Councils + Direct Pillar Dashboard & Registry Actions */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                        <div className="text-xs text-slate-600 min-w-0">
                          {activeSpotlightPillar.topLgas.length > 0 ? (
                            <>
                              <span className="font-semibold text-slate-900">Active in: </span>
                              <span className="break-words">{activeSpotlightPillar.topLgas.join(' · ')}</span>
                            </>
                          ) : (
                            <span>Awaiting newly published council submissions for this pillar.</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPillar(activeSpotlightPillar.pillar.pillar_code);
                              setPortalScope('lga');
                              scrollToSection('registry-section');
                            }}
                            className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#FAF9F5] border border-[#E3E6DF] text-slate-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>Filter Dossiers</span>
                          </button>

                          {onOpenPillarDashboard && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPillarDashboard(activeSpotlightPillar.pillar.pillar_code)
                              }
                              className="flex-1 sm:flex-initial justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <span>Open Pillar Dashboard</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>
        </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          4. SENATORIAL DISTRICT LIVE ANALYTICS STRIP
          ===================================================================== */}
      <section id="districts-section" className="kinetic-snap-section relative overflow-x-clip scroll-mt-24">
        <ParallaxDecorativeField variant="emerald-compass" />
        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 space-y-subsection relative z-10">
        <ScrollReveal>
          <div className="bg-white rounded-2xl border border-[#E3E6DF] p-card-pad sm:p-card-pad-lg shadow-sm">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 sm:pb-6 border-b border-[#ECEEE8]">
              <KineticSectionHeader
                kicker={
                  <span className="inline-flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Regional Distribution · Live Comparison</span>
                  </span>
                }
                title="Senatorial District Performance Pulse"
                description="Compare verified human capital reach across Uyo, Ikot Ekpene, and Eket districts. Click any district card to isolate its verified dossiers."
                className="max-w-2xl"
              />

              {/* Interactive Metric Switcher */}
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 bg-[#FAF9F5] border border-[#E3E6DF] rounded-xl text-[11px] sm:text-xs w-full sm:w-auto max-w-full self-start md:self-auto">
                {(
                  [
                    { id: 'beneficiaries', label: 'Beneficiaries' },
                    { id: 'budget', label: 'Capital (₦M)' },
                    { id: 'projects', label: 'Projects' },
                  ] as const
                ).map((m) => {
                  const active = districtChartMetric === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setDistrictChartMetric(m.id)}
                      className={`relative min-h-[38px] sm:min-h-0 flex items-center justify-center text-center px-2 sm:px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-normal sm:whitespace-nowrap leading-tight cursor-pointer ${
                        active ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="districtMetricActive"
                          transition={{ duration: 0.22, ease: KINETIC_EASE }}
                          className="absolute inset-0 bg-[#0E6B4D] rounded-lg"
                        />
                      )}
                      <span className="relative z-10">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 pt-5 sm:pt-6 items-stretch">
              {/* Recharts Animated District Bar Chart (7 cols) */}
              <div className="lg:col-span-7 h-[215px] sm:h-[260px] w-full flex items-center">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={districtAnalytics}
                    margin={{ top: 12, right: 12, left: -8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE8" vertical={false} />
                    <XAxis
                      dataKey="shortLabel"
                      tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                      axisLine={{ stroke: '#E3E6DF' }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                      width={46}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(14, 107, 77, 0.05)' }}
                      contentStyle={{
                        backgroundColor: '#093326',
                        border: '1px solid rgba(229, 154, 26, 0.5)',
                        borderRadius: '10px',
                        color: '#ffffff',
                        fontSize: '12px',
                      }}
                      formatter={(val: any) => {
                        if (districtChartMetric === 'beneficiaries') {
                          return [`${Number(val).toLocaleString()} citizens`, 'Verified Beneficiaries'];
                        }
                        if (districtChartMetric === 'budget') {
                          return [`₦${Number(val).toFixed(2)}M`, 'Capital Deployed'];
                        }
                        return [`${val} verified projects`, 'Published Dossiers'];
                      }}
                    />
                    <Bar
                      dataKey="metricValue"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={54}
                      isAnimationActive={!prefersReduced}
                    >
                      {districtAnalytics.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Interactive Senatorial District Cards (5 cols) */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-2.5 sm:gap-3">
                {districtAnalytics.map((dist) => {
                  const isActive = districtFilter === dist.id;
                  return (
                    <button
                      key={dist.id}
                      type="button"
                      onClick={() => {
                        setDistrictFilter(isActive ? 'all' : dist.id);
                        setPortalScope('lga');
                        scrollToSection('registry-section');
                      }}
                      className={`w-full flex-1 text-left p-3.5 sm:p-4 rounded-xl border transition-all duration-200 cursor-pointer flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2.5 sm:gap-4 ${
                        isActive
                          ? 'border-[#0E6B4D] bg-[#F2F6F3] shadow-xs'
                          : 'border-[#ECEEE8] bg-[#FAF9F5]/65 hover:bg-[#FAF9F5] hover:border-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: dist.color }}
                          />
                          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{dist.label}</div>
                        </div>
                        <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5 font-mono tabular-nums break-words">
                          {dist.councils} LGAs · {dist.projects} projects · ₦{dist.budgetM.toFixed(1)}M
                        </div>
                      </div>
                      <div className="text-left min-[360px]:text-right shrink-0">
                        <div className="text-sm sm:text-base font-bold text-[#0E6B4D] font-mono tabular-nums">
                          {dist.beneficiaries.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-slate-500">beneficiaries</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          4B. D3.JS LIVELIHOOD IMPACT FLOW (CAPACITY BUILDING -> EMPOWERMENT)
          ===================================================================== */}
      <section
        id="livelihood-flow-section"
        className="kinetic-snap-section relative overflow-x-clip scroll-mt-24"
      >
        <ParallaxDecorativeField variant="gold-contours" />
        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 space-y-subsection relative z-10">
          <KineticSectionHeader
            kicker="Livelihood Transition · D3.js Impact Flow"
            title="From Capacity Building to Economic Empowerment"
            description="Trace how verified citizens across all 31 Local Government Areas transition from targeted HCD capacity building into productive livelihoods, skilled employment, and community enterprise."
          />

          <ScrollReveal delay={0.05}>
            <Suspense
              fallback={
                <div className="bg-white rounded-2xl border border-[#E3E6DF] p-8 text-center text-xs text-slate-500">
                  Loading Livelihood Transition Flow…
                </div>
              }
            >
              <LivelihoodImpactFlow
                publishedActivities={lgaScopedActivities}
                onSelectPillarFilter={(pillarCode) => {
                  setSelectedPillar(pillarCode);
                  setPortalScope('lga');
                  scrollToSection('registry-section');
                }}
                onSelectLgaFocus={(lgaId) => {
                  setSelectedLgaId(lgaId);
                  handleSwitchMapExplorerView('explorer');
                  scrollToSection('map-section');
                }}
              />
            </Suspense>
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          5. UPGRADED AKWA IBOM STATE GEOSPATIAL IMPACT MAP (CENTERPIECE)
          ===================================================================== */}
      <section
        id="map-section"
        className="kinetic-snap-section relative overflow-x-clip scroll-mt-24"
      >
        <ParallaxDecorativeField variant="civic-prism" />
        <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 space-y-subsection relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <KineticSectionHeader
              kicker="Territorial Intelligence · Live Spatial Workbench"
              title="Akwa Ibom State Geospatial Intelligence"
              description="Explore Human Capital Development activities, beneficiaries, investment and performance across all 31 Local Government Areas."
              className="max-w-2xl"
            />

            <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
              {selectedLgaId && mapExplorerView === 'explorer' && (
                <button
                  type="button"
                  onClick={() => setSelectedLgaId(null)}
                  className="text-xs font-semibold text-[#0E6B4D] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Reset to All 31 LGAs
                </button>
              )}

              {/* Two-View Geospatial Switcher: HCD Impact Explorer vs Google Maps */}
              <div
                role="tablist"
                aria-label="Geospatial Intelligence View Mode"
                className="inline-flex items-center gap-1 bg-white border border-[#E3E6DF] p-1 rounded-xl shadow-xs text-xs font-semibold w-full sm:w-auto"
              >
                <button
                  id="tab-hcd-explorer"
                  type="button"
                  role="tab"
                  aria-selected={mapExplorerView === 'explorer'}
                  aria-controls="panel-hcd-explorer"
                  onClick={() => handleSwitchMapExplorerView('explorer')}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      handleSwitchMapExplorerView('google');
                      document.getElementById('tab-google-maps')?.focus();
                    }
                  }}
                  className={`relative flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    mapExplorerView === 'explorer'
                      ? 'text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mapExplorerView === 'explorer' && (
                    <motion.span
                      layoutId="mapExplorerViewActiveBg"
                      transition={{ duration: prefersReduced ? 0 : 0.28, ease: KINETIC_EASE }}
                      className="absolute inset-0 bg-[#0E6B4D] rounded-lg shadow-xs"
                    />
                  )}
                  <MapIcon className="w-3.5 h-3.5 relative z-10 shrink-0" />
                  <span className="relative z-10">HCD Impact Explorer</span>
                </button>

                <button
                  id="tab-google-maps"
                  type="button"
                  role="tab"
                  aria-selected={mapExplorerView === 'google'}
                  aria-controls="panel-google-maps"
                  onClick={() => handleSwitchMapExplorerView('google')}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      handleSwitchMapExplorerView('explorer');
                      document.getElementById('tab-hcd-explorer')?.focus();
                    }
                  }}
                  className={`relative flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    mapExplorerView === 'google'
                      ? 'text-white font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mapExplorerView === 'google' && (
                    <motion.span
                      layoutId="mapExplorerViewActiveBg"
                      transition={{ duration: prefersReduced ? 0 : 0.28, ease: KINETIC_EASE }}
                      className="absolute inset-0 bg-[#093326] rounded-lg shadow-xs"
                    />
                  )}
                  <Globe className="w-3.5 h-3.5 relative z-10 shrink-0" />
                  <span className="relative z-10">Google Maps</span>
                </button>
              </div>
            </div>
          </div>

          <ScrollReveal delay={0.05}>
            {/* Directional Scaling & Pan Stage preserving live map + Recharts layout boxes */}
            <div className="relative overflow-hidden rounded-2xl">
              {/* View 1: HCD Impact Explorer (Default) */}
              <motion.div
                id="panel-hcd-explorer"
                role="tabpanel"
                aria-labelledby="tab-hcd-explorer"
                aria-hidden={mapExplorerView !== 'explorer'}
                inert={mapExplorerView !== 'explorer' ? true : undefined}
                initial={false}
                animate={
                  mapExplorerView === 'explorer'
                    ? { opacity: 1, scale: 1, x: 0 }
                    : prefersReduced
                    ? { opacity: 0, scale: 1, x: 0 }
                    : { opacity: 0, scale: 0.94, x: -48 }
                }
                transition={{ duration: prefersReduced ? 0 : 0.42, ease: KINETIC_EASE }}
                onAnimationComplete={() => setSettledMapView(mapExplorerView)}
                style={{
                  willChange: 'transform, opacity',
                  transformOrigin: 'center center',
                  visibility:
                    mapExplorerView !== 'explorer' && settledMapView === mapExplorerView
                      ? 'hidden'
                      : 'visible',
                }}
                className={
                  mapExplorerView === 'explorer'
                    ? 'relative z-10'
                    : 'pointer-events-none select-none absolute inset-x-0 top-0 -z-10'
                }
              >
                <Suspense
                  fallback={
                    <div className="bg-white rounded-2xl border border-[#E3E6DF] p-12 text-center text-xs text-slate-500">
                      Loading Akwa Ibom Geospatial Intelligence…
                    </div>
                  }
                >
                  <AkwaIbomStateMap
                    activities={activities}
                    selectedLgaId={selectedLgaId}
                    onSelectLga={(id) => setSelectedLgaId(id)}
                    onViewActivity={onViewActivity}
                    onJumpToRegistry={() => {
                      setPortalScope('lga');
                      scrollToSection('registry-section');
                    }}
                  />
                </Suspense>
              </motion.div>

              {/* View 2: Live Google Maps Embed */}
              <motion.div
                id="panel-google-maps"
                role="tabpanel"
                aria-labelledby="tab-google-maps"
                aria-hidden={mapExplorerView !== 'google'}
                inert={mapExplorerView !== 'google' ? true : undefined}
                initial={false}
                animate={
                  mapExplorerView === 'google'
                    ? { opacity: 1, scale: 1, x: 0 }
                    : prefersReduced
                    ? { opacity: 0, scale: 1, x: 0 }
                    : { opacity: 0, scale: 0.94, x: 48 }
                }
                transition={{ duration: prefersReduced ? 0 : 0.42, ease: KINETIC_EASE }}
                onAnimationComplete={() => setSettledMapView(mapExplorerView)}
                style={{
                  willChange: 'transform, opacity',
                  transformOrigin: 'center center',
                  visibility:
                    mapExplorerView !== 'google' && settledMapView === mapExplorerView
                      ? 'hidden'
                      : 'visible',
                }}
                className={
                  mapExplorerView === 'google'
                    ? 'relative z-10'
                    : 'pointer-events-none select-none absolute inset-x-0 top-0 -z-10'
                }
              >
                <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-sm overflow-hidden flex flex-col">
                  <div className="p-4 sm:p-5 border-b border-[#ECEEE8] bg-[#FAF9F5]/85 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#0E6B4D]">Live Geographic Reference</span>
                        <span aria-hidden="true">·</span>
                        <span>Akwa Ibom State, Nigeria</span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                        Akwa Ibom State — Interactive Google Maps View
                      </h3>
                      <p className="text-xs text-slate-600 text-justified">
                        Explore the geographical location and surrounding areas of Akwa Ibom State through Google Maps.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSwitchMapExplorerView('explorer')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E3E6DF] bg-white hover:bg-emerald-50 text-xs font-semibold text-[#0E6B4D] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        <span>31-LGA Explorer</span>
                      </button>

                      <a
                        href="https://maps.app.goo.gl/gkXRv7uwiceE78Jm7"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>

                  <div className="relative w-full h-[400px] sm:h-[480px] lg:h-[600px] bg-[#EFF5F1]">
                    {hasOpenedGoogleMap ? (
                      <iframe
                        src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d817457.601366046!2d7.902136499999998!3d4.993993099999999!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x106813aaebe9c395%3A0xa912ee4d5df08a81!2sAkwa%20Ibom!5e1!3m2!1sen!2sng!4v1796979308679!5m2!1sen!2sng"
                        title="Live Google Map of Akwa Ibom State, Nigeria"
                        loading="lazy"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                        className="w-full h-full border-0 block"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
                        <Globe className="w-7 h-7 text-[#0E6B4D] mb-2" />
                        <span>Initializing live Akwa Ibom Google Maps view…</span>
                      </div>
                    )}
                  </div>

                  <div className="px-4 sm:px-6 py-3 bg-[#FAF9F5] border-t border-[#ECEEE8] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                    <span>
                      Switch back to HCD Impact Explorer anytime for interactive 31-LGA polygons, beneficiary filters, and side-by-side comparison.
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      4.9940°N, 7.9021°E
                    </span>
                  </div>
                </div>
              </motion.div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* =====================================================================
          6. FLUID VERIFIED DOSSIERS & STATE EXECUTIVE REGISTER
          ===================================================================== */}
      <section
        id="registry-section"
        className="kinetic-snap-section relative z-10 max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 space-y-subsection scroll-mt-24"
      >
        <ScrollReveal>
          {/* Scope Selector: 31-LGA Grassroots vs State-Level Executive */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 border-b border-[#E3E6DF] pb-4">
            <div
              role="tablist"
              aria-label="Portal transparency scope"
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1 p-1 bg-white border border-[#E3E6DF] rounded-xl text-xs font-semibold w-full sm:w-auto max-w-full"
            >
              <button
                type="button"
                role="tab"
                aria-selected={portalScope === 'lga'}
                onClick={() => setPortalScope('lga')}
                className={`relative px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-lg transition-colors flex items-center justify-start sm:justify-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap text-left sm:text-center ${
                  portalScope === 'lga' ? 'text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {portalScope === 'lga' && (
                  <motion.span
                    layoutId="registryScopeBg"
                    transition={{ duration: 0.24, ease: KINETIC_EASE }}
                    className="absolute inset-0 bg-[#0E6B4D] rounded-lg shadow-xs"
                  />
                )}
                <Building2 className="w-3.5 h-3.5 relative z-10 shrink-0" />
                <span className="relative z-10">
                  31-LGA Community Projects ({lgaScopedActivities.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={portalScope === 'state'}
                onClick={() => setPortalScope('state')}
                className={`relative px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-lg transition-colors flex items-center justify-start sm:justify-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap text-left sm:text-center ${
                  portalScope === 'state' ? 'text-white font-bold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {portalScope === 'state' && (
                  <motion.span
                    layoutId="registryScopeBg"
                    transition={{ duration: 0.24, ease: KINETIC_EASE }}
                    className="absolute inset-0 bg-[#0E6B4D] rounded-lg shadow-xs"
                  />
                )}
                <Layers className="w-3.5 h-3.5 relative z-10 shrink-0" />
                <span className="relative z-10">
                  State-Level Executive Activities ({publishedStateActivities.length})
                </span>
              </button>
            </div>

            <div className="text-xs text-slate-600 font-medium">
              {portalScope === 'lga'
                ? 'Verified Local Government Grassroots Dossiers'
                : 'Steering Council Meetings, M&E Missions & Partnerships'}
            </div>
          </div>
        </ScrollReveal>

        {/* SECTION 6A: 31-LGA COMMUNITY PROJECTS */}
        {portalScope === 'lga' && (
          <div className="space-y-subsection">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <KineticSectionHeader
                kicker="Grassroots Audit Trail · Open Registry"
                title="Verified Project Dossiers"
                description={
                  <>
                    Showing <strong className="font-mono tabular-nums text-slate-900">{filteredActivities.length}</strong> audited grassroots records with photographic proof and biometric attendance rolls.
                  </>
                }
              />

              {/* Search, District Filter & Grid/List Toggle */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
                <div className="relative w-full sm:w-auto sm:min-w-[230px] flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search community, title, or skill…"
                    className="w-full text-[13px] sm:text-xs pl-9 pr-3 py-2.5 rounded-xl border border-[#E3E6DF] bg-white focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
                  />
                </div>

                <select
                  aria-label="Filter by Senatorial District"
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  className="w-full sm:w-auto max-w-full text-[13px] sm:text-xs px-3 py-2.5 rounded-xl border border-[#E3E6DF] bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D] cursor-pointer"
                >
                  <option value="all">All Senatorial Districts</option>
                  <option value="uyo">Uyo District (North-East)</option>
                  <option value="ikot-ekpene">Ikot Ekpene District (North-West)</option>
                  <option value="eket">Eket District (South)</option>
                </select>

                <select
                  aria-label="Filter by HCD Pillar"
                  value={selectedPillar}
                  onChange={(e) => setSelectedPillar(e.target.value)}
                  className="w-full sm:w-auto max-w-full text-[13px] sm:text-xs px-3 py-2.5 rounded-xl border border-[#E3E6DF] bg-white font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D] cursor-pointer"
                >
                  <option value="all">All 6 Pillars</option>
                  {pillars.map((p) => (
                    <option key={p.pillar_code} value={p.pillar_code}>
                      {p.display_name}
                    </option>
                  ))}
                </select>

                {/* Grid vs List View Switcher */}
                <div className="flex items-center gap-0.5 p-1 bg-white border border-[#E3E6DF] rounded-xl self-end sm:self-auto">
                  <button
                    type="button"
                    aria-label="Grid View"
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-[#0E6B4D] text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Compact List View"
                    onClick={() => setViewMode('list')}
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-[#0E6B4D] text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Dismiss Bar (Functional Interactive Buttons Only) */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-medium">Active filters:</span>
                {selectedLgaObj && (
                  <button
                    type="button"
                    onClick={() => setSelectedLgaId(null)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0E6B4D] border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    <span>LGA: {selectedLgaObj.name}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {selectedPillar !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedPillar('all')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0E6B4D] border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    <span>Pillar: {getPillarDisplayName(selectedPillar)}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                {districtFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setDistrictFilter('all')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0E6B4D] border border-emerald-200 font-semibold hover:bg-emerald-100 cursor-pointer"
                  >
                    <span>District: {districtFilter.toUpperCase()}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLgaId(null);
                    setSelectedPillar('all');
                    setSearchQuery('');
                    setDistrictFilter('all');
                  }}
                  className="text-slate-600 hover:text-slate-950 font-semibold underline underline-offset-2 ml-1 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Empty State or Populated Grid/List */}
            {filteredActivities.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E3E6DF] p-12 text-center space-y-3">
                <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
                <h4 className="font-display text-lg font-bold text-slate-900">
                  No matching verified dossiers found
                </h4>
                <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
                  Adjust your search query, switch pillars, or reset the territorial map selection to explore all published activities.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLgaId(null);
                    setSelectedPillar('all');
                    setSearchQuery('');
                    setDistrictFilter('all');
                  }}
                  className="px-4 py-2.5 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-card-gap lg:gap-card-gap-lg">
                {filteredActivities.map((activity, idx) => {
                  const progressPct =
                    activity.overallProgress !== undefined
                      ? activity.overallProgress
                      : activity.status === 'PUBLISHED'
                      ? 100
                      : 65;

                  return (
                    <KineticActivityCard
                      key={activity.id}
                      animateEntrance
                      delayIndex={idx}
                      className="bg-white rounded-2xl border border-[#E3E6DF] hover:border-[#0E6B4D]/35 overflow-hidden flex flex-col justify-between group"
                    >
                      <div>
                        <ActivityMediaImage
                          media={
                            activity.mediaAssets && activity.mediaAssets.length > 0
                              ? activity.mediaAssets[0]
                              : null
                          }
                          activityTitle={activity.title}
                          pillar={activity.pillar}
                          lgaName={activity.lgaName}
                          community={activity.community}
                          aspectRatioClass="h-48 w-full"
                        />

                        <div className="p-4 sm:p-5 space-y-3 sm:space-y-3.5">
                          {/* Clean Unboxed Metadata */}
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                            <span className="font-semibold text-[#0E6B4D]">
                              {getPillarDisplayName(activity.pillar)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{activity.lgaName}</span>
                            {activity.community && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate max-w-[140px]">{activity.community}</span>
                              </>
                            )}
                          </div>

                          <h3 className="font-display text-base sm:text-lg font-bold text-slate-950 line-clamp-2 min-h-[2.75rem] leading-snug group-hover:text-[#0E6B4D] transition-colors">
                            {activity.title}
                          </h3>

                          {/* Tabular Quantitative Metrics */}
                          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 pt-3 border-t border-[#ECEEE8] text-xs">
                            <div className="min-w-0">
                              <span className="text-[11px] text-slate-500 block">Beneficiaries</span>
                              <strong className="text-base font-bold text-slate-950 font-mono tabular-nums break-words">
                                {activity.beneficiariesTotal.toLocaleString()}
                              </strong>
                              <span className="text-[11px] text-slate-500 block font-mono tabular-nums truncate">
                                M {activity.beneficiariesMale} · F {activity.beneficiariesFemale}
                              </span>
                            </div>

                            <div className="min-w-0">
                              <span className="text-[11px] text-slate-500 block">Capital Deployed</span>
                              <strong className="text-base font-bold text-[#0E6B4D] font-mono tabular-nums break-words">
                                ₦{(activity.budgetNgn / 1_000_000).toFixed(1)}M
                              </strong>
                              <span className="text-[11px] text-slate-500 block truncate">
                                {activity.leadOfficer}
                              </span>
                            </div>
                          </div>

                          {/* Milestone Progress Bar */}
                          <div className="pt-2.5 border-t border-[#ECEEE8] space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-600 font-medium flex items-center gap-1">
                                <Flag className="w-3 h-3 text-[#0E6B4D]" />
                                Milestones ({activity.milestones?.length || 3} Phases)
                              </span>
                              <span className="font-bold text-[#0E6B4D] font-mono tabular-nums">
                                {progressPct}%
                              </span>
                            </div>
                            <div className="w-full bg-[#F2F6F3] rounded-full h-1.5 overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                whileInView={{ scaleX: 1 }}
                                viewport={{ once: true }}
                                transition={{ duration: prefersReduced ? 0 : 0.6, ease: KINETIC_EASE }}
                                style={{ width: `${progressPct}%`, transformOrigin: 'left' }}
                                className="bg-[#0E6B4D] h-1.5 rounded-full"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="px-4 sm:px-5 py-3 sm:py-3.5 bg-[#FAF9F5]/80 border-t border-[#ECEEE8] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onViewActivity(activity)}
                          className="font-bold text-[#0E6B4D] hover:text-[#09523A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>Inspect Dossier & Proof</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onNavigateToLga(activity.lgaId)}
                          className="text-slate-600 hover:text-slate-950 inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <span>LGA Desk</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </KineticActivityCard>
                  );
                })}
              </div>
            ) : (
              /* Compact Registry List View */
              <div className="space-y-3">
                {filteredActivities.map((activity, idx) => (
                  <KineticActivityCard
                    key={activity.id}
                    variant="compact"
                    animateEntrance
                    delayIndex={idx}
                    className="p-4 sm:px-6 bg-white rounded-2xl border border-[#E3E6DF] hover:border-[#0E6B4D]/35 flex flex-col md:flex-row md:items-center justify-between gap-4 group"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#0E6B4D]">{activity.lgaName} LGA</span>
                        <span aria-hidden="true">·</span>
                        <span>{getPillarDisplayName(activity.pillar)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{activity.community}</span>
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-950 group-hover:text-[#0E6B4D] transition-colors line-clamp-2 sm:truncate leading-snug">
                        {activity.title}
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 sm:gap-5 shrink-0 text-xs pt-3 md:pt-0 border-t md:border-t-0 border-[#ECEEE8]">
                      <div className="text-left md:text-right">
                        <span className="text-[11px] text-slate-500 block">Beneficiaries</span>
                        <strong className="font-mono tabular-nums text-slate-900">
                          {activity.beneficiariesTotal.toLocaleString()}
                        </strong>
                      </div>
                      <div className="text-left md:text-right">
                        <span className="text-[11px] text-slate-500 block">Capital</span>
                        <strong className="font-mono tabular-nums text-[#0E6B4D]">
                          ₦{(activity.budgetNgn / 1_000_000).toFixed(1)}M
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => onViewActivity(activity)}
                        className="px-3.5 py-2 rounded-lg bg-[#0E6B4D] hover:bg-[#09523A] text-white font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                    </div>
                  </KineticActivityCard>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SECTION 6B: STATE-LEVEL EXECUTIVE INITIATIVES & RESOLUTIONS */}
        {portalScope === 'state' && (
          <div className="space-y-subsection">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <KineticSectionHeader
                kicker="Executive Register · Official Communiques"
                title="Published State-Level Activities & Resolutions"
                description="Steering Council convocations, M&E missions, and inter-agency partnerships verified for public access."
              />

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full md:w-auto">
                <div className="relative w-full sm:w-auto sm:min-w-[230px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={stateSearchQuery}
                    onChange={(e) => setStateSearchQuery(e.target.value)}
                    placeholder="Search state activity or MDA…"
                    className="w-full text-[13px] sm:text-xs pl-9 pr-3 py-2.5 rounded-xl border border-[#E3E6DF] bg-white focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
                  />
                </div>

                <select
                  aria-label="Filter by state activity category"
                  value={selectedStateCategory}
                  onChange={(e) => setSelectedStateCategory(e.target.value as StateActivityCategory | 'all')}
                  className="w-full sm:w-auto max-w-full text-[13px] sm:text-xs px-3 py-2.5 rounded-xl border border-[#E3E6DF] bg-white font-medium text-slate-700 cursor-pointer"
                >
                  <option value="all">All State Categories</option>
                  <option value="monitoring_evaluation">Monitoring & Evaluation (M&E)</option>
                  <option value="partnerships_stakeholder_engagement">Partnerships & Stakeholder</option>
                  <option value="national_level_engagements">National-Level Engagements</option>
                  <option value="state_hcd_council_meetings">Council Meetings</option>
                  <option value="state_hcd_working_group_activities">Working Group Activities</option>
                  <option value="other_state_level_initiatives">Other State Initiatives</option>
                </select>
              </div>
            </div>

            {isStateLoading ? (
              <div className="bg-white rounded-2xl border border-[#E3E6DF] p-12 text-center text-xs text-slate-500">
                <div className="w-5 h-5 border-2 border-[#0E6B4D] border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                Loading published state activities…
              </div>
            ) : filteredStateActivities.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E3E6DF] p-12 text-center space-y-3">
                <Layers className="w-10 h-10 text-slate-300 mx-auto" />
                <h4 className="font-display text-lg font-bold text-slate-900">
                  No published state-level activities found
                </h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  No executive records currently match your filter criteria.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedStateCategory('all');
                    setStateSearchQuery('');
                  }}
                  className="px-4 py-2 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Clear State Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-card-gap lg:gap-card-gap-lg">
                {filteredStateActivities.map((act, idx) => {
                  const stakeholderCount = Array.isArray(act.participating_stakeholders)
                    ? act.participating_stakeholders.length
                    : 0;
                  const evidenceCount = Array.isArray(act.evidence_files)
                    ? act.evidence_files.length
                    : 0;
                  const associatedActions = publicActionItems.filter((i) => i.activity_id === act.id);

                  return (
                    <KineticActivityCard
                      key={act.id}
                      animateEntrance
                      delayIndex={idx}
                      className="bg-white rounded-2xl border border-[#E3E6DF] hover:border-[#0E6B4D]/35 overflow-hidden flex flex-col justify-between group"
                    >
                      <div className="p-5 space-y-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span className="font-semibold text-[#0E6B4D]">{act.activity_code}</span>
                          <span>{act.activity_date}</span>
                        </div>

                        <div>
                          <div className="text-xs font-semibold text-emerald-800 mb-1">
                            {STATE_CATEGORY_LABELS[act.category]}
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-950 group-hover:text-[#0E6B4D] transition-colors line-clamp-2 min-h-[2.75rem] leading-snug">
                            {act.title}
                          </h3>
                        </div>

                        <div className="space-y-1 text-xs text-slate-600 pt-2.5 border-t border-[#ECEEE8]">
                          <div className="flex items-center gap-1.5 font-medium truncate" title={act.lead_institution}>
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{act.lead_institution}</span>
                          </div>
                          {act.location && (
                            <div className="flex items-center gap-1.5 text-slate-500 text-xs truncate">
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{act.location}</span>
                            </div>
                          )}
                        </div>

                        {act.key_outcomes && (
                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed bg-[#FAF9F5] p-3 rounded-xl border border-[#ECEEE8] content-justified">
                            <strong className="text-slate-800">Outcomes:</strong> {act.key_outcomes}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#ECEEE8] text-xs text-slate-500">
                          {stakeholderCount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {stakeholderCount} Stakeholders
                            </span>
                          )}
                          {evidenceCount > 0 && (
                            <>
                              {stakeholderCount > 0 && <span aria-hidden="true">·</span>}
                              <span className="inline-flex items-center gap-1">
                                <Paperclip className="w-3 h-3" />
                                {evidenceCount} Evidence Files
                              </span>
                            </>
                          )}
                          {associatedActions.length > 0 && (
                            <>
                              {(stakeholderCount > 0 || evidenceCount > 0) && <span aria-hidden="true">·</span>}
                              <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                                <Clock className="w-3 h-3" />
                                {associatedActions.length} Actions
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="px-5 py-3.5 bg-[#FAF9F5]/80 border-t border-[#ECEEE8] flex items-center justify-between text-xs">
                        <button
                          type="button"
                          onClick={() => setInspectedStateActivity(act)}
                          className="font-bold text-[#0E6B4D] hover:text-[#09523A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Inspect Communique & Outcomes</span>
                        </button>
                      </div>
                    </KineticActivityCard>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* =====================================================================
          7. CITIZEN TRANSPARENCY & VERIFICATION ASSURANCE BAND
          ===================================================================== */}
      <section
        id="assurance-section"
        ref={assuranceRef}
        className="kinetic-snap-section relative max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg pt-10 sm:pt-14 lg:pt-16 scroll-mt-24"
      >
        <ScrollReveal>
          <div className="relative overflow-hidden bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#0B402F] text-white rounded-2xl p-card-pad sm:p-card-pad-lg border border-[#E59A1A]/35 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6 shadow-md">
            {/* Scroll-Triggered Decorative Crest Arcs & Luminous Glow */}
            <motion.div
              aria-hidden="true"
              style={
                prefersReduced
                  ? undefined
                  : { y: assuranceDecorY, rotate: assuranceDecorRotate, willChange: 'transform' }
              }
              className="no-print pointer-events-none absolute -right-20 -top-24 w-80 h-80 text-[#F59E0B]/20"
            >
              <svg viewBox="0 0 320 320" fill="none" className="w-full h-full">
                <circle cx="160" cy="160" r="145" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" />
                <circle cx="160" cy="160" r="102" stroke="currentColor" strokeWidth="0.8" />
              </svg>
            </motion.div>
            <motion.div
              aria-hidden="true"
              style={prefersReduced ? undefined : { y: assuranceDecorY, willChange: 'transform' }}
              className="no-print pointer-events-none absolute -left-16 -bottom-24 w-72 h-72 rounded-full bg-radial from-[#E59A1A]/18 via-transparent to-transparent blur-2xl"
            />

            <KineticSectionHeader
              theme="dark"
              headingAs="h3"
              kicker={
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Civil Society & Independent Verification Standard</span>
                </span>
              }
              title="Open Public Reporting Backed by Physical & Geospatial Proof"
              description="Every record published on this portal requires verifiable attendance registries, field photography validated against Akwa Ibom geographic boundaries, and State Executive approval."
              className="relative z-10 max-w-2xl"
            />

            <div className="relative z-10 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={onOpenReportExport}
                className="w-full sm:w-auto justify-center px-4 sm:px-6 py-3 sm:py-3.5 bg-[#E59A1A] hover:bg-[#F59E0B] text-[#093326] rounded-xl text-xs sm:text-sm font-extrabold transition-all shadow-sm active:scale-[0.98] inline-flex items-center gap-2 cursor-pointer whitespace-normal sm:whitespace-nowrap text-center"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Export Public Transparency Brief</span>
              </button>
            </div>
          </div>
        </ScrollReveal>
      </section>

      {/* Desktop Vertical Scroll-Snap Section Navigation Rail */}
      <SectionSnapRail sections={PUBLIC_SNAP_SECTIONS} />

      {/* Public State Activity Inspection Modal */}
      <Suspense fallback={null}>
        {inspectedStateActivity && (
          <PublicStateActivityModal
            activity={inspectedStateActivity}
            actionItems={publicActionItems}
            onClose={() => {
              setInspectedStateActivity(null);
              onClearExternalStateActivity?.();
            }}
          />
        )}

        {/* Recharts Month-over-Month Historical Impact Trend Overlay */}
        {isTrendOverlayOpen && (
          <HistoricalImpactTrendOverlay
            isOpen={isTrendOverlayOpen}
            onClose={() => setIsTrendOverlayOpen(false)}
            activities={lgaScopedActivities}
            initialMetric={trendOverlayMetric}
            allowAllStatuses={false}
            scopeTitle={
              selectedLgaObj
                ? `${selectedLgaObj.name} LGA · Akwa Ibom Transparency Portal`
                : 'Akwa Ibom Public Transparency Portal · 31 LGAs'
            }
          />
        )}
      </Suspense>
    </div>
  );
};

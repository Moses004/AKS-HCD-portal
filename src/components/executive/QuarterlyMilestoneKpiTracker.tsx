import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
} from 'recharts';
import {
  Target,
  Calendar,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Plus,
  Edit3,
  Download,
  Search,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  X,
  Flag,
  Layers,
  Building2,
  Sparkles,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../../data/lgas';
import { supabaseService } from '../../services/supabaseService';
import { escapeCsvRow } from '../../services/stateActivitiesService';
import {
  ExecutiveQuarterlyKpiDefinition,
  ExecutiveQuarterlyMilestoneItem,
  FiscalQuarter,
  FiscalQuarterFilter,
  HCDActivity,
  HCDLgaTargetPerformance,
  MilestoneStatus,
  PillarId,
  ProjectMilestone,
  TargetDirection,
} from '../../types';
import {
  FISCAL_QUARTERS,
  KpiAttainmentStatus,
  LgaQuarterlyMatrixRow,
  UnifiedQuarterlyMilestoneRow,
  buildDefaultQuarterlyKpiDefinitions,
  buildLgaQuarterlyMatrix,
  computeKpiAttainment,
  evaluateQuarterlyKpis,
  flattenQuarterlyMilestones,
  getQuarterDateRange,
  getQuarterFromDate,
} from '../../utils/quarterlyKpiEngine';
import { resolveTargetAchievementTier, resolveTargetUnit } from '../../utils/pillarAnalytics';

interface QuarterlyMilestoneKpiTrackerProps {
  activities: HCDActivity[];
  onViewActivity: (activity: HCDActivity) => void;
  onNavigateToTargets?: () => void;
}

const STORAGE_KEY_KPIS = 'aks_hcd_exec_quarterly_kpis_v1';
const STORAGE_KEY_EXEC_MILESTONES = 'aks_hcd_exec_quarterly_milestones_v1';

const DEFAULT_EXECUTIVE_MILESTONES: ExecutiveQuarterlyMilestoneItem[] = [
  {
    id: 'exec-ms-2026-q1-1',
    title: 'Statewide 31-LGA Q1 HCD Baseline Harmonization & Biometric Registry Audit',
    quarter: 'Q1',
    reportingYear: 2026,
    pillar: 'cross_cutting_enablers',
    lgaId: 'statewide',
    lgaName: 'Statewide (31 LGAs)',
    leadOfficer: 'Dr. Bassey Okon (State HCD Secretariat)',
    targetDate: '2026-03-25',
    completionPercentage: 100,
    status: 'COMPLETED',
    completedDate: '2026-03-22',
    keyDeliverable: 'Signed 31-LGA verified digital beneficiary audit dossier',
    notes: 'Completed ahead of Q1 Cabinet Steering Session.',
    createdAt: '2026-01-10T09:00:00Z',
    updatedAt: '2026-03-22T15:30:00Z',
  },
  {
    id: 'exec-ms-2026-q2-1',
    title: 'Senatorial District Mid-Year Technical & Vocational Skills Accreditation',
    quarter: 'Q2',
    reportingYear: 2026,
    pillar: 'vocational',
    lgaId: 'statewide',
    lgaName: 'Statewide (31 LGAs)',
    leadOfficer: 'Engr. Emem Akpan',
    targetDate: '2026-06-20',
    completionPercentage: 100,
    status: 'COMPLETED',
    completedDate: '2026-06-18',
    keyDeliverable: 'Accredited curriculum certificates across 3 Senatorial hubs',
    createdAt: '2026-04-02T09:00:00Z',
    updatedAt: '2026-06-18T11:20:00Z',
  },
  {
    id: 'exec-ms-2026-q3-1',
    title: 'Rural Primary Healthcare & Maternal Nutrition Cold-Chain Verification',
    quarter: 'Q3',
    reportingYear: 2026,
    pillar: 'health',
    lgaId: 'statewide',
    lgaName: 'Statewide (31 LGAs)',
    leadOfficer: 'Dr. Iniobong Udoh',
    targetDate: '2026-09-25',
    completionPercentage: 80,
    status: 'IN_PROGRESS',
    keyDeliverable: 'Field geo-tagged inspection log for 31 PHC wards',
    createdAt: '2026-07-05T09:00:00Z',
    updatedAt: '2026-09-28T10:00:00Z',
  },
  {
    id: 'exec-ms-2026-q4-1',
    title: 'Annual ARISE HCD Executive Council Impact & Target Reconciliation Brief',
    quarter: 'Q4',
    reportingYear: 2026,
    pillar: 'values_ethics_social_behaviour',
    lgaId: 'statewide',
    lgaName: 'Statewide (31 LGAs)',
    leadOfficer: 'State HCD Cabinet Office',
    targetDate: '2026-12-18',
    completionPercentage: 65,
    status: 'IN_PROGRESS',
    keyDeliverable: '2026 End-of-Year 31-LGA Scorecard & 2027 Target Charter',
    createdAt: '2026-10-03T09:00:00Z',
    updatedAt: '2026-12-01T14:00:00Z',
  },
];

function loadSavedKpis(year: number): ExecutiveQuarterlyKpiDefinition[] {
  const defaults = buildDefaultQuarterlyKpiDefinitions(year);
  try {
    const raw = localStorage.getItem(STORAGE_KEY_KPIS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as ExecutiveQuarterlyKpiDefinition[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
    const forYear = parsed.filter((k) => k.reportingYear === year);
    if (forYear.length === 0) return [...parsed, ...defaults];
    return parsed;
  } catch {
    return defaults;
  }
}

function loadSavedExecMilestones(): ExecutiveQuarterlyMilestoneItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EXEC_MILESTONES);
    if (!raw) return DEFAULT_EXECUTIVE_MILESTONES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_EXECUTIVE_MILESTONES;
  } catch {
    return DEFAULT_EXECUTIVE_MILESTONES;
  }
}

function formatKpiValue(val: number | null, unit: string): string {
  if (val === null || val === undefined || isNaN(val)) return '—';
  if (unit === 'percent') return `${val.toFixed(1)}%`;
  if (unit === 'NGN Millions') return `₦${val.toLocaleString(undefined, { maximumFractionDigits: 1 })}M`;
  return val.toLocaleString(undefined, { maximumFractionDigits: 1 });
}

function getStatusVisuals(status: KpiAttainmentStatus): {
  label: string;
  textClass: string;
  bgClass: string;
  barClass: string;
} {
  switch (status) {
    case 'achieved':
      return {
        label: 'Achieved',
        textClass: 'text-[#0E6B4D]',
        bgClass: 'bg-emerald-50 border-emerald-200 text-[#0E6B4D]',
        barClass: 'bg-[#0E6B4D]',
      };
    case 'on_track':
      return {
        label: 'On Track',
        textClass: 'text-sky-800',
        bgClass: 'bg-sky-50 border-sky-200 text-sky-800',
        barClass: 'bg-sky-600',
      };
    case 'lagging':
      return {
        label: 'Lagging',
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50 border-amber-200 text-amber-800',
        barClass: 'bg-[#E59A1A]',
      };
    case 'critical':
      return {
        label: 'At Risk',
        textClass: 'text-[#B93818]',
        bgClass: 'bg-rose-50 border-rose-200 text-[#B93818]',
        barClass: 'bg-[#D95D39]',
      };
    default:
      return {
        label: status === 'no_target' ? 'No Target' : 'Awaiting Data',
        textClass: 'text-slate-600',
        bgClass: 'bg-slate-50 border-slate-200 text-slate-600',
        barClass: 'bg-slate-400',
      };
  }
}

export const QuarterlyMilestoneKpiTracker: React.FC<QuarterlyMilestoneKpiTrackerProps> = ({
  activities,
  onViewActivity,
  onNavigateToTargets,
}) => {
  const { currentUser } = useAuth();
  const { pillars, getPillarDisplayName, updateActivity, recordAuditEvent } = useData();

  const isStateAdmin =
    currentUser.isAuthenticated && currentUser.isPrivileged && currentUser.role === 'state_admin';

  // Period & View Controls
  const currentYear = new Date().getFullYear();
  const currentQuarter: FiscalQuarter = useMemo(() => {
    const m = new Date().getMonth() + 1;
    return m <= 3 ? 'Q1' : m <= 6 ? 'Q2' : m <= 9 ? 'Q3' : 'Q4';
  }, []);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedQuarter, setSelectedQuarter] = useState<FiscalQuarterFilter>(currentQuarter);
  const [selectedDistrict, setSelectedDistrict] = useState<string>('all');
  const [selectedPillar, setSelectedPillar] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSubView, setActiveSubView] = useState<'kpis' | 'milestones' | 'lgas'>('kpis');

  // Chart & Filter sub-states
  const [chartMode, setChartMode] = useState<'quarters' | 'pillars'>('quarters');
  const [kpiStatusFilter, setKpiStatusFilter] = useState<KpiAttainmentStatus | 'all'>('all');
  const [milestoneStatusFilter, setMilestoneStatusFilter] = useState<
    'all' | 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED' | 'OVERDUE'
  >('all');
  const [milestoneLgaFilter, setMilestoneLgaFilter] = useState<string>('all');
  const [lgaSortField, setLgaSortField] = useState<
    'beneficiaries' | 'milestonesCompleted' | 'milestoneCompletionRate' | 'budgetMillions'
  >('beneficiaries');
  const [showOnlyActiveLgas, setShowOnlyActiveLgas] = useState<boolean>(false);
  const [expandedKpiId, setExpandedKpiId] = useState<string | null>(null);

  // Persistent KPI definitions & Executive Milestones
  const [kpiDefinitions, setKpiDefinitions] = useState<ExecutiveQuarterlyKpiDefinition[]>(() =>
    loadSavedKpis(currentYear)
  );
  const [execMilestones, setExecMilestones] = useState<ExecutiveQuarterlyMilestoneItem[]>(() =>
    loadSavedExecMilestones()
  );

  // Live Supabase Target Performance synchronization
  const [supabasePerf, setSupabasePerf] = useState<HCDLgaTargetPerformance[]>([]);
  const [isLoadingPerf, setIsLoadingPerf] = useState<boolean>(false);
  const [perfLoadError, setPerfLoadError] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // Modals State
  const [kpiModalOpen, setKpiModalOpen] = useState<boolean>(false);
  const [editingKpi, setEditingKpi] = useState<ExecutiveQuarterlyKpiDefinition | null>(null);
  const [selectedLgaTargetsRow, setSelectedLgaTargetsRow] = useState<LgaQuarterlyMatrixRow | null>(null);

  const [milestoneModalOpen, setMilestoneModalOpen] = useState<boolean>(false);
  const [editingMilestoneRow, setEditingMilestoneRow] =
    useState<UnifiedQuarterlyMilestoneRow | null>(null);

  // KPI Form Fields
  const [kpiCode, setKpiCode] = useState<string>('');
  const [kpiTitle, setKpiTitle] = useState<string>('');
  const [kpiPillar, setKpiPillar] = useState<PillarId | 'all'>('all');
  const [kpiUnit, setKpiUnit] = useState<string>('beneficiaries');
  const [kpiDirection, setKpiDirection] = useState<TargetDirection>('higher_is_better');
  const [kpiLeadOwner, setKpiLeadOwner] = useState<string>('State HCD Secretariat');
  const [kpiQ1, setKpiQ1] = useState<string>('0');
  const [kpiQ2, setKpiQ2] = useState<string>('0');
  const [kpiQ3, setKpiQ3] = useState<string>('0');
  const [kpiQ4, setKpiQ4] = useState<string>('0');
  const [kpiManualQ1, setKpiManualQ1] = useState<string>('');
  const [kpiManualQ2, setKpiManualQ2] = useState<string>('');
  const [kpiManualQ3, setKpiManualQ3] = useState<string>('');
  const [kpiManualQ4, setKpiManualQ4] = useState<string>('');
  const [kpiNotes, setKpiNotes] = useState<string>('');

  // Milestone Form Fields
  const [msTitle, setMsTitle] = useState<string>('');
  const [msPillar, setMsPillar] = useState<PillarId>('education');
  const [msLgaId, setMsLgaId] = useState<string>('statewide');
  const [msLeadOfficer, setMsLeadOfficer] = useState<string>('State HCD Secretariat');
  const [msTargetDate, setMsTargetDate] = useState<string>('');
  const [msProgress, setMsProgress] = useState<number>(0);
  const [msStatus, setMsStatus] = useState<MilestoneStatus>('NOT_STARTED');
  const [msDeliverable, setMsDeliverable] = useState<string>('');
  const [isSavingMilestone, setIsSavingMilestone] = useState<boolean>(false);

  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setFeedbackNotice(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setFeedbackNotice(null);
      toastTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Ensure KPI definitions exist whenever year changes
  useEffect(() => {
    setKpiDefinitions((prev) => {
      const hasYear = prev.some((k) => k.reportingYear === selectedYear);
      if (hasYear) return prev;
      const next = [...prev, ...buildDefaultQuarterlyKpiDefinitions(selectedYear)];
      try {
        localStorage.setItem(STORAGE_KEY_KPIS, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, [selectedYear]);

  // Persist KPI definitions
  const persistKpis = useCallback((next: ExecutiveQuarterlyKpiDefinition[]) => {
    setKpiDefinitions(next);
    try {
      localStorage.setItem(STORAGE_KEY_KPIS, JSON.stringify(next));
    } catch {}
  }, []);

  // Persist Executive Milestones
  const persistExecMilestones = useCallback((next: ExecutiveQuarterlyMilestoneItem[]) => {
    setExecMilestones(next);
    try {
      localStorage.setItem(STORAGE_KEY_EXEC_MILESTONES, JSON.stringify(next));
    } catch {}
  }, []);

  // Fetch authoritative target performance from Supabase
  const loadTargetPerformance = useCallback(async () => {
    setIsLoadingPerf(true);
    setPerfLoadError(null);
    try {
      const res = await supabaseService.fetchTargetPerformance({
        reportingYear: selectedYear,
        userSession: currentUser,
      });
      if (res.success && Array.isArray(res.data)) {
        setSupabasePerf(res.data);
        setPerfLoadError(null);
      } else {
        setSupabasePerf([]);
        if (!res.permissionDenied) {
          setPerfLoadError(res.error || 'Target sync failed');
        }
      }
    } catch (err: any) {
      setSupabasePerf([]);
      setPerfLoadError(err?.message || 'Target sync failed');
    } finally {
      setIsLoadingPerf(false);
    }
  }, [selectedYear, currentUser]);

  useEffect(() => {
    loadTargetPerformance();
  }, [loadTargetPerformance]);

  // Escape key closes open modals
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (kpiModalOpen) setKpiModalOpen(false);
        if (milestoneModalOpen) setMilestoneModalOpen(false);
        if (selectedLgaTargetsRow) setSelectedLgaTargetsRow(null);
      }
    };
    if (kpiModalOpen || milestoneModalOpen || selectedLgaTargetsRow) {
      window.addEventListener('keydown', handleKey);
    }
    return () => window.removeEventListener('keydown', handleKey);
  }, [kpiModalOpen, milestoneModalOpen, selectedLgaTargetsRow]);

  // Dynamic available years
  const availableYears = useMemo(() => {
    const set = new Set<number>([currentYear - 1, currentYear, currentYear + 1, 2025, 2026]);
    activities.forEach((a) => {
      const p = getQuarterFromDate(a.completionDate || a.startDate || a.createdAt);
      if (p) set.add(p.year);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [activities, currentYear]);

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Flattened unified milestones (LGA activity phases + Executive council milestones)
  const allMilestones = useMemo(
    () => flattenQuarterlyMilestones(activities, execMilestones, todayIso),
    [activities, execMilestones, todayIso]
  );

  // Year/District/Pillar scoped milestones (across all 4 quarters for the quarter summary & chart)
  const yearScopedMilestones = useMemo(() => {
    return allMilestones.filter((m) => {
      if (m.year !== selectedYear) return false;
      if (
        selectedDistrict !== 'all' &&
        m.senatorialDistrict !== selectedDistrict &&
        m.senatorialDistrict !== 'Statewide Mandate'
      ) {
        return false;
      }
      if (selectedPillar !== 'all' && m.pillar !== selectedPillar) return false;
      return true;
    });
  }, [allMilestones, selectedYear, selectedDistrict, selectedPillar]);

  // Quarter-filtered milestones
  const quarterScopedMilestones = useMemo(() => {
    return yearScopedMilestones.filter((m) => {
      if (selectedQuarter !== 'ALL' && m.quarter !== selectedQuarter) return false;
      if (milestoneLgaFilter !== 'all' && m.lgaId !== milestoneLgaFilter) return false;
      if (milestoneStatusFilter === 'OVERDUE' && !m.isOverdue) return false;
      if (
        milestoneStatusFilter !== 'all' &&
        milestoneStatusFilter !== 'OVERDUE' &&
        m.status !== milestoneStatusFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          m.title.toLowerCase().includes(q) ||
          m.lgaName.toLowerCase().includes(q) ||
          m.activityTitle.toLowerCase().includes(q) ||
          m.keyDeliverable.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    yearScopedMilestones,
    selectedQuarter,
    milestoneLgaFilter,
    milestoneStatusFilter,
    searchQuery,
  ]);

  // Evaluated Quarterly KPI Rows
  const evaluatedKpis = useMemo(
    () =>
      evaluateQuarterlyKpis(
        kpiDefinitions,
        activities,
        allMilestones,
        selectedYear,
        selectedQuarter,
        selectedDistrict,
        selectedPillar
      ),
    [
      kpiDefinitions,
      activities,
      allMilestones,
      selectedYear,
      selectedQuarter,
      selectedDistrict,
      selectedPillar,
    ]
  );

  const visibleKpis = useMemo(() => {
    return evaluatedKpis.filter((row) => {
      if (kpiStatusFilter !== 'all' && row.attainment.status !== kpiStatusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          row.definition.code.toLowerCase().includes(q) ||
          row.definition.title.toLowerCase().includes(q) ||
          row.definition.leadOwner.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [evaluatedKpis, kpiStatusFilter, searchQuery]);

  // 31-LGA Quarterly Matrix
  const lgaMatrix = useMemo(() => {
    const raw = buildLgaQuarterlyMatrix(
      activities,
      allMilestones,
      supabasePerf,
      selectedYear,
      selectedQuarter,
      selectedDistrict,
      selectedPillar
    );

    const filtered = raw.filter((r) => {
      if (
        showOnlyActiveLgas &&
        r.publishedProjects === 0 &&
        r.milestonesTotal === 0 &&
        r.supabaseTargetsCount === 0
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.lgaName.toLowerCase().includes(q) ||
          r.senatorialDistrict.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const va = a[lgaSortField] ?? -1;
      const vb = b[lgaSortField] ?? -1;
      if (vb !== va) return vb - va;
      return a.lgaName.localeCompare(b.lgaName);
    });
  }, [
    activities,
    allMilestones,
    supabasePerf,
    selectedYear,
    selectedQuarter,
    selectedDistrict,
    selectedPillar,
    showOnlyActiveLgas,
    searchQuery,
    lgaSortField,
  ]);

  // Summary Scorecard Metrics
  const scorecardStats = useMemo(() => {
    const rates = evaluatedKpis
      .map((k) => k.attainment.rate)
      .filter((r): r is number => r !== null);
    const avgAttainment =
      rates.length > 0 ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10 : 0;

    const achievedCount = evaluatedKpis.filter((k) => k.attainment.status === 'achieved').length;
    const onTrackCount = evaluatedKpis.filter((k) => k.attainment.status === 'on_track').length;
    const laggingCount = evaluatedKpis.filter((k) => k.attainment.status === 'lagging').length;
    const criticalCount = evaluatedKpis.filter((k) => k.attainment.status === 'critical').length;

    const activeQuarterMs = yearScopedMilestones.filter(
      (m) => selectedQuarter === 'ALL' || m.quarter === selectedQuarter
    );
    const msCompleted = activeQuarterMs.filter((m) => m.status === 'COMPLETED').length;
    const msOverdue = activeQuarterMs.filter((m) => m.isOverdue).length;
    const msRate =
      activeQuarterMs.length > 0
        ? Math.round((msCompleted / activeQuarterMs.length) * 1000) / 10
        : 0;

    const benKpi = evaluatedKpis.find((k) => k.definition.metricKind === 'beneficiaries' && k.definition.pillar === 'all');
    const capKpi = evaluatedKpis.find((k) => k.definition.metricKind === 'budget_millions');
    const lgaKpi = evaluatedKpis.find((k) => k.definition.metricKind === 'active_lgas');

    return {
      avgAttainment,
      totalKpis: evaluatedKpis.length,
      achievedCount,
      onTrackCount,
      laggingCount,
      criticalCount,
      msTotal: activeQuarterMs.length,
      msCompleted,
      msOverdue,
      msRate,
      quarterBeneficiaries: benKpi?.actual ?? 0,
      quarterBeneficiariesTarget: benKpi?.target ?? 0,
      quarterCapitalM: capKpi?.actual ?? 0,
      quarterCapitalTargetM: capKpi?.target ?? 0,
      activeLgas: lgaKpi?.actual ?? 0,
      approvedSupabaseTargets: supabasePerf.filter((p) => p.target_status === 'approved').length,
    };
  }, [evaluatedKpis, yearScopedMilestones, selectedQuarter, supabasePerf]);

  // Quarter-by-Quarter Chart Data (Q1-Q4)
  const quarterlyChartData = useMemo(() => {
    return FISCAL_QUARTERS.map((q) => {
      const qMs = yearScopedMilestones.filter((m) => m.quarter === q.id);
      const completed = qMs.filter((m) => m.status === 'COMPLETED').length;
      const overdue = qMs.filter((m) => m.isOverdue).length;
      const inProgress = qMs.filter((m) => m.status !== 'COMPLETED' && !m.isOverdue).length;

      const qKpis = evaluateQuarterlyKpis(
        kpiDefinitions,
        activities,
        allMilestones,
        selectedYear,
        q.id,
        selectedDistrict,
        selectedPillar
      );
      const rates = qKpis
        .map((k) => k.attainment.rate)
        .filter((r): r is number => r !== null);
      const avgKpiRate =
        rates.length > 0 ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10 : 0;

      return {
        quarter: q.id,
        label: q.label,
        Completed: completed,
        'Active / Planned': inProgress,
        Overdue: overdue,
        totalMs: qMs.length,
        avgKpiRate,
      };
    });
  }, [
    yearScopedMilestones,
    kpiDefinitions,
    activities,
    allMilestones,
    selectedYear,
    selectedDistrict,
    selectedPillar,
  ]);

  // Pillar Chart Data (Selected Quarter)
  const pillarChartData = useMemo(() => {
    return Object.values(PILLARS).map((p) => {
      const scopedActs = activities.filter((a) => {
        if (a.status !== 'PUBLISHED' || a.pillar !== p.id) return false;
        if (selectedDistrict !== 'all') {
          const dist = getLgaById(a.lgaId)?.senatorialDistrict;
          if (dist !== selectedDistrict) return false;
        }
        const parsed = getQuarterFromDate(a.completionDate || a.startDate || a.createdAt);
        if (!parsed || parsed.year !== selectedYear) return false;
        if (selectedQuarter !== 'ALL' && parsed.quarter !== selectedQuarter) return false;
        return true;
      });
      const actualBen = scopedActs.reduce((s, a) => s + (a.beneficiariesTotal || 0), 0);
      const matchingKpi = evaluatedKpis.find((k) => k.definition.pillar === p.id);
      const targetBen = matchingKpi ? matchingKpi.target : 350;

      return {
        pillar: p.name.split(' ')[0],
        fullName: p.name,
        Target: targetBen,
        Actual: actualBen,
        color: p.color,
      };
    });
  }, [activities, selectedDistrict, selectedYear, selectedQuarter, evaluatedKpis]);

  // Priority Watchlist Milestones (Overdue first, then incomplete closest target date)
  const priorityWatchlist = useMemo(() => {
    const scope = yearScopedMilestones.filter(
      (m) => (selectedQuarter === 'ALL' || m.quarter === selectedQuarter) && m.status !== 'COMPLETED'
    );
    return [...scope]
      .sort((a, b) => {
        if (a.isOverdue && !b.isOverdue) return -1;
        if (!a.isOverdue && b.isOverdue) return 1;
        return a.targetDate.localeCompare(b.targetDate);
      })
      .slice(0, 4);
  }, [yearScopedMilestones, selectedQuarter]);

  // Open KPI Create/Edit Modal
  const openKpiModal = (existing?: ExecutiveQuarterlyKpiDefinition) => {
    if (existing) {
      setEditingKpi(existing);
      setKpiCode(existing.code);
      setKpiTitle(existing.title);
      setKpiPillar(existing.pillar);
      setKpiUnit(existing.unit);
      setKpiDirection(existing.direction);
      setKpiLeadOwner(existing.leadOwner);
      setKpiQ1(String(existing.quarterlyTargets.Q1));
      setKpiQ2(String(existing.quarterlyTargets.Q2));
      setKpiQ3(String(existing.quarterlyTargets.Q3));
      setKpiQ4(String(existing.quarterlyTargets.Q4));
      setKpiManualQ1(existing.quarterlyManualActuals?.Q1 !== undefined ? String(existing.quarterlyManualActuals.Q1) : '');
      setKpiManualQ2(existing.quarterlyManualActuals?.Q2 !== undefined ? String(existing.quarterlyManualActuals.Q2) : '');
      setKpiManualQ3(existing.quarterlyManualActuals?.Q3 !== undefined ? String(existing.quarterlyManualActuals.Q3) : '');
      setKpiManualQ4(existing.quarterlyManualActuals?.Q4 !== undefined ? String(existing.quarterlyManualActuals.Q4) : '');
      setKpiNotes(existing.notes || '');
    } else {
      setEditingKpi(null);
      setKpiCode(`KPI-EXEC-${kpiDefinitions.filter((k) => k.reportingYear === selectedYear).length + 1}`);
      setKpiTitle('');
      setKpiPillar('all');
      setKpiUnit('beneficiaries');
      setKpiDirection('higher_is_better');
      setKpiLeadOwner('State HCD Secretariat');
      setKpiQ1('100');
      setKpiQ2('120');
      setKpiQ3('150');
      setKpiQ4('180');
      setKpiManualQ1('');
      setKpiManualQ2('');
      setKpiManualQ3('');
      setKpiManualQ4('');
      setKpiNotes('');
    }
    setKpiModalOpen(true);
  };

  const handleSaveKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStateAdmin || !kpiTitle.trim() || !kpiCode.trim()) return;

    const qTargets: Record<FiscalQuarter, number> = {
      Q1: Math.max(0, Number(kpiQ1) || 0),
      Q2: Math.max(0, Number(kpiQ2) || 0),
      Q3: Math.max(0, Number(kpiQ3) || 0),
      Q4: Math.max(0, Number(kpiQ4) || 0),
    };

    const parseOpt = (s: string): number | undefined => {
      if (s.trim() === '') return undefined;
      const n = Number(s);
      return isNaN(n) ? undefined : n;
    };

    const manualActuals = {
      Q1: parseOpt(kpiManualQ1),
      Q2: parseOpt(kpiManualQ2),
      Q3: parseOpt(kpiManualQ3),
      Q4: parseOpt(kpiManualQ4),
    };

    const now = new Date().toISOString();
    if (editingKpi) {
      const updated = kpiDefinitions.map((k) =>
        k.id === editingKpi.id
          ? {
              ...k,
              code: kpiCode.trim(),
              title: kpiTitle.trim(),
              pillar: kpiPillar,
              unit: kpiUnit.trim() || 'units',
              direction: kpiDirection,
              leadOwner: kpiLeadOwner.trim() || 'State HCD Secretariat',
              quarterlyTargets: qTargets,
              quarterlyManualActuals:
                k.metricKind === 'custom_manual' ? manualActuals : k.quarterlyManualActuals,
              notes: kpiNotes.trim() || undefined,
              updatedAt: now,
            }
          : k
      );
      persistKpis(updated);
      await recordAuditEvent('TARGET_CONFIGURED', {
        activityId: editingKpi.id,
        activityTitle: `${kpiCode.trim()} Quarterly Target (${selectedYear})`,
        lgaId: 'state-level',
        notes: `Updated quarterly KPI targets for "${kpiTitle.trim()}" (${selectedYear}): Q1=${qTargets.Q1}, Q2=${qTargets.Q2}, Q3=${qTargets.Q3}, Q4=${qTargets.Q4} ${kpiUnit}.`,
      });
      showToast(`Quarterly targets updated for ${kpiCode.trim()}.`);
    } else {
      const newKpi: ExecutiveQuarterlyKpiDefinition = {
        id: `kpi-custom-${Date.now()}`,
        code: kpiCode.trim(),
        title: kpiTitle.trim(),
        category: kpiPillar === 'all' ? 'Statewide Outcome' : 'Pillar Delivery',
        pillar: kpiPillar,
        unit: kpiUnit.trim() || 'units',
        direction: kpiDirection,
        metricKind: 'custom_manual',
        reportingYear: selectedYear,
        quarterlyTargets: qTargets,
        quarterlyManualActuals: manualActuals,
        leadOwner: kpiLeadOwner.trim() || 'State HCD Secretariat',
        notes: kpiNotes.trim() || undefined,
        isCustom: true,
        updatedAt: now,
      };
      persistKpis([...kpiDefinitions, newKpi]);
      await recordAuditEvent('TARGET_CONFIGURED', {
        activityId: newKpi.id,
        activityTitle: `${newKpi.code} Quarterly Target (${selectedYear})`,
        lgaId: 'state-level',
        notes: `Created custom quarterly executive KPI "${newKpi.title}" (${newKpi.code}) for FY ${selectedYear}.`,
      });
      showToast(`Created quarterly KPI ${newKpi.code} for FY ${selectedYear}.`);
    }
    setKpiModalOpen(false);
  };

  const handleDeleteCustomKpi = async (kpi: ExecutiveQuarterlyKpiDefinition) => {
    if (!isStateAdmin || !kpi.isCustom) return;
    persistKpis(kpiDefinitions.filter((k) => k.id !== kpi.id));
    await recordAuditEvent('DELETED', {
      activityId: kpi.id,
      activityTitle: `${kpi.code} Quarterly KPI`,
      lgaId: 'state-level',
      notes: `Removed custom quarterly KPI "${kpi.title}" (${kpi.code}).`,
    });
    showToast(`Removed custom KPI ${kpi.code}.`);
  };

  // Open Milestone Create / Edit Modal
  const openMilestoneModal = (row?: UnifiedQuarterlyMilestoneRow) => {
    if (row) {
      setEditingMilestoneRow(row);
      setMsTitle(row.title);
      setMsPillar(row.pillar);
      setMsLgaId(row.lgaId);
      setMsLeadOfficer(row.leadOfficer);
      setMsTargetDate(row.targetDate);
      setMsProgress(row.completionPercentage);
      setMsStatus(row.status);
      setMsDeliverable(row.keyDeliverable);
    } else {
      setEditingMilestoneRow(null);
      const range = getQuarterDateRange(selectedYear, selectedQuarter);
      setMsTitle('');
      setMsPillar(selectedPillar !== 'all' ? (selectedPillar as PillarId) : 'education');
      setMsLgaId('statewide');
      setMsLeadOfficer(currentUser.name || 'State HCD Secretariat');
      setMsTargetDate(range.end);
      setMsProgress(0);
      setMsStatus('NOT_STARTED');
      setMsDeliverable('');
    }
    setMilestoneModalOpen(true);
  };

  const handleProgressSliderChange = (val: number) => {
    const clamped = Math.min(100, Math.max(0, val));
    setMsProgress(clamped);
    if (clamped === 100) setMsStatus('COMPLETED');
    else if (clamped > 0) setMsStatus('IN_PROGRESS');
    else setMsStatus('NOT_STARTED');
  };

  const handleSaveMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isStateAdmin || !msTitle.trim() || !msTargetDate) return;

    const parsedDate = getQuarterFromDate(msTargetDate);
    if (!parsedDate) return;

    setIsSavingMilestone(true);
    try {
      const nowIso = new Date().toISOString();
      const today = nowIso.split('T')[0];

      if (!editingMilestoneRow || editingMilestoneRow.sourceType === 'executive_council') {
        const lgaName =
          msLgaId === 'statewide'
            ? 'Statewide (31 LGAs)'
            : getLgaById(msLgaId)?.name || msLgaId;

        if (editingMilestoneRow) {
          const updated = execMilestones.map((item) =>
            item.id === editingMilestoneRow.milestoneId
              ? {
                  ...item,
                  title: msTitle.trim(),
                  pillar: msPillar,
                  lgaId: msLgaId,
                  lgaName,
                  leadOfficer: msLeadOfficer.trim() || 'State HCD Secretariat',
                  targetDate: msTargetDate,
                  quarter: parsedDate.quarter,
                  reportingYear: parsedDate.year,
                  completionPercentage: msProgress,
                  status: msStatus,
                  completedDate: msStatus === 'COMPLETED' ? item.completedDate || today : undefined,
                  keyDeliverable: msDeliverable.trim() || 'Verified milestone deliverable',
                  updatedAt: nowIso,
                }
              : item
          );
          persistExecMilestones(updated);
          await recordAuditEvent('STATE_ACTIVITY_GOVERNANCE', {
            activityId: editingMilestoneRow.milestoneId,
            activityTitle: msTitle.trim(),
            lgaId: msLgaId,
            notes: `Updated Executive Quarterly Milestone "${msTitle.trim()}" (${parsedDate.quarter} ${parsedDate.year}) to ${msProgress}% (${msStatus}).`,
          });
          showToast(`Executive milestone "${msTitle.trim()}" updated (${msProgress}%).`);
        } else {
          const newItem: ExecutiveQuarterlyMilestoneItem = {
            id: `exec-ms-${Date.now()}`,
            title: msTitle.trim(),
            quarter: parsedDate.quarter,
            reportingYear: parsedDate.year,
            pillar: msPillar,
            lgaId: msLgaId,
            lgaName,
            leadOfficer: msLeadOfficer.trim() || 'State HCD Secretariat',
            targetDate: msTargetDate,
            completionPercentage: msProgress,
            status: msStatus,
            completedDate: msStatus === 'COMPLETED' ? today : undefined,
            keyDeliverable: msDeliverable.trim() || 'Verified milestone deliverable',
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          persistExecMilestones([newItem, ...execMilestones]);
          await recordAuditEvent('STATE_ACTIVITY_GOVERNANCE', {
            activityId: newItem.id,
            activityTitle: newItem.title,
            lgaId: msLgaId,
            notes: `Created Executive Quarterly Milestone "${newItem.title}" due ${msTargetDate} (${parsedDate.quarter} ${parsedDate.year}).`,
          });
          showToast(`Added milestone "${newItem.title}" to ${parsedDate.quarter} ${parsedDate.year}.`);
        }
        setMilestoneModalOpen(false);
        return;
      }

      // Updating an LGA activity milestone through DataContext
      const parentAct = activities.find((a) => a.id === editingMilestoneRow.activityId);
      if (!parentAct) {
        showToast('Parent activity record could not be located.');
        return;
      }

      let updatedMilestones: ProjectMilestone[];
      if (editingMilestoneRow.milestoneId === 'summary' || !parentAct.milestones?.length) {
        updatedMilestones = [
          {
            id: `ms-${parentAct.id}-1`,
            phaseNumber: 1,
            title: msTitle.trim(),
            description: parentAct.projectDescription,
            targetDate: msTargetDate,
            completionPercentage: msProgress,
            status: msStatus,
            completedDate: msStatus === 'COMPLETED' ? today : undefined,
            keyDeliverable: msDeliverable.trim() || 'Verified initiative deliverable',
          },
        ];
      } else {
        updatedMilestones = parentAct.milestones.map((m) =>
          m.id === editingMilestoneRow.milestoneId
            ? {
                ...m,
                title: msTitle.trim(),
                targetDate: msTargetDate,
                completionPercentage: msProgress,
                status: msStatus,
                completedDate: msStatus === 'COMPLETED' ? m.completedDate || today : undefined,
                keyDeliverable: msDeliverable.trim() || m.keyDeliverable,
              }
            : m
        );
      }

      const nextOverall = Math.round(
        updatedMilestones.reduce((s, m) => s + (m.completionPercentage || 0), 0) /
          updatedMilestones.length
      );

      const res = await updateActivity(parentAct.id, {
        milestones: updatedMilestones,
        overallProgress: nextOverall,
      });

      if (res.success) {
        showToast(`Milestone updated for ${parentAct.lgaName} (${msProgress}%).`);
        setMilestoneModalOpen(false);
      } else {
        showToast(res.error || 'Failed to persist milestone update.');
      }
    } finally {
      setIsSavingMilestone(false);
    }
  };

  // CSV Scorecard Export (formula-sanitized)
  const handleExportScorecardCsv = () => {
    const periodLabel = getQuarterDateRange(selectedYear, selectedQuarter).label;
    const headers = [
      'Period',
      'KPI Code',
      'KPI Name',
      'Category',
      'Pillar',
      'Target',
      'Actual',
      'Unit',
      'Attainment (%)',
      'Status',
      'Lead Owner',
    ];

    const rows = visibleKpis.map((row) =>
      escapeCsvRow([
        periodLabel,
        row.definition.code,
        row.definition.title,
        row.definition.category,
        row.definition.pillar === 'all' ? 'All Pillars' : getPillarDisplayName(row.definition.pillar),
        row.target,
        row.actual ?? 'N/A',
        row.definition.unit,
        row.attainment.rate ?? 'N/A',
        row.attainment.statusLabel,
        row.definition.leadOwner,
      ])
    );

    const csv = '\uFEFF' + [escapeCsvRow(headers), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AKS_HCD_Quarterly_KPI_Scorecard_${selectedYear}_${selectedQuarter}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported sanitized CSV scorecard for ${periodLabel}.`);
  };

  const periodRange = getQuarterDateRange(selectedYear, selectedQuarter);

  return (
    <div className="space-y-subsection animate-in fade-in">
      {/* Header & Executive Controls */}
      <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-xs p-card-pad sm:p-card-pad-lg space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0E6B4D]">Executive Performance Governance</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{periodRange.label}</span>
              <span aria-hidden="true">·</span>
              <span>31 Local Government Areas</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight text-balance">
              Quarterly Milestone &amp; KPI Target Tracking
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed text-justified">
              Monitor quarter-by-quarter strategic KPIs, compare verified LGA outputs against approved targets, and manage project phase deliverables across Akwa Ibom State.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
            {onNavigateToTargets && (
              <button
                type="button"
                onClick={onNavigateToTargets}
                className="min-h-[38px] sm:min-h-0 px-3 py-2 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-[#F2F6F3] text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
                <span>Annual Targets</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportScorecardCsv}
              className="min-h-[38px] sm:min-h-0 px-3 py-2 rounded-xl border border-[#E3E6DF] bg-white hover:bg-[#FAF9F5] text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
            >
              <Download className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
              <span>Export CSV</span>
            </button>

            {isStateAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => openMilestoneModal()}
                  className="min-h-[38px] sm:min-h-0 px-3 py-2 rounded-xl border border-[#0E6B4D]/30 bg-[#F2F6F3] hover:bg-emerald-100/70 text-[#093326] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer text-center"
                >
                  <Flag className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
                  <span>Add Milestone</span>
                </button>

                <button
                  type="button"
                  onClick={() => openKpiModal()}
                  className="min-h-[38px] sm:min-h-0 px-3.5 py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer text-center"
                >
                  <Plus className="w-3.5 h-3.5 text-[#FDE68A] shrink-0" />
                  <span>New KPI</span>
                </button>
              </>
            )}
          </div>
        </div>

        {feedbackNotice && (
          <div className="p-3.5 rounded-xl bg-[#F2F6F3] border border-[#0E6B4D]/25 text-[#093326] text-xs font-medium flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-[#0E6B4D] shrink-0" />
              <span className="break-words">{feedbackNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedbackNotice(null)}
              className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
              aria-label="Dismiss notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Interactive Quarter Selector + Cross-Filters */}
        <div className="pt-4 border-t border-[#ECEEE8] flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Fiscal Quarter Segmented Control */}
          <div className="grid grid-cols-3 min-[480px]:flex min-[480px]:flex-wrap items-stretch min-[480px]:items-center gap-1.5 sm:gap-1 p-1.5 sm:p-1 bg-[#FAF9F5] border border-[#E3E6DF] rounded-xl">
            <select
              aria-label="Select Fiscal Year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="col-span-3 min-[480px]:col-span-1 px-2.5 py-2 sm:py-1.5 rounded-lg bg-white border border-[#E3E6DF] text-xs font-bold text-[#093326] font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]/30 cursor-pointer min-[480px]:mr-1"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  FY {yr}
                </option>
              ))}
            </select>

            {FISCAL_QUARTERS.map((q) => {
              const qCount = yearScopedMilestones.filter((m) => m.quarter === q.id).length;
              const isActive = selectedQuarter === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedQuarter(q.id)}
                  className={`min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                    isActive
                      ? 'bg-[#0E6B4D] text-white shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-white/80'
                  }`}
                >
                  <span>{q.id}</span>
                  <span className="hidden sm:inline opacity-80 font-normal">({q.shortRange})</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isActive ? 'text-[#FDE68A]' : 'text-slate-400'
                    }`}
                  >
                    · {qCount}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedQuarter('ALL')}
              className={`col-span-2 min-[480px]:col-span-1 min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center ${
                selectedQuarter === 'ALL'
                  ? 'bg-[#093326] text-white shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-950 hover:bg-white/80'
              }`}
            >
              Full Year
            </button>
          </div>

          {/* District, Pillar & Search Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 xl:max-w-2xl">
            <select
              aria-label="Filter by Senatorial District"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E3E6DF] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]/30 cursor-pointer"
            >
              <option value="all">All Senatorial Districts</option>
              <option value="Uyo (Akwa Ibom North-East)">Uyo (North-East)</option>
              <option value="Ikot Ekpene (Akwa Ibom North-West)">Ikot Ekpene (North-West)</option>
              <option value="Eket (Akwa Ibom South)">Eket (South)</option>
            </select>

            <select
              aria-label="Filter by Strategic Pillar"
              value={selectedPillar}
              onChange={(e) => setSelectedPillar(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E3E6DF] bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]/30 cursor-pointer"
            >
              <option value="all">All 6 Strategic Pillars</option>
              {pillars.map((p) => (
                <option key={p.pillar_code} value={p.pillar_code}>
                  {p.display_name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search KPI, milestone, LGA..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E3E6DF] bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]/30"
              />
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Executive Quarterly Scorecard Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-card-gap">
        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-card-pad space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">Planning Benchmarks (Local)</span>
            <Target className="w-4 h-4 text-[#0E6B4D]" />
          </div>
          <div className="text-2xl font-black text-[#093326] font-mono tabular-nums">
            {scorecardStats.avgAttainment}%
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
            <span className="text-[#0E6B4D] font-semibold">{scorecardStats.achievedCount} achieved</span>
            <span aria-hidden="true">·</span>
            <span>{scorecardStats.totalKpis} council KPIs (local)</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-card-pad space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">Quarterly Milestone Delivery</span>
            <CheckCircle2 className="w-4 h-4 text-[#0E6B4D]" />
          </div>
          <div className="text-2xl font-black text-slate-950 font-mono tabular-nums">
            {scorecardStats.msCompleted} / {scorecardStats.msTotal}
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
            <span className="text-[#0E6B4D] font-semibold">{scorecardStats.msRate}% delivered</span>
            <span aria-hidden="true">·</span>
            <span className={scorecardStats.msOverdue > 0 ? 'text-[#B93818] font-bold' : ''}>
              {scorecardStats.msOverdue} overdue
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-card-pad space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">Quarter Beneficiary Reach</span>
            <Sparkles className="w-4 h-4 text-[#E59A1A]" />
          </div>
          <div className="text-2xl font-black text-slate-950 font-mono tabular-nums">
            {scorecardStats.quarterBeneficiaries.toLocaleString()}
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
            <span>Target {scorecardStats.quarterBeneficiariesTarget.toLocaleString()}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#0E6B4D] font-semibold">
              ₦{scorecardStats.quarterCapitalM.toLocaleString()}M
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E3E6DF] p-card-pad space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold">Council &amp; Catalogue Sync</span>
            <Building2 className="w-4 h-4 text-[#0E6B4D]" />
          </div>
          <div className="text-2xl font-black text-slate-950 font-mono tabular-nums">
            {scorecardStats.activeLgas} / 31 LGAs
          </div>
          <div className="text-xs text-slate-600 flex flex-wrap items-center gap-1.5 font-mono tabular-nums">
            {perfLoadError ? (
              <button
                type="button"
                onClick={loadTargetPerformance}
                className="text-rose-700 hover:text-rose-900 font-semibold underline flex items-center gap-1 cursor-pointer"
                title={perfLoadError}
              >
                <span>Target sync failed · Retry</span>
              </button>
            ) : (
              <span>{scorecardStats.approvedSupabaseTargets} approved targets</span>
            )}
            {isLoadingPerf && (
              <>
                <span aria-hidden="true">·</span>
                <RefreshCw className="w-3 h-3 animate-spin text-[#0E6B4D]" />
              </>
            )}
          </div>
        </div>
      </div>

      {/* 2-Column Analytical Trajectory & Governance Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-card-gap items-stretch">
        {/* Left: Recharts Q1-Q4 Delivery & Pillar Comparison */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E3E6DF] p-card-pad flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-950">
                {chartMode === 'quarters'
                  ? `FY ${selectedYear} Quarterly Milestone Delivery & Attainment`
                  : `${periodRange.label} Pillar Beneficiary Target vs. Actual`}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 text-justified">
                {chartMode === 'quarters'
                  ? 'Click any quarter bar to focus the scorecard and milestone list.'
                  : 'Compares verified beneficiaries against quarterly strategic targets across all 6 HCD pillars.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex items-stretch sm:items-center gap-1 p-1 bg-[#FAF9F5] border border-[#E3E6DF] rounded-lg text-xs w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setChartMode('quarters')}
                className={`px-2.5 py-2 sm:py-1 rounded-md font-semibold transition-colors cursor-pointer text-center ${
                  chartMode === 'quarters'
                    ? 'bg-white text-[#093326] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Q1–Q4 Trajectory
              </button>
              <button
                type="button"
                onClick={() => setChartMode('pillars')}
                className={`px-2.5 py-2 sm:py-1 rounded-md font-semibold transition-colors cursor-pointer text-center ${
                  chartMode === 'pillars'
                    ? 'bg-white text-[#093326] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pillar Targets
              </button>
            </div>
          </div>

          <div className="h-[250px] w-full" data-print-chart="true">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'quarters' ? (
                <BarChart
                  data={quarterlyChartData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  onClick={(state) => {
                    if (state && state.activeLabel) {
                      const q = state.activeLabel as FiscalQuarter;
                      if (['Q1', 'Q2', 'Q3', 'Q4'].includes(q)) {
                        setSelectedQuarter(q);
                      }
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE8" vertical={false} />
                  <XAxis
                    dataKey="quarter"
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: '#E3E6DF' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#093326',
                      border: '1px solid #0E6B4D',
                      borderRadius: '10px',
                      color: '#FAF9F5',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar
                    dataKey="Completed"
                    stackId="ms"
                    fill="#0E6B4D"
                    radius={[0, 0, 0, 0]}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="Active / Planned"
                    stackId="ms"
                    fill="#E59A1A"
                    radius={[0, 0, 0, 0]}
                    className="cursor-pointer"
                  />
                  <Bar
                    dataKey="Overdue"
                    stackId="ms"
                    fill="#D95D39"
                    radius={[4, 4, 0, 0]}
                    className="cursor-pointer"
                  />
                </BarChart>
              ) : (
                <BarChart
                  data={pillarChartData}
                  margin={{ top: 10, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#ECEEE8" vertical={false} />
                  <XAxis
                    dataKey="pillar"
                    tick={{ fill: '#334155', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: '#E3E6DF' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#093326',
                      border: '1px solid #0E6B4D',
                      borderRadius: '10px',
                      color: '#FAF9F5',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar dataKey="Target" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Actual" radius={[4, 4, 0, 0]}>
                    {pillarChartData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Attainment Distribution + Priority Watchlist */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E3E6DF] p-card-pad flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">KPI Health Breakdown</h3>
              {kpiStatusFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setKpiStatusFilter('all')}
                  className="text-xs font-semibold text-[#0E6B4D] hover:underline cursor-pointer"
                >
                  Clear Filter
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
              {(
                [
                  { key: 'achieved', label: 'Achieved', count: scorecardStats.achievedCount, cls: 'text-[#0E6B4D] border-emerald-200 bg-emerald-50/60' },
                  { key: 'on_track', label: 'On Track', count: scorecardStats.onTrackCount, cls: 'text-sky-800 border-sky-200 bg-sky-50/60' },
                  { key: 'lagging', label: 'Lagging', count: scorecardStats.laggingCount, cls: 'text-amber-800 border-amber-200 bg-amber-50/60' },
                  { key: 'critical', label: 'At Risk', count: scorecardStats.criticalCount, cls: 'text-[#B93818] border-rose-200 bg-rose-50/60' },
                ] as const
              ).map((item) => {
                const selected = kpiStatusFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setKpiStatusFilter(selected ? 'all' : item.key);
                      setActiveSubView('kpis');
                    }}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      item.cls
                    } ${selected ? 'ring-2 ring-[#0E6B4D]' : 'hover:opacity-90'}`}
                  >
                    <div className="text-[11px] font-semibold">{item.label}</div>
                    <div className="text-lg font-black font-mono tabular-nums mt-0.5">
                      {item.count}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[#ECEEE8] space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-800">
                Priority Milestone Watchlist ({periodRange.label})
              </h4>
              <button
                type="button"
                onClick={() => setActiveSubView('milestones')}
                className="text-xs font-semibold text-[#0E6B4D] hover:underline cursor-pointer"
              >
                View All
              </button>
            </div>

            {priorityWatchlist.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#ECEEE8] text-xs text-slate-600 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#0E6B4D] shrink-0" />
                <span>All scheduled milestones in {periodRange.label} are completed.</span>
              </div>
            ) : (
              <div className="divide-y divide-[#ECEEE8]">
                {priorityWatchlist.map((m) => (
                  <div
                    key={m.uid}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{m.title}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 font-mono tabular-nums">
                        <span className={m.isOverdue ? 'text-[#B93818] font-bold' : ''}>
                          {m.isOverdue ? 'Overdue' : 'Due'} {m.targetDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-sans truncate">{m.lgaName}</span>
                      </div>
                    </div>
                    {isStateAdmin ? (
                      <button
                        type="button"
                        onClick={() => openMilestoneModal(m)}
                        className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-[#F2F6F3] text-[#093326] font-semibold shrink-0 cursor-pointer"
                      >
                        {m.completionPercentage}%
                      </button>
                    ) : (
                      <span className="font-mono font-bold text-slate-700 tabular-nums shrink-0">
                        {m.completionPercentage}%
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Sub-View Segmented Bar */}
      <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-xs overflow-hidden">
        <div className="px-card-pad py-3.5 border-b border-[#ECEEE8] bg-[#FAF9F5] flex flex-wrap items-center justify-between gap-3">
          <div className="grid grid-cols-1 min-[520px]:grid-cols-3 sm:inline-flex items-stretch gap-1 p-1 bg-white border border-[#E3E6DF] rounded-xl text-xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveSubView('kpis')}
              className={`min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap text-center leading-tight ${
                activeSubView === 'kpis'
                  ? 'bg-[#0E6B4D] text-white font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              KPI Target Scorecard ({visibleKpis.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('milestones')}
              className={`min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap text-center leading-tight ${
                activeSubView === 'milestones'
                  ? 'bg-[#0E6B4D] text-white font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              Quarterly Milestones ({quarterScopedMilestones.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('lgas')}
              className={`min-h-[38px] sm:min-h-0 px-3 sm:px-3.5 py-2 sm:py-1.5 rounded-lg font-semibold transition-colors cursor-pointer whitespace-normal sm:whitespace-nowrap text-center leading-tight ${
                activeSubView === 'lgas'
                  ? 'bg-[#0E6B4D] text-white font-bold shadow-2xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              31-LGA Quarterly Matrix ({lgaMatrix.length})
            </button>
          </div>

          {activeSubView === 'milestones' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {milestoneLgaFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setMilestoneLgaFilter('all')}
                  className="px-2.5 py-1 rounded-lg bg-[#F2F6F3] border border-[#0E6B4D]/25 text-[#093326] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <span>LGA: {getLgaById(milestoneLgaFilter)?.name || milestoneLgaFilter}</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'COMPLETED', label: 'Completed' },
                  { id: 'IN_PROGRESS', label: 'In Progress' },
                  { id: 'NOT_STARTED', label: 'Not Started' },
                  { id: 'OVERDUE', label: 'Overdue' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setMilestoneStatusFilter(st.id)}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                    milestoneStatusFilter === st.id
                      ? 'bg-[#093326] text-white border-[#093326]'
                      : 'bg-white text-slate-600 border-[#E3E6DF] hover:bg-slate-50'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}

          {activeSubView === 'lgas' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowOnlyActiveLgas((s) => !s)}
                className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  showOnlyActiveLgas
                    ? 'bg-[#093326] text-white border-[#093326]'
                    : 'bg-white text-slate-700 border-[#E3E6DF]'
                }`}
              >
                {showOnlyActiveLgas ? 'Showing Active Councils' : 'Show Active Only'}
              </button>
              <select
                aria-label="Sort 31-LGA matrix"
                value={lgaSortField}
                onChange={(e) => setLgaSortField(e.target.value as typeof lgaSortField)}
                className="px-2.5 py-1.5 rounded-lg border border-[#E3E6DF] bg-white text-slate-800 font-semibold cursor-pointer"
              >
                <option value="beneficiaries">Sort: Beneficiaries</option>
                <option value="milestonesCompleted">Sort: Milestones Done</option>
                <option value="milestoneCompletionRate">Sort: Delivery Rate</option>
                <option value="budgetMillions">Sort: Capital (₦M)</option>
              </select>
            </div>
          )}
        </div>

        {/* SUB-VIEW 1: KPI TARGET SCORECARD */}
        {activeSubView === 'kpis' && (
          <div>
            {visibleKpis.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Target className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-800">No Matching Quarterly KPIs</p>
                <p className="text-xs text-slate-500">
                  Adjust the search query, pillar selection, or status filter above.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards for KPI Target Scorecard */}
                <div className="md:hidden divide-y divide-[#ECEEE8]">
                  {visibleKpis.map((row) => {
                    const vis = getStatusVisuals(row.attainment.status);
                    const isExpanded = expandedKpiId === row.definition.id;
                    const barWidth = Math.min(100, Math.max(0, row.attainment.rate ?? 0));

                    return (
                      <div key={`mobile-kpi-${row.definition.id}`} className="p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedKpiId(isExpanded ? null : row.definition.id)
                            }
                            className="flex items-start gap-2 text-left min-w-0 flex-1 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4 text-[#0E6B4D] shrink-0 mt-0.5" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-slate-950 leading-snug break-words">
                                {row.definition.title}
                              </div>
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1 mt-0.5">
                                <span className="font-mono font-semibold text-slate-700">
                                  {row.definition.code}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {row.definition.pillar === 'all'
                                    ? 'Statewide'
                                    : getPillarDisplayName(row.definition.pillar)}
                                </span>
                              </div>
                            </div>
                          </button>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${vis.bgClass}`}
                          >
                            <span>{vis.label}</span>
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-[#FAF9F5] p-2.5 rounded-xl border border-[#ECEEE8] text-[11px]">
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-500 block">Target</span>
                            <strong className="font-mono text-slate-800 tabular-nums">
                              {formatKpiValue(row.target, row.definition.unit)}
                            </strong>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-500 block">Actual</span>
                            <strong className="font-mono text-slate-950 tabular-nums">
                              {formatKpiValue(row.actual, row.definition.unit)}
                            </strong>
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-slate-500 block">Attainment</span>
                            <strong className={`font-mono tabular-nums ${vis.textClass}`}>
                              {row.attainment.rate !== null ? `${row.attainment.rate}%` : '—'}
                            </strong>
                          </div>
                        </div>

                        <div className="w-full h-1.5 rounded-full bg-[#ECEEE8] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${vis.barClass}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-500 truncate">Owner: {row.definition.leadOwner}</span>
                          <div className="flex items-center gap-1.5">
                            {isStateAdmin && (
                              <button
                                type="button"
                                onClick={() => openKpiModal(row.definition)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:bg-[#F2F6F3] text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3 text-[#0E6B4D]" />
                                <span>Adjust Targets</span>
                              </button>
                            )}
                            {isStateAdmin && row.definition.isCustom && (
                              <button
                                type="button"
                                onClick={() => handleDeleteCustomKpi(row.definition)}
                                className="h-8 w-8 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 flex items-center justify-center cursor-pointer"
                                title="Delete custom KPI"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="p-3 rounded-xl bg-[#FAF9F5] border border-[#E3E6DF] space-y-3">
                            <div className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                              FY {selectedYear} Q1–Q4 Trajectory
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              {FISCAL_QUARTERS.map((q) => {
                                const qEval = evaluateQuarterlyKpis(
                                  [row.definition],
                                  activities,
                                  allMilestones,
                                  selectedYear,
                                  q.id,
                                  selectedDistrict,
                                  selectedPillar
                                )[0];
                                return (
                                  <button
                                    key={`m-${q.id}`}
                                    type="button"
                                    onClick={() => setSelectedQuarter(q.id)}
                                    className={`p-2 rounded-lg border text-left cursor-pointer ${
                                      selectedQuarter === q.id
                                        ? 'bg-white border-[#0E6B4D]'
                                        : 'bg-white border-[#E3E6DF]'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between text-[11px] font-bold">
                                      <span>{q.id}</span>
                                      <span className="font-mono text-[#0E6B4D]">
                                        {qEval?.attainment.rate !== null ? `${qEval.attainment.rate}%` : '—'}
                                      </span>
                                    </div>
                                    <div className="text-xs font-mono font-bold text-slate-950 mt-0.5">
                                      {formatKpiValue(qEval?.actual ?? null, row.definition.unit)}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table for KPI Target Scorecard */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAF9F5] text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-[#E3E6DF]">
                      <tr>
                        <th className="py-3 px-4">KPI &amp; Ownership</th>
                        <th className="py-3 px-3">Pillar</th>
                        <th className="py-3 px-3 text-right">Target</th>
                        <th className="py-3 px-3 text-right">Actual</th>
                        <th className="py-3 px-3 text-right">Attainment</th>
                        <th className="py-3 px-3 text-right">QoQ Change</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEE8]">
                      {visibleKpis.map((row) => {
                        const vis = getStatusVisuals(row.attainment.status);
                        const isExpanded = expandedKpiId === row.definition.id;
                        const barWidth = Math.min(100, Math.max(0, row.attainment.rate ?? 0));

                        return (
                          <React.Fragment key={row.definition.id}>
                            <tr className="hover:bg-[#FAF9F5]/80 transition-colors">
                              <td className="py-3 px-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedKpiId(isExpanded ? null : row.definition.id)
                                  }
                                  className="flex items-start gap-2 text-left cursor-pointer group"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="w-4 h-4 text-[#0E6B4D] shrink-0 mt-0.5" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#0E6B4D] shrink-0 mt-0.5" />
                                  )}
                                  <div>
                                    <div className="font-bold text-slate-950 group-hover:text-[#0E6B4D] transition-colors">
                                      {row.definition.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                                      <span className="font-mono font-semibold text-slate-700">
                                        {row.definition.code}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>{row.definition.leadOwner}</span>
                                    </div>
                                  </div>
                                </button>
                              </td>
                              <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                                {row.definition.pillar === 'all'
                                  ? 'Statewide'
                                  : getPillarDisplayName(row.definition.pillar)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                                {formatKpiValue(row.target, row.definition.unit)}
                              </td>
                              <td className="py-3 px-3 text-right font-mono font-bold text-slate-950 tabular-nums whitespace-nowrap">
                                {formatKpiValue(row.actual, row.definition.unit)}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex flex-col items-end gap-1 min-w-[84px]">
                                  <span className={`font-mono font-bold tabular-nums ${vis.textClass}`}>
                                    {row.attainment.rate !== null ? `${row.attainment.rate}%` : '—'}
                                  </span>
                                  <div className="w-20 h-1.5 rounded-full bg-[#ECEEE8] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${vis.barClass}`}
                                      style={{ width: `${barWidth}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                {row.qoqDeltaPct !== null ? (
                                  <span
                                    className={`inline-flex items-center gap-0.5 font-semibold ${
                                      row.qoqDeltaPct >= 0 ? 'text-[#0E6B4D]' : 'text-[#B93818]'
                                    }`}
                                  >
                                    {row.qoqDeltaPct >= 0 ? (
                                      <ArrowUpRight className="w-3.5 h-3.5" />
                                    ) : (
                                      <ArrowDownRight className="w-3.5 h-3.5" />
                                    )}
                                    {row.qoqDeltaPct >= 0 ? `+${row.qoqDeltaPct}%` : `${row.qoqDeltaPct}%`}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${vis.bgClass}`}
                                >
                                  {row.attainment.status === 'achieved' && (
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  )}
                                  {row.attainment.status === 'on_track' && (
                                    <Clock className="w-3 h-3 shrink-0" />
                                  )}
                                  {(row.attainment.status === 'lagging' ||
                                    row.attainment.status === 'critical') && (
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                  )}
                                  <span>{vis.label}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {isStateAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => openKpiModal(row.definition)}
                                      className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:bg-[#F2F6F3] text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                      title="Configure Q1–Q4 target values"
                                    >
                                      <Edit3 className="w-3 h-3 text-[#0E6B4D]" />
                                      <span>Adjust</span>
                                    </button>
                                  )}
                                  {isStateAdmin && row.definition.isCustom && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteCustomKpi(row.definition)}
                                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                                      title="Delete custom KPI"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>

                            {/* Expanded Q1-Q4 Trajectory & Top Contributing LGAs Drawer */}
                            {isExpanded && (
                              <tr className="bg-[#FAF9F5]">
                                <td colSpan={8} className="px-6 py-4 border-b border-[#E3E6DF]">
                                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                                    <div className="lg:col-span-7 space-y-2">
                                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                                        FY {selectedYear} Quarterly Target Trajectory ({row.definition.unit})
                                      </div>
                                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {FISCAL_QUARTERS.map((q) => {
                                          const qEval = evaluateQuarterlyKpis(
                                            [row.definition],
                                            activities,
                                            allMilestones,
                                            selectedYear,
                                            q.id,
                                            selectedDistrict,
                                            selectedPillar
                                          )[0];
                                          return (
                                            <button
                                              key={q.id}
                                              type="button"
                                              onClick={() => setSelectedQuarter(q.id)}
                                              className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                                selectedQuarter === q.id
                                                  ? 'bg-white border-[#0E6B4D] ring-1 ring-[#0E6B4D]/30'
                                                  : 'bg-white border-[#E3E6DF] hover:border-[#0E6B4D]/40'
                                              }`}
                                            >
                                              <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                                                <span>{q.id}</span>
                                                <span className="font-mono text-[#0E6B4D] tabular-nums">
                                                  {qEval?.attainment.rate !== null
                                                    ? `${qEval.attainment.rate}%`
                                                    : '—'}
                                                </span>
                                              </div>
                                              <div className="text-xs font-mono font-bold text-slate-950 mt-1 tabular-nums">
                                                {formatKpiValue(qEval?.actual ?? null, row.definition.unit)}
                                              </div>
                                              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                                                Target: {formatKpiValue(qEval?.target ?? 0, row.definition.unit)}
                                              </div>
                                            </button>
                                          );
                                        })}
                                      </div>
                                      {row.definition.notes && (
                                        <p className="text-[11px] text-slate-600 pt-1 content-justified">
                                          {row.definition.notes}
                                        </p>
                                      )}
                                    </div>

                                    <div className="lg:col-span-5 space-y-2">
                                      <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                                        Top Contributing LGAs ({periodRange.label})
                                      </div>
                                      {row.contributingLgas.length === 0 ? (
                                        <div className="p-3 rounded-xl bg-white border border-[#E3E6DF] text-xs text-slate-500">
                                          No LGA-level activity records attributed for this slice yet.
                                        </div>
                                      ) : (
                                        <div className="bg-white rounded-xl border border-[#E3E6DF] divide-y divide-[#ECEEE8]">
                                          {row.contributingLgas.slice(0, 4).map((c) => (
                                            <div
                                              key={c.lgaId}
                                              className="px-3 py-1.5 flex items-center justify-between text-xs"
                                            >
                                              <span className="font-semibold text-slate-800">
                                                {c.lgaName}
                                              </span>
                                              <span className="font-mono font-bold text-[#0E6B4D] tabular-nums">
                                                {formatKpiValue(c.value, row.definition.unit)}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* SUB-VIEW 2: QUARTERLY MILESTONE TRACKER */}
        {activeSubView === 'milestones' && (
          <div>
            {quarterScopedMilestones.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-800">
                  No Milestones Scheduled for {periodRange.label}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Switch fiscal quarters above, broaden status filters, or add a new Executive Council quarterly milestone.
                </p>
                {isStateAdmin && (
                  <button
                    type="button"
                    onClick={() => openMilestoneModal()}
                    className="px-4 py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add {selectedQuarter === 'ALL' ? '' : selectedQuarter} Milestone</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards for Milestones */}
                <div className="md:hidden divide-y divide-[#ECEEE8]">
                  {quarterScopedMilestones.map((m) => {
                    const parentActivity =
                      m.sourceType === 'lga_project'
                        ? activities.find((a) => a.id === m.activityId)
                        : undefined;

                    return (
                      <div key={`mobile-ms-${m.uid}`} className="p-3.5 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-mono text-[11px] tabular-nums">
                            <span className="font-bold text-slate-900">{m.targetDate}</span>
                            <span className="text-slate-400"> · {m.quarter}</span>
                            {m.isOverdue && (
                              <span className="text-[#B93818] font-bold ml-1.5">· Overdue</span>
                            )}
                          </div>
                          {m.status === 'COMPLETED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-[#0E6B4D] text-[10px] font-semibold shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Completed</span>
                            </span>
                          ) : m.isOverdue ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-[#B93818] text-[10px] font-semibold shrink-0">
                              <AlertTriangle className="w-3 h-3" />
                              <span>Overdue</span>
                            </span>
                          ) : m.status === 'IN_PROGRESS' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-semibold shrink-0">
                              <Clock className="w-3 h-3" />
                              <span>In Progress</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-600 text-[10px] font-semibold shrink-0">
                              <Calendar className="w-3 h-3" />
                              <span>Scheduled</span>
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="font-bold text-slate-950 leading-snug break-words">{m.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{m.keyDeliverable}</div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-800">{m.lgaName}</span>
                          <span>·</span>
                          <span>{getPillarDisplayName(m.pillar)}</span>
                          <span>·</span>
                          <span>{m.leadOfficer}</span>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-1">
                          <div className="flex-1 flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-[#ECEEE8] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  m.status === 'COMPLETED'
                                    ? 'bg-[#0E6B4D]'
                                    : m.isOverdue
                                    ? 'bg-[#D95D39]'
                                    : 'bg-[#E59A1A]'
                                }`}
                                style={{ width: `${m.completionPercentage}%` }}
                              />
                            </div>
                            <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                              {m.completionPercentage}%
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isStateAdmin && (
                              <button
                                type="button"
                                onClick={() => openMilestoneModal(m)}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:bg-[#F2F6F3] text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3 text-[#0E6B4D]" />
                                <span>Update</span>
                              </button>
                            )}
                            {parentActivity && (
                              <button
                                type="button"
                                onClick={() => onViewActivity(parentActivity)}
                                className="h-8 w-8 rounded-lg border border-[#E3E6DF] bg-white hover:bg-slate-50 text-slate-600 flex items-center justify-center cursor-pointer"
                                title="Inspect parent project dossier"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table for Milestones */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-[#FAF9F5] text-slate-600 font-bold uppercase text-[10px] tracking-wider border-b border-[#E3E6DF]">
                      <tr>
                        <th className="py-3 px-4">Target Date</th>
                        <th className="py-3 px-3">Milestone &amp; Deliverable</th>
                        <th className="py-3 px-3">Jurisdiction</th>
                        <th className="py-3 px-3">Pillar</th>
                        <th className="py-3 px-3 text-right">Progress</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEEE8]">
                      {quarterScopedMilestones.map((m) => {
                        const parentActivity =
                          m.sourceType === 'lga_project'
                            ? activities.find((a) => a.id === m.activityId)
                            : undefined;

                        return (
                          <tr key={m.uid} className="hover:bg-[#FAF9F5]/80 transition-colors">
                            <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                              <div className="font-bold text-slate-900">{m.targetDate}</div>
                              <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                <span>{m.quarter}</span>
                                {m.isOverdue && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#B93818] font-bold">Overdue</span>
                                  </>
                                )}
                              </div>
                            </td>

                            <td className="py-3 px-3 max-w-md">
                              <div className="font-bold text-slate-950 leading-snug">{m.title}</div>
                              <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-1">
                                {m.keyDeliverable}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span>{m.activityTitle}</span>
                                <span aria-hidden="true">·</span>
                                <span>{m.leadOfficer}</span>
                              </div>
                            </td>

                            <td className="py-3 px-3 whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{m.lgaName}</div>
                              <div className="text-[11px] text-slate-500">
                                {m.senatorialDistrict.split(' ')[0]}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {getPillarDisplayName(m.pillar)}
                            </td>

                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1">
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                  {m.completionPercentage}%
                                </span>
                                <div className="w-20 h-1.5 rounded-full bg-[#ECEEE8] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      m.status === 'COMPLETED'
                                        ? 'bg-[#0E6B4D]'
                                        : m.isOverdue
                                        ? 'bg-[#D95D39]'
                                        : 'bg-[#E59A1A]'
                                    }`}
                                    style={{ width: `${m.completionPercentage}%` }}
                                  />
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-3 whitespace-nowrap">
                              {m.status === 'COMPLETED' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 bg-emerald-50 text-[#0E6B4D] text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Completed</span>
                                </span>
                              ) : m.isOverdue ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-[#B93818] text-[11px] font-semibold">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Overdue</span>
                                </span>
                              ) : m.status === 'IN_PROGRESS' ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold">
                                  <Clock className="w-3 h-3" />
                                  <span>In Progress</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-600 text-[11px] font-semibold">
                                  <Calendar className="w-3 h-3" />
                                  <span>Scheduled</span>
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {isStateAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openMilestoneModal(m)}
                                    className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:bg-[#F2F6F3] text-slate-800 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3 text-[#0E6B4D]" />
                                    <span>Update</span>
                                  </button>
                                )}
                                {parentActivity && (
                                  <button
                                    type="button"
                                    onClick={() => onViewActivity(parentActivity)}
                                    className="p-1.5 rounded-lg border border-[#E3E6DF] bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-950 cursor-pointer"
                                    title="Inspect parent project dossier"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* SUB-VIEW 3: 31-LGA QUARTERLY MATRIX */}
        {activeSubView === 'lgas' && (
          <>
            {/* Mobile Cards for 31-LGA Matrix */}
            <div className="md:hidden divide-y divide-[#ECEEE8] max-h-[540px] overflow-y-auto">
              {lgaMatrix.map((lga) => (
                <div key={`mobile-mat-${lga.lgaId}`} className="p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 text-sm block truncate">
                        {lga.lgaName}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {lga.senatorialDistrict.split(' ')[0]} District
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMilestoneLgaFilter(lga.lgaId);
                        setActiveSubView('milestones');
                      }}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-[#FAF9F5] hover:bg-[#F2F6F3] text-slate-700 font-semibold text-[11px] shrink-0 cursor-pointer"
                    >
                      Milestones
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[#FAF9F5] p-2.5 rounded-xl border border-[#ECEEE8] text-[11px]">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Projects</span>
                      <strong className="font-mono text-slate-900">{lga.publishedProjects}</strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Beneficiaries</span>
                      <strong className="font-mono text-slate-950">
                        {lga.beneficiaries > 0 ? lga.beneficiaries.toLocaleString() : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Capital</span>
                      <strong className="font-mono text-[#0E6B4D]">
                        {lga.budgetMillions > 0 ? `₦${lga.budgetMillions}M` : '—'}
                      </strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-600 pt-0.5">
                    <span>
                      Milestones:{' '}
                      {lga.milestonesTotal > 0 ? (
                        <strong className="font-mono text-[#0E6B4D]">
                          {lga.milestonesCompleted}/{lga.milestonesTotal} ({lga.milestoneCompletionRate}%)
                        </strong>
                      ) : (
                        '—'
                      )}
                    </span>
                    <span>
                      Authoritative Targets:{' '}
                      {lga.supabaseTargetsCount === 0 ? (
                        '—'
                      ) : !lga.supabaseTargetsCompatible ? (
                        <button
                          type="button"
                          onClick={() => setSelectedLgaTargetsRow(lga)}
                          className="font-mono font-bold text-[#0E6B4D] underline cursor-pointer"
                          title={lga.supabaseTargetsReason || 'Inspect individual indicator targets'}
                        >
                          Multi-indicator ({lga.supabaseTargetsCount})
                        </button>
                      ) : lga.supabaseAvgAttainment !== null ? (
                        <button
                          type="button"
                          onClick={() => setSelectedLgaTargetsRow(lga)}
                          className="font-mono font-bold text-[#093326] hover:underline cursor-pointer"
                        >
                          {lga.supabaseAvgAttainment}% ({lga.supabaseTargetsCount})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedLgaTargetsRow(lga)}
                          className="font-mono font-semibold text-slate-600 hover:underline cursor-pointer"
                        >
                          Not rated ({lga.supabaseTargetsCount})
                        </button>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table for 31-LGA Matrix */}
            <div className="hidden md:block overflow-x-auto max-h-[540px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-[#FAF9F5] text-slate-600 font-bold uppercase text-[10px] tracking-wider shadow-[inset_0_-1px_0_#E3E6DF]">
                  <tr>
                    <th className="py-3 px-4">Local Government</th>
                    <th className="py-3 px-3">District</th>
                    <th className="py-3 px-3 text-right">Projects</th>
                    <th className="py-3 px-3 text-right">Beneficiaries</th>
                    <th className="py-3 px-3 text-right">Capital</th>
                    <th className="py-3 px-3 text-right">Milestones</th>
                    <th className="py-3 px-3 text-right">Authoritative Targets</th>
                    <th className="py-3 px-4 text-right">Drilldown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE8]">
                  {lgaMatrix.map((lga) => (
                    <tr key={lga.lgaId} className="hover:bg-[#FAF9F5]/80 transition-colors">
                      <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                        {lga.lgaName}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {lga.senatorialDistrict.split(' ')[0]}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-800">
                        {lga.publishedProjects}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-950">
                        {lga.beneficiaries > 0 ? lga.beneficiaries.toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#0E6B4D] font-semibold">
                        {lga.budgetMillions > 0 ? `₦${lga.budgetMillions}M` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {lga.milestonesTotal > 0 ? (
                          <span>
                            <strong className="text-[#0E6B4D]">{lga.milestonesCompleted}</strong>/{lga.milestonesTotal}{' '}
                            <span className="text-slate-500">({lga.milestoneCompletionRate}%)</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {lga.supabaseTargetsCount === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : !lga.supabaseTargetsCompatible ? (
                          <button
                            type="button"
                            onClick={() => setSelectedLgaTargetsRow(lga)}
                            className="font-semibold text-[#0E6B4D] underline cursor-pointer"
                            title={lga.supabaseTargetsReason || 'Inspect individual indicator targets'}
                          >
                            Multi-indicator ({lga.supabaseTargetsCount})
                          </button>
                        ) : lga.supabaseAvgAttainment !== null ? (
                          <button
                            type="button"
                            onClick={() => setSelectedLgaTargetsRow(lga)}
                            className="font-bold text-[#093326] hover:underline cursor-pointer"
                          >
                            {lga.supabaseAvgAttainment}% ({lga.supabaseTargetsCount})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedLgaTargetsRow(lga)}
                            className="text-slate-600 hover:underline cursor-pointer"
                          >
                            Not rated ({lga.supabaseTargetsCount})
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setMilestoneLgaFilter(lga.lgaId);
                            setActiveSubView('milestones');
                          }}
                          className="px-2.5 py-1 rounded-lg border border-[#E3E6DF] bg-white hover:bg-[#F2F6F3] text-slate-700 hover:text-[#093326] font-semibold text-[11px] cursor-pointer"
                        >
                          Milestones
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Modal 1: Configure / Create Quarterly KPI Target */}
      {kpiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quarterly-kpi-modal-title"
        >
          <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-2xl w-full max-w-2xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#09523A] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 id="quarterly-kpi-modal-title" className="text-base font-bold text-white">
                  {editingKpi
                    ? `Configure Quarterly Targets (${editingKpi.code})`
                    : `Create Quarterly KPI for FY ${selectedYear}`}
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5 text-justified">
                  Set Q1–Q4 performance thresholds for executive cabinet oversight.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKpiModalOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close KPI configuration modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKpi} className="p-5 space-y-4 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">KPI Code *</label>
                  <input
                    type="text"
                    required
                    value={kpiCode}
                    onChange={(e) => setKpiCode(e.target.value)}
                    disabled={!!editingKpi && !editingKpi.isCustom}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] font-mono text-slate-900 disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">KPI Title *</label>
                  <input
                    type="text"
                    required
                    value={kpiTitle}
                    onChange={(e) => setKpiTitle(e.target.value)}
                    placeholder="e.g. Verified Rural Health Workers Trained"
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Strategic Pillar</label>
                  <select
                    value={kpiPillar}
                    onChange={(e) => setKpiPillar(e.target.value as PillarId | 'all')}
                    disabled={!!editingKpi && !editingKpi.isCustom}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] bg-white text-slate-900 disabled:bg-slate-50"
                  >
                    <option value="all">Statewide (All Pillars)</option>
                    {pillars.map((p) => (
                      <option key={p.pillar_code} value={p.pillar_code}>
                        {p.display_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Unit</label>
                  <input
                    type="text"
                    value={kpiUnit}
                    onChange={(e) => setKpiUnit(e.target.value)}
                    disabled={!!editingKpi && !editingKpi.isCustom}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900 disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Direction</label>
                  <select
                    value={kpiDirection}
                    onChange={(e) => setKpiDirection(e.target.value as TargetDirection)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] bg-white text-slate-900"
                  >
                    <option value="higher_is_better">Higher is Better</option>
                    <option value="lower_is_better">Lower is Better</option>
                    <option value="maintain">Maintain Target</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-800 mb-1">
                  Quarterly Target Benchmarks (FY {selectedYear})
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { label: 'Q1 Target', val: kpiQ1, set: setKpiQ1 },
                    { label: 'Q2 Target', val: kpiQ2, set: setKpiQ2 },
                    { label: 'Q3 Target', val: kpiQ3, set: setKpiQ3 },
                    { label: 'Q4 Target', val: kpiQ4, set: setKpiQ4 },
                  ].map((q) => (
                    <div key={q.label} className="p-2.5 rounded-xl bg-[#FAF9F5] border border-[#E3E6DF]">
                      <span className="text-[11px] font-semibold text-slate-600 block mb-1">
                        {q.label}
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        required
                        value={q.val}
                        onChange={(e) => q.set(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3E6DF] bg-white font-mono font-bold text-slate-950 tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {(!editingKpi || editingKpi.metricKind === 'custom_manual') && (
                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    Reported Actuals by Quarter (Optional for Custom KPIs)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: 'Q1 Actual', val: kpiManualQ1, set: setKpiManualQ1 },
                      { label: 'Q2 Actual', val: kpiManualQ2, set: setKpiManualQ2 },
                      { label: 'Q3 Actual', val: kpiManualQ3, set: setKpiManualQ3 },
                      { label: 'Q4 Actual', val: kpiManualQ4, set: setKpiManualQ4 },
                    ].map((q) => (
                      <div key={q.label} className="p-2.5 rounded-xl bg-white border border-[#E3E6DF]">
                        <span className="text-[11px] font-semibold text-slate-600 block mb-1">
                          {q.label}
                        </span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          placeholder="Pending"
                          value={q.val}
                          onChange={(e) => q.set(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#E3E6DF] font-mono text-slate-900 tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Responsible MDA / Owner</label>
                  <input
                    type="text"
                    value={kpiLeadOwner}
                    onChange={(e) => setKpiLeadOwner(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Executive Notes</label>
                  <input
                    type="text"
                    value={kpiNotes}
                    onChange={(e) => setKpiNotes(e.target.value)}
                    placeholder="Measurement methodology or council mandate..."
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#ECEEE8] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setKpiModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-[#E3E6DF] bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] text-white font-bold cursor-pointer text-center"
                >
                  Save Quarterly Targets
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Create / Update Quarterly Milestone */}
      {milestoneModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quarterly-milestone-modal-title"
        >
          <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-2xl w-full max-w-xl max-h-[92dvh] flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#09523A] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 id="quarterly-milestone-modal-title" className="text-base font-bold text-white">
                  {editingMilestoneRow
                    ? 'Update Quarterly Milestone Progress'
                    : 'Add Executive Council Milestone'}
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  {editingMilestoneRow
                    ? `${editingMilestoneRow.lgaName} · ${editingMilestoneRow.activityTitle}`
                    : 'Track state-level deliverables across Q1–Q4.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMilestoneModalOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close milestone modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMilestone} className="p-5 space-y-4 overflow-y-auto text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1">Milestone Title *</label>
                <input
                  type="text"
                  required
                  value={msTitle}
                  onChange={(e) => setMsTitle(e.target.value)}
                  placeholder="e.g. Q3 Maternal Healthcare Equipment Commissioning"
                  className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Target Date *</label>
                  <input
                    type="date"
                    required
                    value={msTargetDate}
                    onChange={(e) => setMsTargetDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-800 mb-1">Status</label>
                  <select
                    value={msStatus}
                    onChange={(e) => {
                      const next = e.target.value as MilestoneStatus;
                      setMsStatus(next);
                      if (next === 'COMPLETED') setMsProgress(100);
                      else if (next === 'NOT_STARTED') setMsProgress(0);
                      else if (msProgress === 0 || msProgress === 100) setMsProgress(50);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] bg-white text-slate-900"
                  >
                    <option value="NOT_STARTED">Scheduled / Not Started</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                  </select>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#FAF9F5] border border-[#E3E6DF] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">Completion Percentage</span>
                  <span className="font-mono font-black text-sm text-[#0E6B4D] tabular-nums">
                    {msProgress}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={msProgress}
                  onChange={(e) => handleProgressSliderChange(Number(e.target.value))}
                  className="w-full accent-[#0E6B4D] cursor-pointer"
                />
              </div>

              {(!editingMilestoneRow || editingMilestoneRow.sourceType === 'executive_council') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Strategic Pillar</label>
                    <select
                      value={msPillar}
                      onChange={(e) => setMsPillar(e.target.value as PillarId)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] bg-white text-slate-900"
                    >
                      {pillars.map((p) => (
                        <option key={p.pillar_code} value={p.pillar_code}>
                          {p.display_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Jurisdiction Scope</label>
                    <select
                      value={msLgaId}
                      onChange={(e) => setMsLgaId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] bg-white text-slate-900"
                    >
                      <option value="statewide">Statewide (All 31 LGAs)</option>
                      {ALL_31_LGAS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-800 mb-1">Key Deliverable / Evidence</label>
                <textarea
                  rows={2}
                  value={msDeliverable}
                  onChange={(e) => setMsDeliverable(e.target.value)}
                  placeholder="Describe the verified deliverable or sign-off documentation..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E3E6DF] text-slate-900"
                />
              </div>

              <div className="pt-3 border-t border-[#ECEEE8] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setMilestoneModalOpen(false)}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl border border-[#E3E6DF] bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer text-center"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingMilestone}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] disabled:opacity-50 text-white font-bold cursor-pointer text-center"
                >
                  {isSavingMilestone ? 'Saving...' : 'Save Milestone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal 3: Authoritative Per-Indicator Target Breakdown for Selected LGA */}
      {selectedLgaTargetsRow && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lga-targets-modal-title"
        >
          <div className="bg-white rounded-2xl border border-[#E3E6DF] shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#09523A] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 id="lga-targets-modal-title" className="text-base font-bold text-white">
                  {selectedLgaTargetsRow.lgaName} — Authoritative Indicator Targets (FY {selectedYear})
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  Sourced from public.hcd_lga_target_performance; incompatible indicator types are shown individually.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLgaTargetsRow(null)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close LGA indicator targets modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto text-xs">
              {selectedLgaTargetsRow.supabaseTargetsReason && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px] text-justified">
                  {selectedLgaTargetsRow.supabaseTargetsReason}
                </div>
              )}

              <div className="space-y-2">
                {selectedLgaTargetsRow.supabaseTargetRows.map((row, idx) => {
                  const unit = resolveTargetUnit(row);
                  const tier = resolveTargetAchievementTier(row);
                  return (
                    <div
                      key={`${row.indicator_code}-${row.reporting_year}-${idx}`}
                      className="p-3 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5] flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#0E6B4D]">{row.indicator_code}</span>
                          <span className="font-semibold text-slate-900">
                            {row.indicator_name || row.indicator_code}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono">
                          Target: {Number(row.target_value).toLocaleString()} {unit} · Actual:{' '}
                          {row.actual_value !== null && row.actual_value !== undefined
                            ? `${Number(row.actual_value).toLocaleString()} ${unit}`
                            : 'No data'}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <div className="font-mono font-bold text-sm text-[#093326]">
                          {row.achievement_rate !== null && row.achievement_rate !== undefined
                            ? `${Number(row.achievement_rate).toFixed(1)}%`
                            : '—'}
                        </div>
                        <div className="text-[10px] uppercase font-semibold text-slate-500">
                          {tier.replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#ECEEE8] flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedLgaTargetsRow(null)}
                  className="px-4 py-2 rounded-xl bg-[#093326] text-white font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

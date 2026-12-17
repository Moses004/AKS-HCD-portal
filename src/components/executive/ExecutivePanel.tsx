import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../../data/lgas';
import { HCDActivity } from '../../types';
import { ExecutiveTrendCharts } from './ExecutiveTrendCharts';
import { ExecutiveLgaComparisonChart } from './ExecutiveLgaComparisonChart';
import { ExecutiveSummaryCards } from './ExecutiveSummaryCards';
import { PtrTestModal } from '../common/PtrTestModal';
import { SupabaseModal } from '../common/SupabaseModal';
import { TargetManagementPanel } from './TargetManagementPanel';
import { QuarterlyMilestoneKpiTracker } from './QuarterlyMilestoneKpiTracker';
import { HcdSettingsDashboard } from '../dashboard/HcdSettingsDashboard';
import { ActivityMediaImage } from '../common/ActivityMediaImage';
import { KineticActivityCard } from '../common/MotionPrimitives';
import { escapeCsvRow } from '../../services/stateActivitiesService';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  FileCheck,
  Download,
  FileSpreadsheet,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  Eye,
  Building2,
  Lock,
  Unlock,
  ChevronRight,
  Sparkles,
  TrendingUp,
  BarChart2,
  FileCheck2,
  ShieldAlert,
  RefreshCw,
  Wifi,
  WifiOff,
  Clock,
  Database,
  Target,
  Layers,
  History,
  MapPin,
  Trash2,
  CheckSquare,
  Square,
  FileText,
  Printer,
  Flag,
} from 'lucide-react';
import { StateActivitiesWorkspace } from './stateActivities/StateActivitiesWorkspace';
import { AuditLogPanel } from './AuditLogPanel';
import { HcdLogo, AriseLogo } from '../common/Logos';
import { prepareDashboardChartsForPrint } from '../../utils/printChartSnapshot';
import {
  exportExecutiveMatrixPdfReport,
  exportBatchActivitiesDossierPdf,
  exportQuarterlyAriseCouncilBriefPdf,
} from '../../utils/reportLogoHelper';
import { detectProximityDuplicates } from '../../lib/geoFence';
import {
  fetchStorageCleanupQueue,
  resolveStorageCleanupItem,
  StorageCleanupQueueItem,
} from '../../services/mediaService';

interface ExecutivePanelProps {
  onOpenReportExport: () => void;
  onViewActivity: (activity: HCDActivity) => void;
  onOpenRoleSwitcher: () => void;
  initialTab?: 'trends' | 'barchart' | 'quarterly-kpi' | 'queue' | 'published' | 'comparative' | 'ptr' | 'targets' | 'hcd-settings' | 'state-activities' | 'audit';
  selectedLgaFilter?: string | null;
  onChangeSelectedLgaFilter?: (lgaId: string | null) => void;
}

export const ExecutivePanel: React.FC<ExecutivePanelProps> = ({
  onOpenReportExport,
  onViewActivity,
  onOpenRoleSwitcher,
  initialTab = 'trends',
  selectedLgaFilter = null,
  onChangeSelectedLgaFilter,
}) => {
  const { currentUser } = useAuth();
  const {
    activities,
    auditLogs,
    pillars,
    getPillarDisplayName,
    approveActivity,
    rejectActivity,
    revertToDraft,
    isOnline,
    pendingSyncCount,
    lastPtrSyncTime,
    isSyncing: globalSyncing,
    autoSyncEnabled,
    toggleAutoSync,
    syncPtrTestData,
    syncOfflineQueue,
    isSupabaseActive,
    supabaseUrl,
    diagnosticNotice,
    seedBaselineActivities,
    realtimeStatus,
    lastDatabaseSyncTime,
    revalidateActivities,
  } = useData();

  const [isSeeding, setIsSeeding] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'trends' | 'barchart' | 'quarterly-kpi' | 'queue' | 'published' | 'comparative' | 'ptr' | 'targets' | 'hcd-settings' | 'state-activities' | 'audit'>(initialTab);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedPillarFilter, setSelectedPillarFilter] = useState<string>('all');
  const [selectedDistrictFilter, setSelectedDistrictFilter] = useState<string>('all');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [localSyncing, setLocalSyncing] = useState<boolean>(false);
  const [comparativeFilter, setComparativeFilter] = useState<'all' | 'reporting' | 'pending'>('all');
  const [comparativeSearch, setComparativeSearch] = useState<string>('');
  const [selectedPendingIds, setSelectedPendingIds] = useState<string[]>([]);
  const [isBatchProcessing, setIsBatchProcessing] = useState<boolean>(false);
  const [cleanupQueue, setCleanupQueue] = useState<StorageCleanupQueueItem[]>([]);
  const [showCleanupPanel, setShowCleanupPanel] = useState<boolean>(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState<boolean>(false);
  const [printTimestamp, setPrintTimestamp] = useState<string>('');
  const executivePrintRootRef = useRef<HTMLDivElement | null>(null);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const [, setTick] = useState<number>(0);

  // Clean up any temporary static chart snapshots on unmount
  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      printCleanupRef.current = null;
    };
  }, []);

  // Load superseded storage cleanup queue for State Super-Admins
  useEffect(() => {
    let mounted = true;
    fetchStorageCleanupQueue().then((items) => {
      if (mounted) setCleanupQueue(items);
    });
    return () => {
      mounted = false;
    };
  }, [activeTab]);

  // Periodically refresh relative time string
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 10000);
    return () => clearInterval(timer);
  }, []);

  const isSyncing = globalSyncing || localSyncing;

  const formatRelativeTime = (iso?: string) => {
    if (!iso) return { full: 'Never', relative: '' };
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return { full: iso, relative: '' };
      const now = Date.now();
      const diffSec = Math.floor((now - d.getTime()) / 1000);
      let relative = 'Just now';
      if (diffSec < 45) relative = 'Just now';
      else if (diffSec < 3600) relative = `${Math.floor(diffSec / 60)}m ago`;
      else if (diffSec < 86400) relative = `${Math.floor(diffSec / 3600)}h ago`;
      else relative = `${Math.floor(diffSec / 86400)}d ago`;
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const isToday = d.toDateString() === new Date().toDateString();
      const full = isToday ? `Today at ${timeStr}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
      return { full, relative, timeStr };
    } catch {
      return { full: iso, relative: '' };
    }
  };

  const dbSyncFormatted = formatRelativeTime(lastDatabaseSyncTime);
  const ptrSyncFormatted = formatRelativeTime(lastPtrSyncTime);

  // Primary database revalidation trigger (Rentora-style cloud refresh)
  const handleTriggerDatabaseSync = async () => {
    if (!isOnline) return;
    setLocalSyncing(true);
    try {
      await revalidateActivities();
      if (pendingSyncCount > 0) {
        await syncOfflineQueue();
      }
      setActionFeedback(`Cloud database synchronized successfully. ${activities.length} activities verified in State Cloud.`);
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Database sync failed';
      setActionFeedback(`Sync notice: ${msg}`);
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setLocalSyncing(false);
    }
  };

  const handleTriggerSync = async () => {
    if (!isOnline) return;
    setLocalSyncing(true);
    try {
      const res = await syncPtrTestData();
      if (pendingSyncCount > 0) {
        await syncOfflineQueue();
      }
      if (res.success && res.timestamp) {
        const timeStr = new Date(res.timestamp).toLocaleTimeString();
        setActionFeedback(`PTR test telemetry synchronized successfully with State Cloud at ${timeStr}.`);
      } else {
        setActionFeedback(`PTR sync notice: ${res.error || 'Cloud synchronization failed'}`);
      }
      setTimeout(() => setActionFeedback(null), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setActionFeedback(`Sync error: ${msg}`);
      setTimeout(() => setActionFeedback(null), 4000);
    } finally {
      setLocalSyncing(false);
    }
  };

  const isSuperAdmin = currentUser.role === 'state_admin';

  const selectedLgaObj = useMemo(
    () => (selectedLgaFilter ? getLgaById(selectedLgaFilter) || null : null),
    [selectedLgaFilter]
  );

  const scopedActivities = useMemo(
    () =>
      selectedLgaFilter
        ? activities.filter((a) => a.lgaId.toLowerCase() === selectedLgaFilter.toLowerCase())
        : activities,
    [activities, selectedLgaFilter]
  );

  useEffect(() => {
    setSelectedPendingIds([]);
  }, [selectedLgaFilter]);

  // Queue of activities awaiting approval (scoped to header LGA filter when active)
  const pendingQueue = useMemo(
    () => scopedActivities.filter((a) => a.status === 'PENDING_APPROVAL'),
    [scopedActivities]
  );
  const publishedActivities = useMemo(
    () => scopedActivities.filter((a) => a.status === 'PUBLISHED'),
    [scopedActivities]
  );

  // Strictly empirical 31-LGA comparative matrix: derived 100% from actual database rows
  const rankedLgas = useMemo(() => {
    const list = ALL_31_LGAS.map((lga) => {
      const lgaPublished = activities.filter(
        (a) => a.lgaId === lga.id && a.status === 'PUBLISHED'
      );
      const totalBen = lgaPublished.reduce((acc, c) => acc + (c.beneficiariesTotal || 0), 0);
      const totalBudget = lgaPublished.reduce((acc, c) => acc + (c.budgetNgn || 0), 0);
      const projectCount = lgaPublished.length;

      return {
        id: lga.id,
        name: lga.name,
        senatorialDistrict: lga.senatorialDistrict,
        populationEstimate: lga.populationEstimate,
        totalBen,
        totalBudget,
        projectCount,
        hasData: projectCount > 0,
      };
    });

    // Sort: councils with verified database entries first (by total beneficiaries, then project count)
    // Councils with 0 database records follow alphabetically
    list.sort((a, b) => {
      if (a.hasData && !b.hasData) return -1;
      if (!a.hasData && b.hasData) return 1;
      if (a.hasData && b.hasData) {
        if (b.totalBen !== a.totalBen) return b.totalBen - a.totalBen;
        return b.projectCount - a.projectCount;
      }
      return a.name.localeCompare(b.name);
    });

    // Assign ranking strictly to councils that have actual published records
    let currentRank = 1;
    return list.map((item) => {
      if (item.hasData) {
        return { ...item, rank: `#${currentRank++}` };
      }
      return { ...item, rank: '—' };
    });
  }, [activities]);

  const filteredRankedLgas = useMemo(() => {
    return rankedLgas.filter((item) => {
      if (selectedLgaFilter && item.id.toLowerCase() !== selectedLgaFilter.toLowerCase()) {
        return false;
      }
      if (comparativeFilter === 'reporting' && !item.hasData) return false;
      if (comparativeFilter === 'pending' && item.hasData) return false;
      if (comparativeSearch.trim()) {
        const query = comparativeSearch.toLowerCase();
        return (
          item.name.toLowerCase().includes(query) ||
          item.senatorialDistrict.toLowerCase().includes(query)
        );
      }
      return true;
    });
  }, [rankedLgas, selectedLgaFilter, comparativeFilter, comparativeSearch]);

  const reportingLgaCount = useMemo(() => {
    return rankedLgas.filter((item) => item.hasData).length;
  }, [rankedLgas]);

  const filteredPending = pendingQueue.filter((a) => {
    const matchesSearch =
      a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.lgaName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      a.community.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesPillar = selectedPillarFilter === 'all' || a.pillar === selectedPillarFilter;
    return matchesSearch && matchesPillar;
  });

  const handleApprove = async (id: string, title: string) => {
    const res = await approveActivity(id);
    if (res.success) {
      setSelectedPendingIds((prev) => prev.filter((item) => item !== id));
      setActionFeedback(`Approved and published "${title}" to the state public portal.`);
      setTimeout(() => setActionFeedback(null), 4000);
    } else {
      setActionFeedback(res.error || 'Failed to approve activity.');
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  const toggleSelectPending = (id: string) => {
    setSelectedPendingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFilteredPending = () => {
    const filteredIds = filteredPending.map((a) => a.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedPendingIds.includes(id));
    if (allSelected) {
      setSelectedPendingIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedPendingIds(Array.from(new Set([...selectedPendingIds, ...filteredIds])));
    }
  };

  const handleBatchApproveSelected = async () => {
    if (!isSuperAdmin || selectedPendingIds.length === 0 || isBatchProcessing) return;
    setIsBatchProcessing(true);
    let approvedCount = 0;
    try {
      for (const id of selectedPendingIds) {
        const res = await approveActivity(id);
        if (res.success) approvedCount++;
      }
      setSelectedPendingIds([]);
      setActionFeedback(
        `Batch validation complete: ${approvedCount} submission(s) approved and published to the State Portal.`
      );
      setTimeout(() => setActionFeedback(null), 4500);
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const handleBatchExportSelectedPdf = async () => {
    const selectedActs = pendingQueue.filter((a) => selectedPendingIds.includes(a.id));
    const targetList = selectedActs.length > 0 ? selectedActs : filteredPending;
    if (targetList.length === 0) return;
    await exportBatchActivitiesDossierPdf(
      targetList,
      selectedActs.length > 0
        ? `${selectedActs.length} Selected Pending Submissions`
        : `All ${filteredPending.length} Filtered Pending Submissions`
    );
  };

  const handleExportQuarterlyCouncilBrief = async () => {
    await exportQuarterlyAriseCouncilBriefPdf(activities, pillars);
    setActionFeedback('Quarterly ARISE Agenda Executive Council Brief PDF generated with official logos.');
    setTimeout(() => setActionFeedback(null), 4000);
  };

  const handleResolveCleanupItem = async (
    item: StorageCleanupQueueItem,
    action: 'purge' | 'retain'
  ) => {
    const res = await resolveStorageCleanupItem(item, action, currentUser);
    const refreshed = await fetchStorageCleanupQueue();
    setCleanupQueue(refreshed);
    setActionFeedback(res.message);
    setTimeout(() => setActionFeedback(null), 4000);
  };

  const handleConfirmReject = async () => {
    if (!rejectingId) return;
    if (!rejectReason.trim()) {
      setActionFeedback('Please specify the feedback or rejection reason for the LGA desk officer.');
      setTimeout(() => setActionFeedback(null), 4000);
      return;
    }
    const res = await rejectActivity(rejectingId, rejectReason.trim());
    if (res.success) {
      setActionFeedback('Returned draft back to LGA with executive feedback.');
      setRejectingId(null);
      setRejectReason('');
      setTimeout(() => setActionFeedback(null), 4000);
    } else {
      setActionFeedback(res.error || 'Failed to return draft.');
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  const handleRevert = async (id: string) => {
    const res = await revertToDraft(id);
    if (res.success) {
      setActionFeedback('Record unlocked and returned to LGA draft state.');
      setTimeout(() => setActionFeedback(null), 4000);
    } else if (res.error) {
      setActionFeedback(res.error);
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  // Export CSV
  const handleExportCsv = () => {
    const headers = [
      'ID',
      'LGA',
      'Project Title',
      'Pillar',
      'Project Description',
      'Pillar Segment',
      'Reporting Category',
      'Community',
      'Total Beneficiaries',
      'Male Split',
      'Female Split',
      'Youth Count',
      'Budget (NGN)',
      'Status',
      'Lead Officer',
      'Completion Date',
    ];

    const rows = scopedActivities.map((a) =>
      escapeCsvRow([
        a.id,
        a.lgaName,
        a.title,
        a.pillar,
        a.projectDescription || a.subCategory || '',
        a.pillarSegment || '',
        a.category || '',
        a.community,
        a.beneficiariesTotal,
        a.beneficiariesMale,
        a.beneficiariesFemale,
        a.youthBeneficiaries,
        a.budgetNgn,
        a.status,
        a.leadOfficer,
        a.completionDate,
      ])
    );

    const csvContent = '\uFEFF' + [escapeCsvRow(headers), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const scopeSlug = selectedLgaObj ? selectedLgaObj.id : 'State_Wide';
    link.setAttribute('download', `AKS_HCD_${scopeSlug}_Dataset_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdfMatrix = async () => {
    await exportExecutiveMatrixPdfReport(
      scopedActivities,
      selectedLgaObj ? `${selectedLgaObj.name} Local Government Area` : 'State-Wide 31 Local Government Areas'
    );
  };

  const activeTabDisplayLabel: Record<typeof activeTab, string> = {
    trends: 'Trend Analysis & Year-over-Year Progress',
    barchart: '31-LGA Bar Chart Comparison',
    'quarterly-kpi': 'Quarterly Milestone & KPI Target Tracking',
    queue: 'Pending Executive Approval Queue',
    published: 'Published & Verified Grassroots Records',
    comparative: '31-LGA Comparative Performance Matrix',
    ptr: 'PTR Security & Mathematical Audits',
    targets: 'Strategic HCD Target Management',
    'hcd-settings': 'HCD Settings Initiative Dashboard',
    'state-activities': 'State-Level Executive Activities & Outcomes',
    audit: 'Executive Audit Trail & Change Log',
  };

  const printBriefMetrics = useMemo(() => {
    const published = scopedActivities.filter((a) => a.status === 'PUBLISHED');
    const totalBen = published.reduce((sum, a) => sum + (a.beneficiariesTotal || 0), 0);
    const totalBudgetM = (
      published.reduce((sum, a) => sum + (a.budgetNgn || 0), 0) / 1_000_000
    ).toFixed(1);
    const reportingLgas = new Set(published.map((a) => a.lgaId)).size;
    return {
      publishedCount: published.length,
      totalBeneficiaries: totalBen,
      totalBudgetM,
      reportingLgas,
    };
  }, [scopedActivities]);

  const handlePrintDashboard = useCallback(async () => {
    if (isPreparingPrint) return;
    setIsPreparingPrint(true);
    setPrintTimestamp(
      new Date().toLocaleString('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    );

    try {
      // Clear any previous temporary chart snapshots first
      printCleanupRef.current?.();
      printCleanupRef.current = null;

      // Wait one paint frame so the print timestamp commits cleanly
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

      const prepared = await prepareDashboardChartsForPrint(executivePrintRootRef.current);
      printCleanupRef.current = prepared.cleanup;

      const handleAfterPrint = () => {
        window.removeEventListener('afterprint', handleAfterPrint);
        printCleanupRef.current?.();
        printCleanupRef.current = null;
        setIsPreparingPrint(false);
      };

      window.addEventListener('afterprint', handleAfterPrint);

      if (prepared.capturedCount > 0) {
        setActionFeedback(
          `Prepared print-optimized Executive Briefing with ${prepared.capturedCount} static chart image${
            prepared.capturedCount === 1 ? '' : 's'
          }.`
        );
        window.setTimeout(() => setActionFeedback(null), 4500);
      }

      // Trigger native print dialog after static PNG snapshots are decoded
      window.requestAnimationFrame(() => {
        window.print();
        // Fallback reset in case browser suppresses afterprint event
        window.setTimeout(() => {
          setIsPreparingPrint(false);
        }, 1200);
      });
    } catch (err) {
      console.warn('Print preparation error:', err);
      printCleanupRef.current?.();
      printCleanupRef.current = null;
      setIsPreparingPrint(false);
      window.print();
    }
  }, [isPreparingPrint]);

  return (
    <div
      ref={executivePrintRootRef}
      className="executive-print-briefing-root max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-dashboard-y space-y-section"
    >
      {/* Print-Only Official Akwa Ibom Executive Briefing Letterhead */}
      <header className="executive-print-only print-letterhead items-center justify-between gap-4 border-b-2 border-[#0E6B4D] pb-4 mb-5">
        <div className="flex items-center gap-3.5">
          <div className="flex items-center gap-2 shrink-0">
            <HcdLogo className="report-logo w-12 h-12 object-contain" />
            <AriseLogo className="report-logo w-12 h-12 object-contain" />
          </div>
          <div>
            <div className="text-[9pt] font-bold tracking-wide text-[#0E6B4D]">
              Akwa Ibom State Government · Governor&apos;s Council on Human Capital Development
            </div>
            <h1 className="text-[15pt] font-black text-slate-950 leading-tight mt-0.5">
              Executive Briefing — {activeTabDisplayLabel[activeTab]}
            </h1>
            <div className="text-[8.5pt] text-slate-600 mt-1 font-mono tabular-nums">
              {selectedLgaObj ? `Scope: ${selectedLgaObj.name} LGA · ` : ''}
              Verified Beneficiaries: {printBriefMetrics.totalBeneficiaries.toLocaleString()} · Published Projects: {printBriefMetrics.publishedCount} · Active Councils: {printBriefMetrics.reportingLgas}/{selectedLgaObj ? '1' : '31'} LGAs · Capital: ₦{printBriefMetrics.totalBudgetM}M
            </div>
          </div>
        </div>
        <div className="text-right text-[8.5pt] text-slate-600 shrink-0 font-mono tabular-nums">
          <div className="font-bold text-[#0E6B4D]">OFFICIAL CABINET BRIEF</div>
          <div>Prepared by: {currentUser.name}</div>
          <div>Generated: {printTimestamp || new Date().toLocaleDateString('en-NG')}</div>
        </div>
      </header>

      {/* Executive Command Header (Screen Chrome) */}
      <div className="no-print bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#093326] text-white rounded-2xl p-card-pad sm:p-card-pad-lg shadow-md border border-[#E59A1A]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-5 sm:gap-6">
        <div className="flex flex-col sm:flex-row items-start gap-3.5 sm:gap-4 min-w-0">
          <div className="p-1.5 bg-white rounded-2xl border-2 border-[#D97706] shadow-sm shrink-0">
            <HcdLogo className="w-11 h-11 sm:w-14 sm:h-14" />
          </div>
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B] bg-white/10 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>State Executive Cabinet Oversight</span>
              </span>
              <span className="text-xs text-emerald-200">
                Governor's Council on Human Capital Development
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-white tracking-tight leading-tight">
              State-Wide Executive Control Panel
            </h2>

            <p className="text-xs sm:text-sm text-emerald-100/90 max-w-2xl leading-relaxed text-justified">
              Centralized validation pipeline for cross-examining proof of work across all 31 Local Government Areas. Approvals immediately update public maps and state analytical counters.
            </p>
          </div>
        </div>

        {/* Executive Actions */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          <button
            onClick={onOpenReportExport}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-[#D97706] hover:bg-[#B45309] text-white rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 whitespace-normal sm:whitespace-nowrap text-center cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Generate Executive Briefing</span>
          </button>

          <button
            onClick={handleExportQuarterlyCouncilBrief}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-emerald-800/90 hover:bg-emerald-700 text-white border border-[#D97706]/50 rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 whitespace-normal sm:whitespace-nowrap text-center cursor-pointer"
            title="Download 1-Click Quarterly ARISE Council Cabinet Brief PDF with Statewide KPIs, Pillar Breakdown, and Top LGAs"
          >
            <FileText className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>Quarterly Council Brief PDF</span>
          </button>

          <button
            type="button"
            onClick={handlePrintDashboard}
            disabled={isPreparingPrint}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-white text-[#0E6B4D] hover:bg-[#FAF9F5] border border-[#E59A1A]/70 rounded-xl text-xs font-bold shadow-sm transition-all active:scale-95 whitespace-normal sm:whitespace-nowrap text-center cursor-pointer disabled:opacity-65"
            title="Render all currently viewed charts as static high-DPI images and open print-optimized Executive Briefing layout"
          >
            <Printer className={`w-4 h-4 text-[#0E6B4D] shrink-0 ${isPreparingPrint ? 'animate-pulse' : ''}`} />
            <span>{isPreparingPrint ? 'Preparing Charts…' : 'Print Dashboard'}</span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors whitespace-normal sm:whitespace-nowrap text-center cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-white text-emerald-950 border-white shadow-sm'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
            }`}
          >
            <History className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>Audit Trail Ledger</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-xl text-xs font-semibold transition-colors whitespace-normal sm:whitespace-nowrap text-center cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Export State CSV</span>
          </button>
        </div>
      </div>

      {/* Permission Warning if not logged in as State Admin */}
      {!isSuperAdmin && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <strong className="block text-amber-950">Viewing in Preview Mode:</strong>
              <p className="text-justified mt-0.5">
                You are currently logged in as <strong>{currentUser.name}</strong> ({currentUser.role}).
                Only users with <strong>State Super-Admin</strong> credentials can execute approvals and publish projects.
              </p>
            </div>
          </div>
          <button
            onClick={onOpenRoleSwitcher}
            className="text-xs font-bold underline text-amber-900 hover:text-amber-950 whitespace-nowrap self-start sm:self-auto"
          >
            Switch to State Super-Admin
          </button>
        </div>
      )}

      {diagnosticNotice && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-3 animate-in fade-in">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <strong className="block font-bold text-amber-900">Database Permissions Notice:</strong>
              <p className="text-amber-900/90 leading-relaxed mt-0.5 break-words content-justified">{diagnosticNotice}</p>
            </div>
          </div>
          <button
            onClick={() => setIsSupabaseModalOpen(true)}
            className="px-3 py-1.5 bg-amber-800 hover:bg-amber-700 text-white font-bold rounded-lg text-xs shrink-0 transition-colors self-start sm:self-auto"
          >
            View SQL Migration
          </button>
        </div>
      )}

      {activities.length === 0 && currentUser.role === 'state_admin' && (
        <div className="p-4 sm:p-6 rounded-2xl bg-gradient-to-r from-[#093326] to-[#0B402F] text-white border border-emerald-800 shadow-md space-y-3 animate-in fade-in">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#F59E0B] block">
                Database Initialization Active
              </span>
              <h3 className="text-base font-bold text-white mt-1">
                Zero Activities in Cloud Database
              </h3>
              <p className="text-xs text-emerald-200/80 leading-relaxed max-w-2xl mt-1 text-justified">
                The database is clean and authenticated. You can record live grassroots projects directly through the LGA Desk Workspace, or initialize the verified 31-LGA Akwa Ibom State Baseline Dataset now.
              </p>
            </div>
            <button
              disabled={isSeeding}
              onClick={async () => {
                setIsSeeding(true);
                try {
                  const res = await seedBaselineActivities();
                  if (res.success) {
                    setActionFeedback(`Successfully seeded ${res.count} verified baseline activities across all 31 LGAs.`);
                  } else {
                    setActionFeedback(`Seeding error: ${res.error}`);
                  }
                } finally {
                  setIsSeeding(false);
                }
              }}
              className="w-full sm:w-auto justify-center px-4 py-2.5 bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-black rounded-xl transition-all shadow-sm flex items-center gap-2 shrink-0 active:scale-95 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>{isSeeding ? 'Seeding Baseline...' : 'Seed 31-LGA Baseline Dataset'}</span>
            </button>
          </div>
        </div>
      )}

      {actionFeedback && (
        <div className="no-print p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span>{actionFeedback}</span>
        </div>
      )}

      {/* REAL-TIME CLOUD DATA SYNC GATEWAY (RENTORA-INSPIRED LIVE ARCHITECTURE) */}
      <section
        aria-label="Executive Real-Time Cloud Data Sync Gateway"
        className={`no-print rounded-2xl p-card-pad-sm sm:p-card-pad border transition-all ${
          !isOnline
            ? 'bg-amber-500/10 border-amber-300/80 text-amber-950 shadow-xs'
            : isSyncing
            ? 'bg-blue-50/80 border-blue-300/80 text-blue-950 shadow-sm animate-pulse ring-2 ring-blue-300/50'
            : 'bg-white border-slate-200/90 shadow-xs text-slate-800'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Status Icon & Info */}
          <div className="flex items-start sm:items-center gap-3.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-xs transition-colors ${
                !isOnline
                  ? 'bg-amber-500 text-white'
                  : isSyncing
                  ? 'bg-blue-600 text-white animate-pulse ring-4 ring-blue-200/80'
                  : realtimeStatus === 'connected'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-700 text-white'
              }`}
            >
              {!isOnline ? (
                <WifiOff className="w-5 h-5" />
              ) : isSyncing ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Database className="w-5 h-5 text-emerald-200" />
              )}
            </div>

            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-black uppercase tracking-wider text-slate-900 flex items-center gap-1.5 break-words">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                  <span>State Executive Real-Time Data Sync Gateway</span>
                </span>

                {/* Real-time Status Pill (Rentora CDC Stream Architecture) */}
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    !isOnline
                      ? 'bg-amber-200/80 text-amber-950 border border-amber-300'
                      : isSyncing
                      ? 'bg-blue-100 text-blue-900 border border-blue-300 animate-pulse ring-2 ring-blue-200'
                      : realtimeStatus === 'connected'
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-slate-100 text-slate-700 border border-slate-300'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      !isOnline
                        ? 'bg-amber-600'
                        : isSyncing
                        ? 'bg-blue-600 animate-ping'
                        : realtimeStatus === 'connected'
                        ? 'bg-emerald-600 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  />
                  {!isOnline
                    ? 'Sync Paused (Offline Mode)'
                    : isSyncing
                    ? 'Synchronizing with Database...'
                    : realtimeStatus === 'connected'
                    ? 'Live Stream Active (Supabase CDC)'
                    : autoSyncEnabled
                    ? 'Auto-Sync Active (Polling Heartbeat)'
                    : 'Auto-Sync Paused'}
                </span>

                {/* Database Row Indicator */}
                <span className="text-[10px] font-medium hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md border bg-slate-100/90 text-slate-700 border-slate-200/80 font-mono">
                  <Database className="w-3 h-3 text-emerald-600" />
                  <span>{activities.length} rows confirmed in DB</span>
                </span>
              </div>

              {/* Exact and Relative Timestamps for Database and PTR Sync */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="text-slate-600 font-semibold">Last Cloud DB Sync:</span>
                  <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 tabular-nums">
                    {dbSyncFormatted.full}
                  </span>
                  {dbSyncFormatted.relative && (
                    <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      {dbSyncFormatted.relative}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-slate-500 text-[11px]">
                  <span>PTR Telemetry: {ptrSyncFormatted.relative || 'Synced'}</span>
                </div>

                {pendingSyncCount > 0 && !isSyncing && (
                  <span className="text-[11px] font-bold text-amber-900 bg-amber-100/90 px-2.5 py-0.5 rounded-full border border-amber-300">
                    {pendingSyncCount} queued field record(s) pending sync
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right Section: Action Controls */}
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-200/70 w-full lg:w-auto">
            <button
              onClick={() => setIsSupabaseModalOpen(true)}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-all border shadow-2xs cursor-pointer ${
                isSupabaseActive
                  ? 'bg-teal-50 text-teal-900 border-teal-300 hover:bg-teal-100'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
              title="Configure Supabase cloud database credentials, schema migration, or push live records"
            >
              <Database className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span className="truncate">Supabase Cloud DB</span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isSupabaseActive ? 'bg-emerald-500 ring-2 ring-emerald-300' : 'bg-amber-500'
                }`}
              />
            </button>

            <button
              onClick={toggleAutoSync}
              className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition-all border text-center cursor-pointer ${
                autoSyncEnabled
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                  : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
              }`}
              title="Toggle automated background synchronization"
            >
              Auto-Sync: {autoSyncEnabled ? 'ON' : 'PAUSED'}
            </button>

            {/* PRIMARY RENTORA REVALIDATION BUTTON */}
            <button
              onClick={handleTriggerDatabaseSync}
              disabled={!isOnline || isSyncing}
              className="col-span-2 sm:col-auto flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-1.5 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-lg text-xs font-bold shadow-xs transition-all active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              title="Revalidate and fetch latest activities from Supabase cloud database"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Database Now'}</span>
            </button>

            {/* SECONDARY PTR TELEMETRY BUTTON */}
            <button
              onClick={handleTriggerSync}
              disabled={!isOnline || isSyncing}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium border border-slate-300 transition-all active:scale-95 disabled:opacity-40 cursor-pointer"
              title="Run security PTR synchronization"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
              <span>Sync PTR</span>
            </button>
          </div>
        </div>

        {/* Global OfflineSyncBanner alignment footer when offline */}
        {!isOnline && (
          <div className="mt-2.5 pt-2.5 border-t border-amber-200/90 text-[11px] text-amber-900 flex items-center justify-between">
            <span className="text-justified block">
              <strong>Offline Mode Notice:</strong> In full alignment with the Global OfflineSyncBanner, all PTR security test runs and mathematical assertions are securely queued in browser storage. Auto-sync will dispatch telemetry to the State Cloud the moment network connectivity resumes.
            </span>
          </div>
        )}
      </section>

      {/* Primary Tab Navigation */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        {/* Compact Mobile Workspace Selector */}
        <div className="sm:hidden w-full space-y-1.5">
          <label
            htmlFor="executive-mobile-tab-select"
            className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block"
          >
            Executive Workspace Section
          </label>
          <select
            id="executive-mobile-tab-select"
            value={activeTab}
            onChange={(e) => setActiveTab(e.target.value as typeof activeTab)}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-[#0E6B4D]/35 bg-white text-sm font-bold text-slate-900 shadow-2xs focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
          >
            <option value="trends">Trend Analysis &amp; YoY Progress</option>
            <option value="barchart">31-LGA Bar Chart Comparison</option>
            <option value="quarterly-kpi">Quarterly Milestones &amp; KPIs</option>
            <option value="queue">
              State Review Queue ({pendingQueue.length} pending)
            </option>
            <option value="published">
              Published Records ({publishedActivities.length})
            </option>
            <option value="comparative">31-LGA Comparative Index</option>
            <option value="hcd-settings">HCD Settings Dashboard (4 Settings)</option>
            <option value="targets">Target Management &amp; Approvals</option>
            <option value="state-activities">State-Level Activities Module</option>
            <option value="audit">
              Audit Trail &amp; Change Log ({auditLogs.length + activities.length})
            </option>
            <option value="ptr">PTR Security &amp; Math Tests (Live QA)</option>
          </select>
        </div>

        <div className="hidden sm:flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-600 w-full">
          <button
            onClick={() => setActiveTab('trends')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'trends'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-800 shrink-0" />
            <span>Trend Analysis & YoY Progress</span>
          </button>

          <button
            onClick={() => setActiveTab('barchart')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'barchart'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 shrink-0" />
            <span>31-LGA Bar Chart Comparison</span>
          </button>

          <button
            onClick={() => setActiveTab('quarterly-kpi')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'quarterly-kpi'
                ? 'bg-white text-[#093326] shadow-xs font-bold ring-1 ring-[#0E6B4D]/35'
                : 'hover:text-slate-900 text-slate-600'
            }`}
          >
            <Flag className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0E6B4D] shrink-0" />
            <span>Quarterly Milestones &amp; KPIs</span>
          </button>

          <button
            onClick={() => setActiveTab('queue')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'queue'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <span>State Review Queue</span>
            {pendingQueue.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-blue-600 text-white font-bold">
                {pendingQueue.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('published')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'published'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <span>Published Records ({publishedActivities.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('comparative')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'comparative'
                ? 'bg-white text-slate-900 shadow-xs font-bold'
                : 'hover:text-slate-900'
            }`}
          >
            <span>31-LGA Comparative Index</span>
          </button>

          <button
            onClick={() => setActiveTab('hcd-settings')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'hcd-settings'
                ? 'bg-white text-emerald-950 shadow-xs font-bold ring-1 ring-emerald-400'
                : 'hover:text-slate-900 text-slate-600'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
            <span>HCD Settings Dashboard</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              4 Settings
            </span>
          </button>

          <button
            onClick={() => setActiveTab('targets')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'targets'
                ? 'bg-white text-emerald-950 shadow-xs font-bold ring-1 ring-emerald-400'
                : 'hover:text-slate-900 text-slate-600'
            }`}
          >
            <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
            <span>Target Management & Approvals</span>
          </button>

          <button
            onClick={() => setActiveTab('state-activities')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'state-activities'
                ? 'bg-white text-emerald-950 shadow-xs font-bold ring-1 ring-emerald-400'
                : 'hover:text-slate-900 text-slate-600'
            }`}
          >
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 shrink-0" />
            <span>State-Level Activities</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
              Module
            </span>
          </button>

          <button
            onClick={() => setActiveTab('audit')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-white text-emerald-950 shadow-xs font-bold ring-1 ring-emerald-400'
                : 'hover:text-slate-900 text-slate-600'
            }`}
          >
            <History className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-800 shrink-0" />
            <span>Audit Trail & Change Log</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold tabular-nums bg-emerald-100 text-emerald-900 border border-emerald-300">
              {auditLogs.length + activities.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('ptr')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg transition-colors flex items-center gap-1.5 sm:gap-2 text-left cursor-pointer ${
              activeTab === 'ptr'
                ? 'bg-white text-amber-950 shadow-xs font-bold ring-1 ring-amber-300'
                : 'hover:text-amber-900 text-slate-600'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-700 shrink-0" />
            <span>PTR Security & Math Tests</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
              Live QA
            </span>
          </button>
        </div>
      </div>

      {/* ACTIVE HEADER LGA SCOPE BANNER */}
      {selectedLgaObj && (
        <div className="no-print bg-emerald-50/90 border border-[#0E6B4D]/25 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-950">
            <MapPin className="w-4 h-4 text-[#0E6B4D] shrink-0" />
            <span>
              <strong>Active LGA Filter:</strong> {selectedLgaObj.name} LGA ({selectedLgaObj.senatorialDistrict}) ·{' '}
              <span className="font-mono tabular-nums font-semibold">
                {publishedActivities.length} published · {pendingQueue.length} pending
              </span>
            </span>
          </div>
          {onChangeSelectedLgaFilter && (
            <button
              type="button"
              onClick={() => onChangeSelectedLgaFilter(null)}
              className="px-3 py-1 rounded-lg bg-white hover:bg-emerald-100 border border-[#0E6B4D]/30 text-[#0E6B4D] font-bold transition-colors cursor-pointer"
            >
              Show All 31 LGAs
            </button>
          )}
        </div>
      )}

      {/* ROW OF SUMMARY CARDS ABOVE THE CHARTS */}
      {(activeTab === 'trends' || activeTab === 'barchart') && (
        <ExecutiveSummaryCards activities={scopedActivities} />
      )}

      {/* TAB 0: TREND ANALYSIS & YEAR-OVER-YEAR PROGRESS (RECHARTS) */}
      {activeTab === 'trends' && (
        <ExecutiveTrendCharts activities={scopedActivities} />
      )}

      {/* TAB 0.5: 31-LGA SIDE-BY-SIDE BAR CHART COMPARISON (RECHARTS) */}
      {activeTab === 'barchart' && (
        <ExecutiveLgaComparisonChart
          activities={activities}
          selectedLgaId={selectedLgaFilter}
        />
      )}

      {/* TAB 1: PENDING APPROVAL QUEUE */}
      {activeTab === 'queue' && (
        <div className="space-y-subsection">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search pending submissions by title, LGA, or community..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700"
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <select
                value={selectedPillarFilter}
                onChange={(e) => setSelectedPillarFilter(e.target.value)}
                className="w-full sm:w-auto text-xs p-2.5 rounded-xl border border-slate-300 bg-white font-medium text-slate-700"
              >
                <option value="all">All Strategic Pillars</option>
                {pillars.map((p) => (
                  <option key={p.pillar_code} value={p.pillar_code}>
                    {p.display_name}
                  </option>
                ))}
              </select>

              <button
                onClick={() => setShowCleanupPanel((s) => !s)}
                className="w-full sm:w-auto px-3 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                title="Inspect superseded evidence files queued for storage cleanup"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Vault Cleanup Queue</span>
                <span className="font-mono text-[11px] tabular-nums text-emerald-800">
                  ({cleanupQueue.filter((c) => c.status === 'pending').length})
                </span>
              </button>
            </div>
          </div>

          {/* Batch Verification & Dossier Export Toolbar */}
          {filteredPending.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleSelectAllFilteredPending}
                  className="flex items-center gap-2 font-bold text-slate-800 hover:text-emerald-900 cursor-pointer"
                >
                  {filteredPending.length > 0 &&
                  filteredPending.every((a) => selectedPendingIds.includes(a.id)) ? (
                    <CheckSquare className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400" />
                  )}
                  <span>
                    Select All Filtered ({selectedPendingIds.length} of {filteredPending.length} selected)
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleBatchExportSelectedPdf}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {selectedPendingIds.length > 0
                      ? `Export Selected Dossiers PDF (${selectedPendingIds.length})`
                      : `Export All Queue Dossiers PDF (${filteredPending.length})`}
                  </span>
                </button>

                {isSuperAdmin && selectedPendingIds.length > 0 && (
                  <button
                    onClick={handleBatchApproveSelected}
                    disabled={isBatchProcessing}
                    className="px-4 py-1.5 rounded-lg bg-[#0E6B4D] hover:bg-[#09523A] text-white font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {isBatchProcessing
                        ? 'Approving Batch...'
                        : `Batch Approve & Publish (${selectedPendingIds.length})`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Collapsible Superseded Evidence Storage Cleanup Queue */}
          {showCleanupPanel && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Superseded Evidence Storage Cleanup Queue (hcd-evidence-vault)
                  </h4>
                  <p className="text-xs text-slate-500 text-justified">
                    Tracks superseded storage paths when an LGA Desk Officer replaces an attachment or attendance sheet and bucket RLS retains the old object for administrative review.
                  </p>
                </div>
                <button
                  onClick={() => setShowCleanupPanel(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Hide
                </button>
              </div>

              {cleanupQueue.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                  No superseded storage objects are currently queued for cleanup.
                </div>
              ) : (
                <>
                  {/* Mobile Cards for Cleanup Queue */}
                  <div className="md:hidden space-y-2.5">
                    {cleanupQueue.slice(0, 20).map((item) => (
                      <div
                        key={`mobile-cleanup-${item.id}`}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-mono text-[11px] text-slate-800 break-all">
                            {item.storage_path}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] uppercase font-bold shrink-0">
                            {item.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {item.lga_id || '—'} · {item.activity_id || '—'} · {item.queued_by_name || 'Officer'}
                        </div>
                        {item.status === 'pending' && isSuperAdmin ? (
                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              onClick={() => handleResolveCleanupItem(item, 'purge')}
                              className="py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Purge Object
                            </button>
                            <button
                              onClick={() => handleResolveCleanupItem(item, 'retain')}
                              className="py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px] cursor-pointer"
                            >
                              Retain
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 block">Resolved</span>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table for Cleanup Queue */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="py-2 px-3">Storage Path</th>
                          <th className="py-2 px-3">LGA / Activity</th>
                          <th className="py-2 px-3">Queued By</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cleanupQueue.slice(0, 20).map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 px-3 font-mono text-[11px] text-slate-800">
                              {item.storage_path}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {item.lga_id || '—'} · {item.activity_id || '—'}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {item.queued_by_name || 'Officer'}
                            </td>
                            <td className="py-2 px-3 font-mono text-[11px] uppercase">
                              {item.status}
                            </td>
                            <td className="py-2 px-3 text-right">
                              {item.status === 'pending' && isSuperAdmin ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleResolveCleanupItem(item, 'purge')}
                                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    Purge Object
                                  </button>
                                  <button
                                    onClick={() => handleResolveCleanupItem(item, 'retain')}
                                    className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                  >
                                    Retain
                                  </button>
                                </div>
                              ) : (
                                <span className="text-slate-400">Resolved</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {filteredPending.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <FileCheck className="w-12 h-12 text-emerald-600 mx-auto" />
              <h4 className="text-base font-bold text-slate-800">
                All submissions reviewed and validated!
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                No activity records are currently pending executive cabinet sign-off. New entries submitted from any of the 31 LGA desks will populate here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredPending.map((activity, idx) => {
                const isSelected = selectedPendingIds.includes(activity.id);
                const proximityAlerts = detectProximityDuplicates(activity, activities, 150);
                return (
                  <KineticActivityCard
                    key={activity.id}
                    variant="compact"
                    animateEntrance
                    delayIndex={idx}
                    className={`rounded-2xl border overflow-hidden p-4 sm:p-6 space-y-4 group ${
                      isSelected
                        ? 'border-emerald-700 ring-1 ring-emerald-700/30'
                        : 'border-emerald-900/15 hover:border-emerald-700/35'
                    }`}
                  >
                    {/* Top Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <button
                          onClick={() => toggleSelectPending(activity.id)}
                          className="mt-1 text-slate-400 hover:text-emerald-800 cursor-pointer"
                          aria-label={`Select ${activity.title} for batch action`}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                            <span className="font-bold text-emerald-950">
                              {activity.lgaName} LGA
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-600 font-medium">
                              {getPillarDisplayName(activity.pillar)}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 font-mono text-[11px] tabular-nums">
                              Submitted {new Date(activity.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 mt-1.5 leading-snug">
                            {activity.title}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5">
                            Location: <strong>{activity.community}</strong> · Desk Officer: <strong>{activity.leadOfficer}</strong> ({activity.officerContact})
                          </p>
                        </div>
                      </div>

                      <div className="text-left sm:text-right sm:shrink-0 bg-[#FAF9F5] p-2.5 rounded-xl border border-[#ECEEE8]">
                        <span className="text-[10px] text-slate-500 block uppercase font-semibold">
                          Budget & Beneficiaries
                        </span>
                        <div className="text-sm font-black text-slate-900 font-mono tabular-nums">
                          {activity.beneficiariesTotal.toLocaleString()} Beneficiaries
                        </div>
                        <div className="text-xs text-[#0E6B4D] font-bold font-mono tabular-nums">
                          ₦ {(activity.budgetNgn / 1000000).toFixed(1)}M NGN
                        </div>
                      </div>
                    </div>

                    {/* GIS Proximity & Duplicate Submission Alert */}
                    {proximityAlerts.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                          <div className="content-justified">
                            <strong className="font-bold">
                              GIS Proximity Alert ({proximityAlerts.length} nearby record{proximityAlerts.length > 1 ? 's' : ''} in same pillar):
                            </strong>{' '}
                            <span>{proximityAlerts[0].summary}</span>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const matched = activities.find(
                              (a) => a.id === proximityAlerts[0].matchedActivityId
                            );
                            if (matched) onViewActivity(matched);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 font-bold text-[11px] shrink-0 cursor-pointer"
                        >
                          Compare Nearby Record
                        </button>
                      </div>
                    )}

                    {/* Verification Assets Inspection Strip */}
                    <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        {activity.mediaAssets[0] && (
                          <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-slate-300">
                            <ActivityMediaImage
                              media={activity.mediaAssets[0]}
                              activityTitle={activity.title}
                              pillar={activity.pillar}
                              aspectRatioClass="w-14 h-14"
                              showBadgeOverlays={false}
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900">
                            Verification Assets: {activity.mediaAssets.length} Proof(s)
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            {activity.mediaAssets[0]?.exifVerified ? (
                              <span className="text-emerald-700 font-bold">
                                ✓ EXIF Coordinates Validated
                              </span>
                            ) : (
                              <span className="text-slate-600">
                                Documented Evidence
                              </span>
                            )}
                            <span>·</span>
                            <span className="break-all">Registry: {activity.attendanceSheetFileName || 'Attached PDF'}</span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => onViewActivity(activity)}
                        className="w-full sm:w-auto justify-center px-3 py-2 sm:py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg font-semibold text-xs transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect Full Dossier
                      </button>
                    </div>

                    {/* Notes from LGA Officer */}
                    {activity.submissionNotes && (
                      <div className="text-xs text-slate-600 bg-emerald-50/40 p-2.5 rounded-lg border border-emerald-100 content-justified">
                        <strong className="text-emerald-950 font-bold">LGA Notes:</strong> {activity.submissionNotes}
                      </div>
                    )}

                    {/* Rejection / Feedback Input Box if active */}
                    {rejectingId === activity.id && (
                      <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3 animate-in fade-in">
                        <label className="text-xs font-bold text-red-900 block">
                          Specify Feedback & Rejection Reason for {activity.lgaName} Desk:
                        </label>
                        <textarea
                          rows={2}
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g. Please re-upload signed attendance sheets with ward council seal."
                          className="w-full text-xs p-2.5 rounded-lg border border-red-300 bg-white focus:outline-none focus:ring-2 focus:ring-red-600"
                        />
                        <div className="flex items-center gap-2 justify-end">
                          <button
                            onClick={() => {
                              setRejectingId(null);
                              setRejectReason('');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={handleConfirmReject}
                            className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-bold"
                          >
                            Confirm Return to LGA
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Super-Admin Action Buttons */}
                    <div className="pt-2.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                        Equation: ♂ {activity.beneficiariesMale} + ♀ {activity.beneficiariesFemale} = {activity.beneficiariesTotal} (Verified)
                      </span>

                      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
                        <button
                          onClick={() => setRejectingId(activity.id)}
                          className="w-full sm:w-auto justify-center px-3.5 py-2 bg-white hover:bg-red-50 text-red-700 border border-red-200 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Return with Feedback
                        </button>

                        <button
                          onClick={() => handleApprove(activity.id, activity.title)}
                          className="w-full sm:w-auto justify-center px-5 py-2 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-lg text-xs font-bold shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve & Publish
                        </button>
                      </div>
                    </div>
                  </KineticActivityCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PUBLISHED RECORDS & IMMUTABILITY REVERSAL */}
      {activeTab === 'published' && (
        <div className="space-y-4">
          <div className="p-4 bg-emerald-50/60 border border-emerald-200/80 rounded-xl text-xs text-emerald-950 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-800 shrink-0" />
              <span className="text-justified block">
                <strong>Data Immutability Protocol:</strong> All {publishedActivities.length} published records are locked against LGA modification. Only State Super-Admins can unlock or revert a record if audits require revisions.
              </span>
            </div>
          </div>

          {/* Mobile Cards for Published Records */}
          <div className="md:hidden space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
            {publishedActivities.map((act) => (
              <div
                key={`mobile-pub-${act.id}`}
                className="bg-white rounded-2xl border border-[#E3E6DF] shadow-xs p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-emerald-900">{act.lgaName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 font-medium">{getPillarDisplayName(act.pillar)}</span>
                    </div>
                    <h4 className="font-bold text-slate-900 text-sm leading-snug mt-1 break-words">
                      {act.title}
                    </h4>
                    <span className="text-[11px] text-slate-500 block mt-0.5">{act.community}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 block">Beneficiaries</span>
                    <strong className="font-mono font-bold text-slate-900 tabular-nums">
                      {act.beneficiariesTotal.toLocaleString()}
                    </strong>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 block">Budget</span>
                    <strong className="font-mono font-bold text-[#0E6B4D] tabular-nums">
                      ₦ {(act.budgetNgn / 1000000).toFixed(1)}M
                    </strong>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 block">Reviewed By</span>
                    <span className="font-medium text-slate-700 truncate block">
                      {act.reviewedBy || 'Executive'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => onViewActivity(act)}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Inspect Dossier
                  </button>
                  {isSuperAdmin && (
                    <button
                      onClick={() => handleRevert(act.id)}
                      className="flex-1 min-h-[38px] px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-lg font-semibold border border-amber-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock / Revert
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table for Published Records */}
          <div className="hidden md:block bg-white rounded-2xl border border-[#E3E6DF] shadow-sm max-h-[540px] overflow-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#FAF9F5] text-slate-600 uppercase font-bold text-[10px] tracking-wider shadow-[inset_0_-1px_0_#E3E6DF]">
                <tr>
                  <th className="py-3 px-4 whitespace-nowrap">LGA</th>
                  <th className="py-3 px-4 whitespace-nowrap">Activity Title</th>
                  <th className="py-3 px-4 whitespace-nowrap">Pillar</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Beneficiaries</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Budget</th>
                  <th className="py-3 px-4 whitespace-nowrap">Reviewed By</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE8]">
                {publishedActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-[#FAF9F5]/70 transition-colors">
                    <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                      {act.lgaName}
                    </td>
                    <td className="py-3 px-4 max-w-xs font-medium text-slate-900">
                      <span className="truncate block">{act.title}</span>
                      <span className="text-[10px] text-slate-500">{act.community}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {getPillarDisplayName(act.pillar)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {act.beneficiariesTotal.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#0E6B4D] font-semibold tabular-nums whitespace-nowrap">
                      ₦ {(act.budgetNgn / 1000000).toFixed(1)}M
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px] whitespace-nowrap">
                      {act.reviewedBy || 'State Executive'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => onViewActivity(act)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                          title="View Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {isSuperAdmin && (
                          <button
                            onClick={() => handleRevert(act.id)}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded text-[11px] font-semibold border border-amber-200 transition-colors flex items-center gap-1"
                            title="Revert back to Draft"
                          >
                            <Unlock className="w-3 h-3" />
                            Unlock / Revert
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 31-LGA COMPARATIVE HUMAN CAPITAL INDEX (STRICTLY DATABASE GROUNDED) */}
      {activeTab === 'comparative' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-card-pad sm:p-card-pad-lg space-y-subsection">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  31-LGA Human Capital Performance Matrix
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 font-mono">
                  {reportingLgaCount} / 31 Councils Active
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 text-justified">
                Authentic cross-council ranking derived strictly from published database records. Unrecorded councils display as pending.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setActiveTab('barchart')}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <BarChart2 className="w-3.5 h-3.5 text-amber-700" />
                31-LGA Bar Chart
              </button>
              <button
                onClick={() => setActiveTab('trends')}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                View Growth & YoY Charts
              </button>
              <button
                onClick={handleExportPdfMatrix}
                className="px-3 py-1.5 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Export Index PDF
              </button>
              <button
                onClick={handleExportCsv}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3 h-3" />
                Export Index CSV
              </button>
            </div>
          </div>

          {/* Filtering and Search Controls for Comparative Table */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-50/70 p-3 rounded-xl border border-slate-200/80 text-xs">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search council by name or district..."
                value={comparativeSearch}
                onChange={(e) => setComparativeSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-700"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 font-medium">Filter:</span>
              <button
                onClick={() => setComparativeFilter('all')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  comparativeFilter === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                All 31 Councils ({rankedLgas.length})
              </button>
              <button
                onClick={() => setComparativeFilter('reporting')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  comparativeFilter === 'reporting'
                    ? 'bg-emerald-800 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Reporting Only ({reportingLgaCount})
              </button>
              <button
                onClick={() => setComparativeFilter('pending')}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all ${
                  comparativeFilter === 'pending'
                    ? 'bg-amber-800 text-white shadow-2xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                Pending Returns ({31 - reportingLgaCount})
              </button>
            </div>
          </div>

          {/* Mobile Rank Cards for 31-LGA Comparative Matrix */}
          <div className="md:hidden space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredRankedLgas.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-400 rounded-xl border border-[#E3E6DF]">
                No LGA councils match the current search or filter.
              </div>
            ) : (
              filteredRankedLgas.map((item) => (
                <div
                  key={`mobile-rank-${item.id}`}
                  className="p-3.5 rounded-xl border border-[#E3E6DF] bg-[#FAF9F5]/60 space-y-2 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg font-mono font-black text-xs flex items-center justify-center shrink-0 ${
                          item.rank !== '—'
                            ? 'bg-emerald-100 text-[#0E6B4D]'
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {item.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-sm truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {item.senatorialDistrict}
                        </div>
                      </div>
                    </div>

                    {item.hasData ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                        Pending
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block">Projects</span>
                      <strong className="font-mono font-bold text-slate-900 tabular-nums">
                        {item.projectCount}
                      </strong>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block">Beneficiaries</span>
                      <strong className="font-mono font-bold text-slate-900 tabular-nums">
                        {item.hasData ? item.totalBen.toLocaleString() : '—'}
                      </strong>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block">Capital</span>
                      <strong className="font-mono font-semibold text-[#0E6B4D] tabular-nums">
                        {item.totalBudget > 0 ? `₦ ${(item.totalBudget / 1000000).toFixed(1)}M` : '—'}
                      </strong>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table for 31-LGA Comparative Matrix */}
          <div className="hidden md:block max-h-[540px] overflow-auto rounded-xl border border-[#E3E6DF]">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#FAF9F5] text-slate-600 uppercase font-bold text-[10px] tracking-wider shadow-[inset_0_-1px_0_#E3E6DF]">
                <tr>
                  <th className="py-2.5 px-3 whitespace-nowrap">Rank</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">LGA Council</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Senatorial District</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Population Est.</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Published Projects</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Beneficiaries Reached</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Capital Invested</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Data Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE8] font-sans">
                {filteredRankedLgas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      No LGA councils match the current search or filter.
                    </td>
                  </tr>
                ) : (
                  filteredRankedLgas.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FAF9F5]/70 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-500 tabular-nums whitespace-nowrap">
                        {item.rank !== '—' ? (
                          <span className="text-[#0E6B4D] font-black">{item.rank}</span>
                        ) : (
                          <span className="text-slate-300 font-normal">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {item.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                        {item.senatorialDistrict}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {item.populationEstimate.toLocaleString()}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            item.hasData
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'text-slate-400'
                          }`}
                        >
                          {item.projectCount}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {item.hasData ? item.totalBen.toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-[#0E6B4D] font-semibold tabular-nums whitespace-nowrap">
                        {item.totalBudget > 0 ? `₦ ${(item.totalBudget / 1000000).toFixed(1)}M` : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {item.hasData ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            Verified in DB
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                            Awaiting Submission
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-PANEL: HCD SETTINGS INITIATIVE DASHBOARD */}
      {activeTab === 'hcd-settings' && (
        <div className="space-y-4">
          <HcdSettingsDashboard defaultLgaId={selectedLgaFilter ?? 'all'} />
        </div>
      )}

      {/* SUB-PANEL: QUARTERLY MILESTONE & KPI TARGET TRACKING */}
      {activeTab === 'quarterly-kpi' && (
        <div className="space-y-4">
          <QuarterlyMilestoneKpiTracker
            activities={scopedActivities}
            onViewActivity={onViewActivity}
            onNavigateToTargets={() => setActiveTab('targets')}
          />
        </div>
      )}

      {/* SUB-PANEL: TARGET MANAGEMENT & APPROVAL WORKFLOW */}
      {activeTab === 'targets' && (
        <div className="space-y-4">
          <TargetManagementPanel onTargetUpdated={revalidateActivities} />
        </div>
      )}

      {/* SUB-PANEL: DEDICATED STATE-LEVEL ACTIVITIES REPORTING MODULE */}
      {activeTab === 'state-activities' && (
        <div className="space-y-4">
          <StateActivitiesWorkspace />
        </div>
      )}

      {/* SUB-PANEL: EXECUTIVE AUDIT LOGGING & SENSITIVE CHANGE LEDGER */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <AuditLogPanel onViewActivity={onViewActivity} />
        </div>
      )}

      {/* SUB-PANEL: PTR SECURITY & MATHEMATICAL TESTS */}
      {activeTab === 'ptr' && (
        <div className="space-y-4">
          <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-amber-900">
            <div className="flex items-start sm:items-center gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <span className="text-justified block">
                <strong>Integrated Executive Sub-Panel:</strong> Executing live security sandboxing, cross-tenant isolation enforcement, and mathematical ingestion audits directly within the State Executive suite.
              </span>
            </div>
            <button
              onClick={() => setActiveTab('trends')}
              className="text-amber-800 font-bold hover:underline shrink-0 self-start sm:self-auto sm:ml-4"
            >
              Back to Overview
            </button>
          </div>

          <PtrTestModal embedded={true} />
        </div>
      )}

      {/* Print-Only Executive Briefing Verification Footer & Endorsement */}
      <div className="executive-print-only mt-8 pt-4 border-t border-slate-300 break-inside-avoid">
        <div className="flex items-end justify-between gap-6 text-[8.5pt] text-slate-600">
          <div className="max-w-lg leading-relaxed">
            <div className="font-bold text-[#0E6B4D]">
              ARISE Agenda Human Capital Development Transparency Portal
            </div>
            <div className="text-justified">
              This executive briefing reflects live Cabinet-verified metrics and static chart snapshots generated from the Akwa Ibom State 31-LGA HCD Repository.
            </div>
          </div>
          <div className="text-right shrink-0 space-y-4">
            <div className="border-b border-slate-400 w-52 ml-auto" />
            <div className="font-semibold text-slate-800">
              State HCD Coordinator / Executive Endorsement
            </div>
          </div>
        </div>
      </div>

      {/* Supabase Cloud DB Connection & Schema Management Modal */}
      <SupabaseModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
      />
    </div>
  );
};

import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { ALL_31_LGAS, PILLARS, getLgaById } from '../../data/lgas';
import { HCDActivity, ActivityStatus } from '../../types';
import { LgaReportExportCentre } from '../reports/LgaReportExportCentre';
import { HcdSettingsDashboard } from '../dashboard/HcdSettingsDashboard';
import { ActivityMediaImage } from '../common/ActivityMediaImage';
import { KineticActivityCard } from '../common/MotionPrimitives';
import { ImpactPulse } from '../common/ImpactPulse';
import { ActivityDraftEditorModal } from './ActivityDraftEditorModal';
import { evaluateActivityEditPermission } from '../../services/mediaService';
import {
  Building2,
  PlusCircle,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileEdit,
  Trash2,
  Send,
  Eye,
  ShieldAlert,
  MapPin,
  FileText,
  Lock,
  ArrowRight,
  Flag,
  FileSpreadsheet,
  RefreshCw,
  WifiOff,
} from 'lucide-react';

interface LgaDashboardProps {
  onOpenCreateWizard: () => void;
  onOpenRoleSwitcher: () => void;
  onViewActivity: (activity: HCDActivity) => void;
  externalSelectedLgaId?: string | null;
  onExternalLgaChange?: (lgaId: string | null) => void;
}

export const LgaDashboard: React.FC<LgaDashboardProps> = ({
  onOpenCreateWizard,
  onOpenRoleSwitcher,
  onViewActivity,
  externalSelectedLgaId,
}) => {
  const { currentUser } = useAuth();
  const {
    activities,
    submitActivityForReview,
    deleteActivity,
    getPillarDisplayName,
    pendingOperations,
    retryQueuedOperation,
    syncOfflineQueue,
    isOnline,
    isSyncing,
  } = useData();
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editorInitialSection, setEditorInitialSection] = useState<
    'identification' | 'resources' | 'milestones' | 'measurements' | 'evidence' | undefined
  >(undefined);
  const [retryingOpId, setRetryingOpId] = useState<string | null>(null);
  const [queueFeedback, setQueueFeedback] = useState<string | null>(null);

  const editingActivity = editingActivityId
    ? activities.find((a) => a.id === editingActivityId) || null
    : null;

  // Selected LGA to view in workspace
  // An approved LGA Desk Worker is strictly locked to their approved assignedLgaId
  const [selectedLgaIdForExecutive, setSelectedLgaIdForExecutive] = useState<string>(
    externalSelectedLgaId || currentUser.assignedLgaId || 'uyo'
  );

  React.useEffect(() => {
    if (currentUser.role === 'state_admin' && externalSelectedLgaId) {
      setSelectedLgaIdForExecutive(externalSelectedLgaId);
    }
  }, [currentUser.role, externalSelectedLgaId]);

  const activeLgaId =
    currentUser.role === 'lga_admin' && currentUser.assignedLgaId
      ? currentUser.assignedLgaId
      : selectedLgaIdForExecutive;

  const [statusFilter, setStatusFilter] = useState<'ALL' | ActivityStatus>('ALL');
  const [crossTenantAlert, setCrossTenantAlert] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'records' | 'hcd_settings'>('records');

  const currentLga = getLgaById(activeLgaId) || ALL_31_LGAS[0];
  const isAssignedTenant =
    currentUser.role === 'state_admin' ||
    (currentUser.role === 'lga_admin' && currentUser.assignedLgaId === currentLga.id);

  // Filter activities strictly belonging to this LGA
  const lgaActivities = activities.filter((a) => a.lgaId === currentLga.id);

  const filteredActivities = lgaActivities.filter((a) => {
    if (statusFilter === 'ALL') return true;
    return a.status === statusFilter;
  });

  // Calculate stats
  const publishedCount = lgaActivities.filter((a) => a.status === 'PUBLISHED').length;
  const pendingCount = lgaActivities.filter((a) => a.status === 'PENDING_APPROVAL').length;
  const draftCount = lgaActivities.filter((a) => a.status === 'DRAFT').length;
  const rejectedCount = lgaActivities.filter((a) => a.status === 'REJECTED_DRAFT').length;
  const totalBeneficiaries = lgaActivities
    .filter((a) => a.status === 'PUBLISHED')
    .reduce((acc, curr) => acc + curr.beneficiariesTotal, 0);

  const handleSubmitDraft = async (id: string) => {
    const res = await submitActivityForReview(id);
    if (!res.success) {
      setCrossTenantAlert(res.error || 'Failed to submit draft.');
    } else {
      setCrossTenantAlert(null);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteActivity(id);
    if (!res.success) {
      setCrossTenantAlert(res.error || 'Failed to delete record.');
    }
  };

  const handleRetryOp = async (opId: string) => {
    setRetryingOpId(opId);
    setQueueFeedback(null);
    const res = await retryQueuedOperation(opId);
    setRetryingOpId(null);
    if (res.success) {
      setQueueFeedback('Queued operation synchronized successfully.');
    } else {
      setQueueFeedback(res.error || 'Operation still failed to sync. Check connection and try again.');
    }
  };

  const handleSyncAll = async () => {
    setQueueFeedback(null);
    const res = await syncOfflineQueue();
    if (res.failedCount === 0) {
      setQueueFeedback(`Synchronized ${res.syncedCount} queued operation(s).`);
    } else {
      setQueueFeedback(
        `Synced ${res.syncedCount} operation(s), ${res.failedCount} still require retry.`
      );
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg py-dashboard-y space-y-section">
      {/* Workspace Header & Tenant Banner */}
      <div className="bg-white rounded-2xl p-card-pad sm:p-card-pad-lg border border-[#E3E6DF] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100/70 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 max-w-full">
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span>Local Government Area Workspace</span>
            </span>
            <span className="text-xs text-slate-500 font-medium">
              Senatorial District: {currentLga.senatorialDistrict}
            </span>
          </div>

          <h2 className="text-xl sm:text-2xl lg:text-3xl font-black text-slate-900 tracking-tight leading-tight break-words">
            {currentLga.name} Local Government Council
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 max-w-2xl text-justified">
            Autonomous tenancy desk for documenting grassroots human capital development, uploading verified attendance registries, and monitoring approval queues.
          </p>
        </div>

        {/* Tenant selector and Action */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          {currentUser.role === 'lga_admin' ? (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-950 shadow-xs min-w-0">
              <Building2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="truncate">{currentLga.name} LGA (Authorized Jurisdiction)</span>
              <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0 ml-auto sm:ml-1" />
            </div>
          ) : (
            <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                Viewing LGA:
              </label>
              <select
                value={activeLgaId}
                onChange={(e) => {
                  setSelectedLgaIdForExecutive(e.target.value);
                  setCrossTenantAlert(null);
                }}
                className="w-full sm:w-auto text-xs p-2.5 rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                {ALL_31_LGAS.map((lga) => (
                  <option key={lga.id} value={lga.id}>
                    {lga.name} LGA
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => setIsExportModalOpen(true)}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded-xl text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
            title="Download Comprehensive LGA Report"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>Export LGA Report</span>
          </button>

          {isAssignedTenant && (
            <button
              onClick={onOpenCreateWizard}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>New Activity Entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Tenant Boundary Guard Warning (if user is viewing another LGA) */}
      {!isAssignedTenant && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="min-w-0 text-justified">
              <strong className="block text-amber-950 font-bold">
                Read-Only Sandbox View (Tenant Isolation Active):
              </strong>
              You are authenticated as <strong>{currentUser.name}</strong> ({currentUser.assignedLgaName || 'Public'} scope).
              Write operations, draft creation, and mutations targeting <strong>{currentLga.name} LGA</strong> are structurally restricted.
            </div>
          </div>
          <button
            onClick={onOpenRoleSwitcher}
            className="text-xs font-bold underline text-amber-800 hover:text-amber-950 whitespace-nowrap self-start sm:self-auto"
          >
            Switch Account
          </button>
        </div>
      )}

      {crossTenantAlert && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            <span>{crossTenantAlert}</span>
          </div>
          <button
            onClick={() => setCrossTenantAlert(null)}
            className="text-xs font-bold text-red-800"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Offline Sync & Queued Operations Manager */}
      {(pendingOperations.length > 0 || !isOnline) && (
        <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 shadow-xs space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-800 shrink-0">
                {!isOnline ? <WifiOff className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-950">
                  {!isOnline
                    ? 'Offline Field Capture Mode Active'
                    : `Offline Sync Queue (${pendingOperations.length} Pending)`}
                </h3>
                <p className="text-amber-900/80 mt-0.5 text-justified">
                  {!isOnline
                    ? 'Edits and new field drafts are securely preserved in browser storage and will sync automatically once connectivity returns.'
                    : 'These local council changes are queued for synchronization with the central registry.'}
                </p>
              </div>
            </div>

            {isOnline && pendingOperations.length > 0 && (
              <button
                type="button"
                onClick={handleSyncAll}
                disabled={isSyncing}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E6B4D] hover:bg-[#09523A] disabled:opacity-60 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Syncing...' : 'Sync All Queued'}</span>
              </button>
            )}
          </div>

          {queueFeedback && (
            <div className="p-2.5 rounded-lg bg-white border border-amber-200 text-amber-950 font-medium">
              {queueFeedback}
            </div>
          )}

          {pendingOperations.length > 0 && (
            <div className="space-y-2">
              {pendingOperations.map((op) => {
                const titlePreview =
                  typeof op.payload?.title === 'string' && op.payload.title.trim().length > 0
                    ? op.payload.title
                    : op.recordId;
                return (
                  <div
                    key={op.id}
                    className="p-3 rounded-xl bg-white border border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                          {op.operationType}
                        </span>
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                            op.status === 'failed'
                              ? 'bg-red-100 text-red-800'
                              : op.status === 'processing'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {op.status}
                        </span>
                        <span className="font-bold text-slate-900 truncate">{titlePreview}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Record: {op.recordId} · Retries: {op.retryCount}
                      </div>
                      {(op.errorDetails || op.conflictInfo) && (
                        <div className="text-[11px] text-red-700 font-medium">
                          {op.errorDetails || op.conflictInfo}
                        </div>
                      )}
                    </div>

                    {isOnline && (
                      <button
                        type="button"
                        onClick={() => handleRetryOp(op.id)}
                        disabled={retryingOpId === op.id || isSyncing}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-900 font-bold text-[11px] transition-colors cursor-pointer shrink-0"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${retryingOpId === op.id ? 'animate-spin' : ''}`}
                        />
                        <span>{retryingOpId === op.id ? 'Retrying...' : 'Retry'}</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Workspace View Navigation */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 border-b border-slate-200 pb-3">
        <button
          onClick={() => setWorkspaceTab('records')}
          className={`flex items-center justify-between sm:justify-start gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
            workspaceTab === 'records'
              ? 'bg-emerald-900 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Grassroots Activities & Milestones</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
              workspaceTab === 'records' ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
            }`}
          >
            {lgaActivities.length}
          </span>
        </button>

        <button
          onClick={() => setWorkspaceTab('hcd_settings')}
          className={`flex items-center justify-between sm:justify-start gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all text-left cursor-pointer ${
            workspaceTab === 'hcd_settings'
              ? 'bg-emerald-900 text-white shadow-xs'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Flag className="w-4 h-4 text-amber-400 shrink-0" />
            <span>HCD Settings Initiative Dashboard</span>
          </span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
            4 Settings
          </span>
        </button>
      </div>

      {workspaceTab === 'hcd_settings' ? (
        <HcdSettingsDashboard
          defaultLgaId={currentLga.id}
          onRecordInitiative={() => onOpenCreateWizard()}
        />
      ) : (
        <div className="space-y-subsection">
          <ImpactPulse
            variant="compact"
            label={`${currentLga.name} Impact Pulse`}
            projectCount={publishedCount}
            beneficiariesTotal={totalBeneficiaries}
          />

          {/* Metric Cards Row */}
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 md:grid-cols-4 gap-card-gap lg:gap-card-gap-lg">
        <div className="bg-white p-card-pad-sm sm:p-card-pad rounded-2xl border border-[#E3E6DF] shadow-sm min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Verified Beneficiaries
          </span>
          <span className="text-xl sm:text-2xl font-black text-[#0E6B4D] font-mono tabular-nums block mt-1 break-words">
            {totalBeneficiaries.toLocaleString()}
          </span>
          <span className="text-[11px] text-emerald-700 font-medium mt-1 block">
            Published & audited
          </span>
        </div>

        <div className="bg-white p-card-pad-sm sm:p-card-pad rounded-2xl border border-[#E3E6DF] shadow-sm min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Published Records
          </span>
          <span className="text-xl sm:text-2xl font-black text-slate-900 font-mono tabular-nums block mt-1">
            {publishedCount}
          </span>
          <span className="text-[11px] text-slate-500 font-medium mt-1 block">
            Live on State Portal
          </span>
        </div>

        <div className="bg-white p-card-pad-sm sm:p-card-pad rounded-2xl border border-[#E3E6DF] shadow-sm min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            State Review Queue
          </span>
          <span className="text-xl sm:text-2xl font-black text-[#0E7490] font-mono tabular-nums block mt-1">
            {pendingCount}
          </span>
          <span className="text-[11px] text-[#0E7490] font-medium mt-1 block">
            Pending Super-Admin sign-off
          </span>
        </div>

        <div className="bg-white p-card-pad-sm sm:p-card-pad rounded-2xl border border-[#E3E6DF] shadow-sm min-w-0">
          <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block">
            Internal Drafts / Issues
          </span>
          <span className="text-xl sm:text-2xl font-black text-amber-900 font-mono tabular-nums block mt-1">
            {draftCount + rejectedCount}
          </span>
          <span className="text-[11px] text-amber-700 font-medium mt-1 block">
            {rejectedCount > 0 ? `${rejectedCount} returned with feedback` : 'Local working drafts'}
          </span>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="grid grid-cols-2 min-[460px]:flex min-[460px]:flex-wrap items-stretch min-[460px]:items-center gap-1.5 p-1.5 sm:p-1 bg-slate-100 rounded-xl text-xs font-semibold text-slate-600 w-full sm:w-auto">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`min-h-[38px] sm:min-h-0 flex items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
              statusFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            All Records ({lgaActivities.length})
          </button>
          <button
            onClick={() => setStatusFilter('PUBLISHED')}
            className={`min-h-[38px] sm:min-h-0 flex items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
              statusFilter === 'PUBLISHED' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Published ({publishedCount})
          </button>
          <button
            onClick={() => setStatusFilter('PENDING_APPROVAL')}
            className={`min-h-[38px] sm:min-h-0 flex items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
              statusFilter === 'PENDING_APPROVAL' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Pending Review ({pendingCount})
          </button>
          <button
            onClick={() => setStatusFilter('DRAFT')}
            className={`min-h-[38px] sm:min-h-0 flex items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
              statusFilter === 'DRAFT' ? 'bg-white text-slate-900 shadow-xs' : 'hover:text-slate-900'
            }`}
          >
            Drafts ({draftCount})
          </button>
          {rejectedCount > 0 && (
            <button
              onClick={() => setStatusFilter('REJECTED_DRAFT')}
              className={`col-span-2 min-[460px]:col-span-1 min-h-[38px] sm:min-h-0 flex items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors text-center cursor-pointer ${
                statusFilter === 'REJECTED_DRAFT' ? 'bg-white text-red-900 shadow-xs' : 'text-red-700 hover:text-red-900'
              }`}
            >
              Returned ({rejectedCount})
            </button>
          )}
        </div>

        <span className="text-xs text-slate-500">
          Showing {filteredActivities.length} activity record(s) in {currentLga.name}
        </span>
      </div>

      {/* Activities Grid */}
      {filteredActivities.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
          <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
          <h4 className="text-base font-bold text-slate-800">No activity records in this view</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Get started by creating the first human capital initiative for {currentLga.name} LGA.
          </p>
          {isAssignedTenant && (
            <button
              onClick={onOpenCreateWizard}
              className="px-4 py-2 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Create First Entry
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-card-gap lg:gap-card-gap-lg">
          {filteredActivities.map((activity, idx) => {
            const pillar = PILLARS[activity.pillar];
            const isDraft = activity.status === 'DRAFT';
            const isPending = activity.status === 'PENDING_APPROVAL';
            const isPublished = activity.status === 'PUBLISHED';
            const isRejected = activity.status === 'REJECTED_DRAFT';
            const editPerm = evaluateActivityEditPermission(activity, currentUser);

            return (
              <KineticActivityCard
                key={activity.id}
                animateEntrance
                delayIndex={idx}
                className="rounded-2xl border border-emerald-900/15 hover:border-emerald-700/35 overflow-hidden flex flex-col justify-between group"
              >
                <div>
                  {/* Card Media Preview with Secure Resolver & Neutral Fallback */}
                  <ActivityMediaImage
                    media={activity.mediaAssets && activity.mediaAssets.length > 0 ? activity.mediaAssets[0] : null}
                    activityTitle={activity.title}
                    pillar={activity.pillar}
                    lgaName={activity.lgaName}
                    community={activity.community}
                    aspectRatioClass="h-44 w-full"
                    canReupload={editPerm.canEdit}
                    onReuploadRequested={() => {
                      setEditorInitialSection('evidence');
                      setEditingActivityId(activity.id);
                    }}
                  />

                  {/* Card Details */}
                  <div className="p-card-pad space-y-3">
                    {/* Status and Unboxed Metadata */}
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500 text-[11px] min-w-0">
                        <span className="truncate">{getPillarDisplayName(activity.pillar)}</span>
                        <span>·</span>
                        <span className="whitespace-nowrap">{new Date(activity.completionDate).toLocaleDateString()}</span>
                      </div>

                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 ${
                          isPublished
                            ? 'bg-emerald-100 text-emerald-800'
                            : isPending
                            ? 'bg-cyan-100 text-cyan-900'
                            : isRejected
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {activity.status.replace('_', ' ')}
                      </span>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900 line-clamp-2 min-h-[2.5rem] leading-snug">
                      {activity.title}
                    </h4>

                    {/* Feedback box if rejected */}
                    {isRejected && activity.rejectionReason && (
                      <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-1">
                        <span className="font-bold text-[10px] uppercase text-red-800 block">
                          State Cabinet Review Feedback:
                        </span>
                        <p className="text-[11px] leading-relaxed content-justified">
                          "{activity.rejectionReason}"
                        </p>
                      </div>
                    )}

                    {/* Demographic metrics summary */}
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 text-xs pt-1 border-t border-slate-100">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Beneficiaries</span>
                        <strong className="text-slate-900 font-mono tabular-nums text-sm">
                          {activity.beneficiariesTotal.toLocaleString()}
                        </strong>
                        <span className="text-[10px] text-slate-500 block">
                          (♂ {activity.beneficiariesMale} · ♀ {activity.beneficiariesFemale})
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Budget Incurred</span>
                        <strong className="text-slate-900 font-mono tabular-nums text-sm">
                          ₦ {(activity.budgetNgn / 1000000).toFixed(1)}M
                        </strong>
                        <span className="text-[10px] text-slate-500 block truncate">
                          Officer: {activity.leadOfficer}
                        </span>
                      </div>
                    </div>

                    {/* Milestone Phased Progress Bar */}
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 font-medium flex items-center gap-1">
                          <Flag className="w-3 h-3 text-emerald-700" />
                          Phased Progress (
                          {activity.milestones?.length || 3} Phases)
                        </span>
                        <span className="font-bold text-emerald-900 font-mono">
                          {activity.overallProgress !== undefined
                            ? `${activity.overallProgress}%`
                            : activity.status === 'PUBLISHED'
                            ? '100%'
                            : '40%'}
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="bg-emerald-700 h-1.5 rounded-full transition-all"
                          style={{
                            width: `${
                              activity.overallProgress !== undefined
                                ? activity.overallProgress
                                : activity.status === 'PUBLISHED'
                                ? 100
                                : 40
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="p-3.5 sm:p-4 bg-emerald-950/[0.035] border-t border-emerald-900/10 flex flex-wrap items-center justify-between gap-2 text-xs relative z-10">
                  <button
                    onClick={() => onViewActivity(activity)}
                    className="min-h-[36px] sm:min-h-0 flex items-center gap-1.5 font-semibold text-slate-700 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Inspect Proof
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {/* Prominent Edit draft button on every eligible activity card */}
                    {editPerm.canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditorInitialSection(undefined);
                          setEditingActivityId(activity.id);
                        }}
                        className="min-h-[36px] sm:min-h-0 flex items-center gap-1 px-2.5 py-1.5 sm:py-1 bg-white border border-emerald-700/40 hover:bg-emerald-50 text-emerald-900 rounded-md font-bold text-[11px] shadow-2xs transition-colors cursor-pointer"
                        title="Edit activity draft, indicator outcomes, and verification evidence"
                      >
                        <FileEdit className="w-3 h-3 text-emerald-800" />
                        Edit draft
                      </button>
                    )}

                    {/* If Draft or Rejected, can submit to state queue */}
                    {(isDraft || isRejected) && isAssignedTenant && (
                      <button
                        onClick={() => handleSubmitDraft(activity.id)}
                        className="min-h-[36px] sm:min-h-0 flex items-center gap-1 px-2.5 py-1.5 sm:py-1 bg-[#0E6B4D] hover:bg-[#09523A] text-white rounded-md font-semibold text-[11px] transition-colors cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        Submit
                      </button>
                    )}

                    {isPending && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditorInitialSection(undefined);
                          setEditingActivityId(activity.id);
                        }}
                        className="min-h-[36px] sm:min-h-0 flex items-center gap-1 text-[11px] font-semibold text-blue-800 hover:underline cursor-pointer"
                        title="Pending State Executive review — click to view read-only status details"
                      >
                        <Lock className="w-3 h-3" />
                        Pending Lock
                      </button>
                    )}

                    {isPublished && (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                        <Lock className="w-3 h-3" />
                        Immutable
                      </span>
                    )}

                    {/* Database RLS currently reserves activity deletion for State Admins.
                        Do not expose a delete action to LGA Desk Workers. */}
                    {currentUser.role === 'state_admin' && (isDraft || isRejected) && isAssignedTenant && (
                      <button
                        onClick={() => handleDelete(activity.id)}
                        className="h-9 w-9 sm:h-auto sm:w-auto sm:p-1 flex items-center justify-center text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                        title="Delete Record (State Executive only)"
                        aria-label={`Delete activity ${activity.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </KineticActivityCard>
            );
          })}
        </div>
      )}
        </div>
      )}

      {/* Activity Draft & Evidence Editor Modal */}
      <ActivityDraftEditorModal
        activity={editingActivity}
        isOpen={Boolean(editingActivity)}
        initialSection={editorInitialSection}
        onClose={() => {
          setEditingActivityId(null);
          setEditorInitialSection(undefined);
        }}
      />

      {/* Comprehensive LGA Report Export Centre Modal */}
      <LgaReportExportCentre
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        defaultLgaId={activeLgaId}
      />
    </div>
  );
};

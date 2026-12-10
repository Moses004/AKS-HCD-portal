import React, { useState } from 'react';
import { useData } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, Wifi, Database } from 'lucide-react';
import { SupabaseModal } from './SupabaseModal';

export const OfflineSyncBanner: React.FC = () => {
  const { isOnline, pendingSyncCount, syncOfflineQueue, isSyncing: globalSyncing, isSupabaseActive } = useData();
  const { currentUser, isSimulatedOffline, toggleOfflineSimulation } = useAuth();
  const [isSyncingLocal, setIsSyncingLocal] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);

  const isStateAdmin =
    currentUser.isAuthenticated &&
    currentUser.isPrivileged &&
    currentUser.role === 'state_admin';
  const isSyncing = globalSyncing || isSyncingLocal;

  const handleSync = async () => {
    setIsSyncingLocal(true);
    setSyncFeedback(null);
    try {
      const res = await syncOfflineQueue();
      if (res.failedCount > 0) {
        setSyncFeedback(`Synchronized ${res.syncedCount} record(s); ${res.failedCount} requires retry or permission.`);
      } else {
        setSyncFeedback(`Successfully synchronized ${res.syncedCount} queued record(s) & PTR test ledger to state cloud.`);
      }
      setTimeout(() => setSyncFeedback(null), 4500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setSyncFeedback(`Sync failed: ${msg}`);
      setTimeout(() => setSyncFeedback(null), 5000);
    } finally {
      setIsSyncingLocal(false);
    }
  };

  // Only show banner if offline or pending items exist or feedback active
  if (isOnline && pendingSyncCount === 0 && !syncFeedback) {
    return null;
  }

  return (
    <aside aria-label="Field Synchronization Notice" className="bg-amber-500/10 border-b border-amber-500/30 py-2 text-xs">
      <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          {!isOnline ? (
            <div className="w-6 h-6 rounded-md bg-amber-500 text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <WifiOff className="w-3.5 h-3.5" />
            </div>
          ) : (
            <div className="w-6 h-6 rounded-md bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            </div>
          )}

          <div className="min-w-0 leading-snug">
            {!isOnline ? (
              <span className="font-bold text-amber-950">
                Offline Field Mode:{' '}
                <span className="font-normal text-amber-900">
                  <span className="hidden sm:inline">
                    You can draft and record grassroots capacity activities without cellular reception.
                  </span>
                  {pendingSyncCount > 0 ? (
                    <strong className="sm:ml-1 text-amber-950 font-bold">
                      {pendingSyncCount} record(s) queued in local browser cache.
                    </strong>
                  ) : (
                    ' Drafts and PTR test logs are saved locally.'
                  )}
                </span>
              </span>
            ) : (
              <span className="font-bold text-emerald-950">
                Connection Restored:{' '}
                <span className="font-normal text-emerald-900">
                  {pendingSyncCount} queued record(s) ready for State Cloud sync.
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
          {syncFeedback && (
            <span className="text-emerald-800 font-medium flex items-center gap-1 bg-emerald-100 px-2.5 py-1 rounded text-[11px]">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="break-words">{syncFeedback}</span>
            </span>
          )}

          {isStateAdmin && (
            <button
              onClick={() => setIsSupabaseModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-slate-50 border border-slate-300 rounded font-semibold text-slate-700 text-xs transition-colors shadow-2xs cursor-pointer"
              title="Supabase Cloud Database Settings & Sync"
            >
              <Database className="w-3 h-3 text-emerald-700" />
              <span>Supabase DB</span>
              <span className={`w-1.5 h-1.5 rounded-full ${isSupabaseActive ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            </button>
          )}

          {isSimulatedOffline && (
            <button
              onClick={toggleOfflineSimulation}
              className="min-h-[38px] sm:min-h-0 px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded font-semibold text-slate-700 transition-colors cursor-pointer"
            >
              Disable Offline Sim
            </button>
          )}

          {isOnline && pendingSyncCount > 0 && (
            <button
              onClick={handleSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Syncing...' : `Sync ${pendingSyncCount} Queue Now`}
            </button>
          )}
        </div>
      </div>

      {isStateAdmin && (
        <SupabaseModal
          isOpen={isSupabaseModalOpen}
          onClose={() => setIsSupabaseModalOpen(false)}
        />
      )}
    </aside>
  );
};

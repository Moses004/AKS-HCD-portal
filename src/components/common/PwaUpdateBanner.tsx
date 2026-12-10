import React, { useEffect, useState } from 'react';
import { RefreshCw, Sparkles, X } from 'lucide-react';

/**
 * Non-intrusive PWA update prompt.
 * Detects a waiting Service Worker (after a fresh deployment) and lets
 * the user reload cleanly when ready rather than swapping chunks mid-form.
 */
export const PwaUpdateBanner: React.FC = () => {
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('serviceWorker' in navigator) ||
      !import.meta.env.PROD
    ) {
      return;
    }

    let isMounted = true;
    let refreshing = false;

    const handleControllerChange = () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    };

    const trackInstallingWorker = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller && isMounted) {
          setWaitingWorker(worker);
          setDismissed(false);
        }
      });
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    navigator.serviceWorker
      .getRegistration()
      .then((reg) => {
        if (!reg || !isMounted) return;
        if (reg.waiting && navigator.serviceWorker.controller) {
          setWaitingWorker(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          trackInstallingWorker(reg.installing);
        });
      })
      .catch(() => {
        // Non-blocking in environments without active SW
      });

    return () => {
      isMounted = false;
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  if (!waitingWorker || dismissed) {
    return null;
  }

  const handleApplyUpdate = () => {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print bg-gradient-to-r from-[#093326] via-[#0E6B4D] to-[#093326] text-white py-2.5 border-b border-[#E59A1A]/40 shadow-sm"
    >
      <div className="max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-white/10 border border-[#E59A1A]/40 flex items-center justify-center text-[#FBBF24] shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0 leading-snug">
            <span className="font-bold text-white block sm:inline">
              A newer version of AKS-HCD Portal is ready.
            </span>{' '}
            <span className="hidden sm:inline text-emerald-100/85">
              Save any open draft, then refresh to load the latest updates.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleApplyUpdate}
            className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-lg bg-[#E59A1A] hover:bg-[#D97706] text-[#093326] font-bold text-xs shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Now</span>
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss update notification"
            className="h-9 w-9 sm:h-auto sm:w-auto flex items-center justify-center p-1 text-emerald-200 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { ALL_31_LGAS, getLgaById } from '../../data/lgas';
import { useData } from '../../context/DataContext';
import { HCDActivity, LGA } from '../../types';
import { KINETIC_EASE } from './MotionPrimitives';

export type DistrictQuickFilter = 'all' | 'north-east' | 'north-west' | 'south';

export interface LgaQuickFilterOption {
  lga: LGA;
  districtKey: Exclude<DistrictQuickFilter, 'all'>;
  districtShortLabel: string;
  activityCount: number;
  beneficiariesTotal: number;
}

export const resolveDistrictKey = (
  senatorialDistrict: string
): Exclude<DistrictQuickFilter, 'all'> => {
  if (senatorialDistrict.includes('North-East')) return 'north-east';
  if (senatorialDistrict.includes('North-West')) return 'north-west';
  return 'south';
};

export const resolveDistrictShortLabel = (
  districtKey: Exclude<DistrictQuickFilter, 'all'>
): string => {
  if (districtKey === 'north-east') return 'Uyo NE';
  if (districtKey === 'north-west') return 'Ikot Ekpene NW';
  return 'Eket South';
};

export const buildLgaQuickFilterOptions = (
  activities: HCDActivity[],
  includeNonPublished = false
): LgaQuickFilterOption[] => {
  const counts = new Map<string, { activityCount: number; beneficiariesTotal: number }>();

  for (const act of activities) {
    if (!includeNonPublished && act.status !== 'PUBLISHED') continue;
    const key = act.lgaId.toLowerCase();
    const prev = counts.get(key) || { activityCount: 0, beneficiariesTotal: 0 };
    prev.activityCount += 1;
    prev.beneficiariesTotal += act.beneficiariesTotal || 0;
    counts.set(key, prev);
  }

  return [...ALL_31_LGAS]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((lga) => {
      const districtKey = resolveDistrictKey(lga.senatorialDistrict);
      const metrics = counts.get(lga.id.toLowerCase()) || {
        activityCount: 0,
        beneficiariesTotal: 0,
      };
      return {
        lga,
        districtKey,
        districtShortLabel: resolveDistrictShortLabel(districtKey),
        activityCount: metrics.activityCount,
        beneficiariesTotal: metrics.beneficiariesTotal,
      };
    });
};

export const filterLgaQuickFilterOptions = (
  options: LgaQuickFilterOption[],
  searchTerm: string,
  districtFilter: DistrictQuickFilter
): LgaQuickFilterOption[] => {
  const q = searchTerm.trim().toLowerCase();
  return options.filter((opt) => {
    if (districtFilter !== 'all' && opt.districtKey !== districtFilter) {
      return false;
    }
    if (!q) return true;
    return (
      opt.lga.name.toLowerCase().includes(q) ||
      opt.lga.id.toLowerCase().includes(q) ||
      opt.lga.senatorialDistrict.toLowerCase().includes(q) ||
      opt.districtShortLabel.toLowerCase().includes(q)
    );
  });
};

interface HeaderLgaQuickFilterProps {
  selectedLgaId: string | null;
  onSelectLga: (lgaId: string | null) => void;
  includeNonPublished?: boolean;
  isTenantLocked?: boolean;
  lockedLgaName?: string;
}

export const HeaderLgaQuickFilter: React.FC<HeaderLgaQuickFilterProps> = ({
  selectedLgaId,
  onSelectLga,
  includeNonPublished = false,
  isTenantLocked = false,
  lockedLgaName,
}) => {
  const { activities } = useData();
  const prefersReduced = useReducedMotion();

  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [districtFilter, setDistrictFilter] = useState<DistrictQuickFilter>('all');
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const allOptions = useMemo(
    () => buildLgaQuickFilterOptions(activities, includeNonPublished),
    [activities, includeNonPublished]
  );

  const filteredOptions = useMemo(
    () => filterLgaQuickFilterOptions(allOptions, searchTerm, districtFilter),
    [allOptions, searchTerm, districtFilter]
  );

  const statewideTotals = useMemo(
    () =>
      allOptions.reduce(
        (acc, opt) => {
          acc.activities += opt.activityCount;
          acc.beneficiaries += opt.beneficiariesTotal;
          if (opt.activityCount > 0) acc.activeCouncils += 1;
          return acc;
        },
        { activities: 0, beneficiaries: 0, activeCouncils: 0 }
      ),
    [allOptions]
  );

  const selectedLga = useMemo(
    () => (selectedLgaId ? getLgaById(selectedLgaId) || null : null),
    [selectedLgaId]
  );

  // Close on outside pointer down
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  // Focus search input when opening
  useEffect(() => {
    if (!isOpen) {
      setSearchTerm('');
      setDistrictFilter('all');
      setHighlightedIdx(-1);
      return;
    }
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Keep keyboard highlight within bounds
  useEffect(() => {
    if (highlightedIdx >= filteredOptions.length) {
      setHighlightedIdx(filteredOptions.length > 0 ? 0 : -1);
    }
  }, [filteredOptions.length, highlightedIdx]);

  const handleChoose = (lgaId: string | null) => {
    onSelectLga(lgaId);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length
      );
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) =>
        filteredOptions.length === 0
          ? -1
          : prev <= 0
          ? filteredOptions.length - 1
          : prev - 1
      );
      return;
    }

    if (e.key === 'Enter' && highlightedIdx >= 0 && filteredOptions[highlightedIdx]) {
      e.preventDefault();
      handleChoose(filteredOptions[highlightedIdx].lga.id);
    }
  };

  const displayLabel = isTenantLocked
    ? lockedLgaName || 'Assigned LGA'
    : selectedLga
    ? selectedLga.name
    : 'All 31 LGAs';

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      <div
        className={`inline-flex items-center rounded-lg border transition-colors ${
          selectedLga && !isTenantLocked
            ? 'bg-[#F2F6F3] border-[#0E6B4D]/50 text-[#093326]'
            : 'bg-white border-[#E3E6DF] text-slate-700 hover:border-slate-300'
        }`}
      >
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-label={
            selectedLga && !isTenantLocked
              ? `Filtered to ${selectedLga.name} LGA. Change Local Government Area filter`
              : 'Filter activities and analytics by Local Government Area'
          }
          title={
            isTenantLocked
              ? `Workspace scoped to ${lockedLgaName || 'assigned LGA'}`
              : selectedLga
              ? `Filtered to ${selectedLga.name} LGA (${selectedLga.senatorialDistrict})`
              : 'Quick-filter activities & analytics across all 31 LGAs'
          }
          className="h-9 inline-flex items-center gap-1.5 px-2 sm:px-3 text-xs font-semibold cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E6B4D] rounded-l-lg rounded-r-lg"
        >
          <MapPin
            className={`w-3.5 h-3.5 shrink-0 ${
              selectedLga || isTenantLocked ? 'text-[#0E6B4D]' : 'text-emerald-700'
            }`}
          />
          <span className="hidden min-[360px]:inline truncate max-w-[74px] sm:max-w-[132px]">
            {displayLabel}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[#0E6B4D]' : ''
            }`}
          />
        </button>

        {selectedLga && !isTenantLocked && (
          <button
            type="button"
            onClick={() => handleChoose(null)}
            aria-label="Clear LGA filter and show all 31 LGAs"
            title="Reset to All 31 LGAs"
            className="h-9 px-1.5 sm:px-2 inline-flex items-center justify-center border-l border-[#0E6B4D]/20 text-[#0E6B4D] hover:text-[#093326] hover:bg-emerald-100/70 rounded-r-lg transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E6B4D]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="header-lga-quick-filter-popover"
            onKeyDown={handleKeyDown}
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.985 }}
            animate={prefersReduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: KINETIC_EASE }}
            className="fixed inset-x-3 top-[64px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[380px] rounded-2xl bg-white border border-[#E3E6DF] shadow-2xl shadow-[#093326]/16 overflow-hidden z-50"
          >
            <div className="h-[2px] w-full bg-gradient-to-r from-[#0E6B4D] via-[#E59A1A] to-emerald-500" />

            {/* Header Summary + Search */}
            <div className="p-3 bg-[#FAF9F5] border-b border-[#ECEEE8] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-900">
                  31 Local Government Areas
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {statewideTotals.activeCouncils}/31 active · {statewideTotals.activities} projects
                </span>
              </div>

              {isTenantLocked && (
                <div className="px-2.5 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    Desk workspace is locked to <strong>{lockedLgaName}</strong>. Picking another LGA switches to the public transparency view.
                  </span>
                </div>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setHighlightedIdx(0);
                  }}
                  placeholder="Search LGA name or senatorial district…"
                  aria-label="Search all 31 Local Government Areas"
                  className="w-full h-9 pl-8 pr-8 text-xs rounded-xl border border-[#E3E6DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6B4D]"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear LGA search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Senatorial District Quick-Filter Buttons */}
              <div className="grid grid-cols-4 gap-1 p-0.5 bg-white border border-[#E3E6DF] rounded-lg text-[11px]">
                {(
                  [
                    { id: 'all', label: 'All (31)' },
                    { id: 'north-east', label: 'Uyo NE' },
                    { id: 'north-west', label: 'Ikot NW' },
                    { id: 'south', label: 'Eket S' },
                  ] as const
                ).map((tab) => {
                  const active = districtFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setDistrictFilter(tab.id);
                        setHighlightedIdx(-1);
                      }}
                      className={`py-1.5 px-1.5 rounded-md font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                        active
                          ? 'bg-[#0E6B4D] text-white'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pinned Statewide Reset Option */}
            <div className="p-1.5 border-b border-[#ECEEE8] bg-white">
              <button
                type="button"
                role="option"
                aria-selected={!selectedLgaId}
                onClick={() => handleChoose(null)}
                className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  !selectedLgaId
                    ? 'bg-[#F2F6F3] text-[#093326] font-bold'
                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <RotateCcw className="w-3.5 h-3.5 text-[#0E6B4D] shrink-0" />
                  <span className="truncate">All 31 Local Government Areas</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    {statewideTotals.beneficiaries.toLocaleString()} reached
                  </span>
                  {!selectedLgaId && <Check className="w-3.5 h-3.5 text-[#0E6B4D]" />}
                </div>
              </button>
            </div>

            {/* Scrollable 31-LGA Listbox */}
            <div
              role="listbox"
              aria-label="Akwa Ibom 31 Local Government Areas"
              className="max-h-[270px] overflow-y-auto overscroll-contain p-1.5 divide-y divide-[#ECEEE8]/60"
            >
              {filteredOptions.length === 0 ? (
                <div className="py-8 px-4 text-center text-xs text-slate-500">
                  No Local Government Area matches &ldquo;{searchTerm.trim()}&rdquo;.
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = selectedLgaId?.toLowerCase() === opt.lga.id.toLowerCase();
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={opt.lga.id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleChoose(opt.lga.id)}
                      className={`w-full px-3 py-2.5 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F2F6F3] text-[#093326]'
                          : isHighlighted
                          ? 'bg-slate-50 text-slate-950'
                          : 'text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className={`truncate ${isSelected ? 'font-bold' : 'font-semibold'}`}>
                          {opt.lga.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <span>{opt.districtShortLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {opt.activityCount} {opt.activityCount === 1 ? 'project' : 'projects'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono tabular-nums text-[11px] ${
                            opt.beneficiariesTotal > 0 ? 'font-semibold text-[#0E6B4D]' : 'text-slate-400'
                          }`}
                        >
                          {opt.beneficiariesTotal > 0
                            ? `${opt.beneficiariesTotal.toLocaleString()}`
                            : '—'}
                        </span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#0E6B4D]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

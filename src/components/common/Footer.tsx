import React from 'react';
import { ALL_31_LGAS } from '../../data/lgas';
import { HcdLogo } from './Logos';
import { ShieldCheck, MapPin, Mail, FileSpreadsheet, ArrowUpRight } from 'lucide-react';

import { useData } from '../../context/DataContext';

interface FooterProps {
  onSelectLga?: (lgaId: string) => void;
  onNavigate?: (route: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onSelectLga, onNavigate }) => {
  const { pillars } = useData();

  return (
    <footer className="snap-end relative overflow-hidden bg-gradient-to-br from-[#0A2E1F] via-[#0D3B27] to-[#0A2E1F] text-slate-300 pt-12 pb-8 border-t-4 border-[#D97706]">
      {/* Subtle White & Sovereign Emerald Government Identity Gradient Sheen */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.05] via-transparent to-[#0A2E1F]/60" />
      <div className="relative z-10 max-w-7xl mx-auto px-dashboard-x sm:px-dashboard-x-sm lg:px-dashboard-x-lg">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-emerald-800/60">
          {/* Col 1: Government Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center p-1 rounded-xl bg-white border border-[#D97706] shadow-sm shrink-0">
                <HcdLogo className="h-9 w-auto object-contain" />
              </div>
              <div>
                <h4 className="text-white font-bold text-sm tracking-wide">
                  AKWA IBOM STATE
                </h4>
                <p className="text-[#F59E0B] text-xs font-semibold">
                  ARISE Agenda · HCD Portal
                </p>
              </div>
            </div>
            <p className="text-xs text-emerald-200/80 leading-relaxed">
              Unified digital infrastructure aggregating, measuring, and verifying human capacity investments across all 31 Local Government Areas in alignment with the ARISE Agenda.
            </p>
            <div className="space-y-2 pt-1 text-xs text-emerald-300">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <span>Government House, Uyo, Akwa Ibom State</span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                <a
                  href="mailto:hcd.support@akwaibomstate.gov.ng"
                  className="hover:text-white underline decoration-emerald-500/50 underline-offset-2 transition-colors break-all"
                >
                  hcd.support@akwaibomstate.gov.ng
                </a>
              </div>
              <p className="text-[11px] text-emerald-200/75 leading-relaxed">
                Citizen Helpdesk &amp; Transparency Desk · Mon–Fri, 8:00 AM – 4:00 PM WAT
              </p>
            </div>
          </div>

          {/* Col 2: The Strategic HCD Pillars */}
          <div className="space-y-3">
            <h5 className="text-white font-semibold text-xs tracking-wider uppercase">
              Strategic HCD Pillars
            </h5>
            <ul className="space-y-2 text-xs text-emerald-200/70">
              {pillars.map((p, idx) => (
                <li key={p.pillar_code} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] shrink-0" />
                  <span className="truncate" title={p.display_name}>
                    {idx + 1}. {p.display_name}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 3: Senatorial Districts Coverage */}
          <div className="space-y-3">
            <h5 className="text-white font-semibold text-xs tracking-wider uppercase">
              Autonomous Councils Coverage
            </h5>
            <div className="space-y-2 text-xs text-emerald-200/70">
              <div>
                <strong className="text-white">Uyo District (NE):</strong>
                <p className="text-[11px] text-emerald-300/80">9 LGAs · Uyo, Itu, Ibiono Ibom, Etinan, Ibesikpo, Nsit Ubium, Nsit Ibom, Nsit Atai, Uruan</p>
              </div>
              <div>
                <strong className="text-white">Ikot Ekpene District (NW):</strong>
                <p className="text-[11px] text-emerald-300/80">10 LGAs · Ikot Ekpene, Abak, Essien Udim, Etim Ekpo, Ika, Ikono, Ini, Obot Akara, Oruk Anam, Ukanafun</p>
              </div>
              <div>
                <strong className="text-white">Eket District (South):</strong>
                <p className="text-[11px] text-emerald-300/80">12 LGAs · Eket, Ibeno, Eastern Obolo, Ikot Abasi, Mkpat Enin, Onna, Esit Eket, Mbo, Okobo, Oron, Udung Uko, Urue-Offong/Oruko</p>
              </div>
            </div>
          </div>

          {/* Col 4: Platform Security & Offline Sync Architecture */}
          <div className="space-y-3">
            <h5 className="text-white font-semibold text-xs tracking-wider uppercase">
              Architecture & Security
            </h5>
            <p className="text-xs text-emerald-200/80 leading-relaxed">
              Multi-tenant isolation backed by software-enforced Row-Level Security, demographic balance assertions, and offline field sync caches.
            </p>
            <div className="p-3 rounded-lg bg-emerald-900/50 border border-emerald-700/60 text-[11px] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[#F59E0B] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Strict Tenant Sandboxing</span>
              </div>
              <p className="text-emerald-200/70">
                LGA contributors cannot mutate peer council datasets. All published metrics require State Cabinet sign-off.
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/reports')}
                className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg bg-white/10 hover:bg-[#D97706] text-white text-xs font-semibold border border-emerald-700/50 hover:border-[#D97706] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span>Reports &amp; Data Export Centre</span>
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>

        {/* 31 LGAs Quick Directory Bar */}
        <div className="py-6 border-b border-emerald-800/40">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-200">
              31 Local Government Area Workspaces & Map Directory
            </div>
            <span className="text-[11px] text-emerald-300/75">
              Select any council to inspect live impact on the Geospatial Map
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_31_LGAS.map((lga) => (
              <button
                key={lga.id}
                onClick={() => onSelectLga && onSelectLga(lga.id)}
                className="text-[11px] px-2.5 py-1 rounded-md bg-emerald-900/55 hover:bg-[#D97706] hover:text-white text-emerald-100 font-medium transition-all duration-150 border border-emerald-700/40 hover:border-[#D97706] cursor-pointer"
              >
                {lga.name}
              </button>
            ))}
          </div>
        </div>

        {/* Copyright & Meta */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-emerald-300/60 text-center sm:text-left">
          <p>© {new Date().getFullYear()} Government of Akwa Ibom State, Federal Republic of Nigeria. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1">
            <span>ARISE Agenda Implementation</span>
            <span aria-hidden="true">·</span>
            <span>Single-Database / Shared-Schema Architecture</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

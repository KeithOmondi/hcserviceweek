// src/component/Layout/ServiceWeekHeader.tsx
//
// The app's only navigation: the title, the Reports tab and the "New return" button. It stays at the top while the
// page scrolls.

import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { FiFileText, FiLogOut, FiPlus } from 'react-icons/fi';
import { leaveApp } from '../../api/api';
import { useAccess } from '../accessContext';

export const ServiceWeekHeader: React.FC = () => {
  const { codeRequired } = useAccess();
  const { pathname } = useLocation();
  const onForm = pathname.endsWith('/new') || pathname.endsWith('/edit');

  return (
    <header className="sticky top-0 z-40 border-b border-[#C48B28]/30 bg-[#163328] text-white shadow-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
        <img src="/JOB_LOGO.jpg" alt="" className="h-9 w-9 shrink-0 sm:h-10 sm:w-10 rounded-lg bg-white object-contain p-0.5" />
        <div className="min-w-0 flex-1">
          <p className="hidden truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E3B65C] sm:block">
            The Judiciary · Office of the Registrar High Court
          </p>
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.2em] text-[#E3B65C] sm:hidden">ORHC</p>
          <h1 className="truncate font-serif text-base font-bold leading-tight sm:text-xl">
            Service Week<span className="hidden sm:inline"> Returns</span>
          </h1>
        </div>

        <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2" aria-label="Main">
          <NavLink
            to="/staff/service-week"
            end
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                isActive ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`
            }
          >
            <FiFileText className="h-4 w-4" />
            <span className="hidden sm:inline">Reports</span>
          </NavLink>
          <NavLink
            to="/staff/service-week/new"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-colors ${
              onForm ? 'bg-[#E3B65C] text-[#163328]' : 'bg-[#C48B28] text-white hover:bg-[#d59a35]'
            }`}
          >
            <FiPlus className="h-4 w-4" />
            New return
          </NavLink>
          {codeRequired && <button
            type="button"
            onClick={leaveApp}
            title="Leave: today's code will be needed again on this device"
            aria-label="Leave"
            className="rounded-lg p-2 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <FiLogOut className="h-4 w-4" />
          </button>}
        </nav>
      </div>
    </header>
  );
};

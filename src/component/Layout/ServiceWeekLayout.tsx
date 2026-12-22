// src/component/Layout/ServiceWeekLayout.tsx
//
// One header for the whole app. With only two places to go (the reports and a new return), they sit in the header
// as tabs and a button; there is no sidebar.

import React from 'react';
import { Outlet } from 'react-router-dom';
import { ServiceWeekHeader } from './ServiceWeekHeader';

export const ServiceWeekLayout: React.FC = () => (
  <div className="min-h-screen bg-stone-50 font-sans text-stone-900">
    <ServiceWeekHeader />
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <Outlet />
    </main>
  </div>
);

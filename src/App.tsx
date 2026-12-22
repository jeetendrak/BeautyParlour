/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { BookingModal } from './components/modals/BookingModal';
import { ToastRegion } from './components/ui/Surface';
import { AuthView } from './components/views/AuthView';
import { DashboardView } from './components/views/DashboardView';
import { CalendarView } from './components/views/CalendarView';
import { ServicesView } from './components/views/ServicesView';
import { StaffView } from './components/views/StaffView';
import { CrmView } from './components/views/CrmView';
import { WaitlistView } from './components/views/WaitlistView';
import { RetentionView } from './components/views/RetentionView';
import { ReviewsView } from './components/views/ReviewsView';
import { ReportsView } from './components/views/ReportsView';
import { AutomationView } from './components/views/AutomationView';
import { SettingsView } from './components/views/SettingsView';

function BeautyParlourApp() {
  const { signedIn, activeRoute, toasts, dismissToast } = useApp();

  if (!signedIn) {
    return (
      <>
        <AuthView />
        <ToastRegion toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const renderRoute = () => {
    switch (activeRoute) {
      case 'dashboard':
        return <DashboardView />;
      case 'calendar':
        return <CalendarView />;
      case 'services':
        return <ServicesView />;
      case 'staff':
        return <StaffView />;
      case 'crm':
        return <CrmView />;
      case 'waitlist':
        return <WaitlistView />;
      case 'retention':
        return <RetentionView />;
      case 'reviews':
        return <ReviewsView />;
      case 'reports':
        return <ReportsView />;
      case 'automation':
        return <AutomationView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <AppShell>
      {renderRoute()}
      <BookingModal />
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BeautyParlourApp />
    </AppProvider>
  );
}

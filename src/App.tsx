/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/layout/AppShell';
import { BookingModal } from './components/modals/BookingModal';
import { ToastRegion } from './components/ui/Surface';
import { AuthView } from './components/views/AuthView';
import { FirebaseAuthView } from './components/views/FirebaseAuthView';
import { LiveDashboardView } from './components/views/LiveDashboardView';
import { LiveSettingsView } from './components/views/LiveSettingsView';
import { LiveServicesView } from './components/views/LiveServicesView';
import { LiveStaffView } from './components/views/LiveStaffView';
import { LiveOperationsView } from './components/views/LiveOperationsView';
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
import { APP_MODE } from './firebase/mode';
import { subscribeToAuthChanges, signOutFirebase } from './firebase/auth';
import { backendRequest } from './firebase/backendClient';
import type { User } from 'firebase/auth';

interface Membership {
  businessId: string;
  memberId: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'receptionist' | 'stylist';
}

interface MembershipResponse {
  ok: boolean;
  memberships: Membership[];
}

interface WorkspaceResponse {
  ok: boolean;
  date: string;
  timezone: string;
  business: Record<string, any>;
  member: Record<string, any>;
  dashboard: Record<string, any>;
}

function FirebaseGate() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState('');
  const [workspace, setWorkspace] = useState<WorkspaceResponse | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [membershipError, setMembershipError] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [liveView, setLiveView] = useState<'dashboard' | 'settings' | 'services' | 'staff' | 'operations'>('dashboard');

  useEffect(() => {
    let active = true;
    let membershipRequest = 0;

    try {
      const unsubscribe = subscribeToAuthChanges(async (nextUser) => {
        if (!active) return;
        const requestId = ++membershipRequest;

        setUser(nextUser);
        setAuthLoading(false);
        setMemberships([]);
        setSelectedBusinessId('');
        setWorkspace(null);
        setWorkspaceError('');
        setMembershipError('');

        if (!nextUser) {
          setMembershipLoading(false);
          return;
        }

        setMembershipLoading(true);
        try {
          const response = await backendRequest<MembershipResponse>('getMyMemberships');
          if (!active || requestId !== membershipRequest) return;

          if (!response.ok || !Array.isArray(response.memberships)) {
            throw new Error('The membership service returned an invalid response.');
          }

          setMemberships(response.memberships);
          if (response.memberships.length > 0) {
            setSelectedBusinessId(response.memberships[0].businessId);
          }
        } catch (err) {
          if (active && requestId === membershipRequest) {
            setMembershipError(
              err instanceof Error ? err.message : 'Unable to verify salon membership.'
            );
          }
        } finally {
          if (active && requestId === membershipRequest) {
            setMembershipLoading(false);
          }
        }
      });

      return () => {
        active = false;
        unsubscribe();
      };
    } catch (err) {
      setAuthLoading(false);
      setMembershipError(
        err instanceof Error ? err.message : 'Firebase configuration is unavailable.'
      );
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user || !selectedBusinessId) {
      setWorkspace(null);
      setWorkspaceLoading(false);
      return;
    }

    let active = true;
    setWorkspace(null);
    setWorkspaceError('');
    setWorkspaceLoading(true);

    backendRequest<WorkspaceResponse>(
      `getBusinessWorkspace?businessId=${encodeURIComponent(selectedBusinessId)}`
    )
      .then(response => {
        if (!active) return;
        if (
          !response.ok ||
          !response.business ||
          !response.member ||
          !response.dashboard
        ) {
          throw new Error('The workspace service returned an incomplete response.');
        }
        setWorkspace(response);
      })
      .catch(err => {
        if (active) {
          setWorkspaceError(
            err instanceof Error ? err.message : 'Unable to load the live salon workspace.'
          );
        }
      })
      .finally(() => {
        if (active) setWorkspaceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, selectedBusinessId, reloadKey]);

  if (authLoading) {
    return (
      <StatusScreen
        title="Checking sign-in status"
        detail="Please wait while your account is checked."
      />
    );
  }

  if (!user) return <FirebaseAuthView />;

  if (membershipLoading) {
    return (
      <StatusScreen
        title="Verifying salon membership"
        detail="Checking your active salon memberships securely."
        onSignOut={() => void signOutFirebase()}
/>
    );
  }

  if (membershipError) {
    return (
      <StatusScreen
        title="Membership verification needs attention"
        detail={membershipError}
        error={membershipError}
        onRetry={() => {
          setMembershipError('');
          setMembershipLoading(true);
          void backendRequest<MembershipResponse>('getMyMemberships')
            .then(result => {
              if (!result.ok || !Array.isArray(result.memberships)) {
                throw new Error('Invalid membership response.');
              }
              setMemberships(result.memberships);
              setSelectedBusinessId(result.memberships[0]?.businessId || '');
            })
            .catch(err => {
              setMembershipError(
                err instanceof Error ? err.message : 'Membership verification failed.'
              );
            })
            .finally(() => setMembershipLoading(false));
        }}
        onSignOut={() => void signOutFirebase()}
/>
    );
  }

  if (memberships.length === 0) {
    return (
      <StatusScreen
        title="Salon access pending"
        detail="Your account is signed in, but no active salon membership was found. Ask your salon owner or administrator to invite you."
        onSignOut={() => void signOutFirebase()}
/>
    );
  }
  if (liveView === 'settings' && workspace) {
    return (
      <LiveSettingsView
        businessId={selectedBusinessId}
        business={workspace.business}
        role={workspace.member.role}
        onBack={() => setLiveView('dashboard')}
        onSaved={updatedBusiness =>
          setWorkspace(current =>
            current
              ? { ...current, business: { ...current.business, ...updatedBusiness } }
              : current
          )
        }
      />
    );
  }

  if (liveView === 'services' && workspace) {
    return (
      <LiveServicesView
        businessId={selectedBusinessId}
        role={workspace.member.role}
        staff={Array.isArray(workspace.dashboard.staff) ? workspace.dashboard.staff : []}
        onBack={() => setLiveView('dashboard')}
      />
    );
  }

  if (liveView === 'staff' && workspace) {
    return (
      <LiveStaffView
        businessId={selectedBusinessId}
        role={workspace.member.role}
        appointments={Array.isArray(workspace.dashboard.appointments) ? workspace.dashboard.appointments : []}
        onBack={() => setLiveView('dashboard')}
      />
    );
  }

  if (liveView === 'operations' && workspace) {
    return (
      <LiveOperationsView
        businessId={selectedBusinessId}
        role={workspace.member.role}
        onBack={() => setLiveView('dashboard')}
      />
    );
  }

  return (
    <LiveDashboardView
      business={workspace?.business ?? {}}
      member={workspace?.member ?? {
        name: user.displayName || user.email || 'Member',
        role: memberships.find(item => item.businessId === selectedBusinessId)?.role || 'member',
      }}
      dashboard={workspace?.dashboard ?? {}}
      date={workspace?.date ?? ''}
      timezone={workspace?.timezone ?? 'Asia/Kolkata'}
      memberships={memberships}
      selectedBusinessId={selectedBusinessId}
      onSelectBusiness={id => { setSelectedBusinessId(id); setLiveView('dashboard'); }}
      onSignOut={() => void signOutFirebase()}

      onOpenSettings={() => setLiveView('settings')}
      onOpenServices={() => setLiveView('services')}
      onOpenStaff={() => setLiveView('staff')}
      onOpenOperations={() => setLiveView('operations')}
loading={workspaceLoading}
      error={workspaceError}
      onRetry={() => setReloadKey(value => value + 1)}
    />
  );
}

function StatusScreen({
  title,
  detail,
  memberships = [],
  error,
  onSignOut,
  onRetry,
}: {
  title: string;
  detail: string;
  memberships?: Membership[];
  error?: string;
  onSignOut?: () => void;
  onRetry?: () => void;
}) {
  return (
    <main className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
      <section className="w-full max-w-lg rounded-xl border border-[#E6DDD3] bg-white p-7 sm:p-9 shadow-sm">
        <p className="font-editorial text-2xl font-semibold text-[#261E21]">BeautyParlour</p>
        <div className="mt-8">
          <h1 className="font-editorial text-3xl font-semibold text-[#1F191C]">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-[#5F5358]">{detail}</p>
        </div>

        {memberships.map(item => (
          <div key={item.memberId} className="mt-5 rounded-md border border-[#E6DDD3] bg-[#FAF8F5] p-4">
            <p className="font-medium text-[#261E21]">{item.name || 'Salon membership'}</p>
            <p className="mt-1 text-xs text-[#5F5358]">Role: {item.role}</p>
            <p className="text-xs text-[#5F5358]">Business ID: {item.businessId}</p>
          </div>
        ))}

        {error && <p className="mt-4 text-xs text-amber-800">Membership verification needs attention. Check the backend configuration and deployment before retrying.</p>}

        <div className="mt-7 flex flex-wrap gap-3">
          {onRetry && (
            <button type="button" onClick={onRetry}
              className="rounded-md bg-[#261E21] px-4 py-2.5 text-sm text-white">
              Retry membership check
            </button>
          )}
          {onSignOut && (
            <button type="button" onClick={onSignOut}
              className="rounded-md border border-[#D8CEC4] px-4 py-2.5 text-sm text-[#261E21]">
              Sign out
            </button>
          )}
        </div>
      </section>
    </main>
  );
}

function DemoApp() {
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
      case 'dashboard': return <DashboardView />;
      case 'calendar': return <CalendarView />;
      case 'services': return <ServicesView />;
      case 'staff': return <StaffView />;
      case 'crm': return <CrmView />;
      case 'waitlist': return <WaitlistView />;
      case 'retention': return <RetentionView />;
      case 'reviews': return <ReviewsView />;
      case 'reports': return <ReportsView />;
      case 'automation': return <AutomationView />;
      case 'settings': return <SettingsView />;
      default: return <DashboardView />;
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
  if (APP_MODE === 'firebase') return <FirebaseGate />;

  return (
    <AppProvider>
      <DemoApp />
    </AppProvider>
  );
}

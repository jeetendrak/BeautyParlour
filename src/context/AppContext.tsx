import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { MockSalonRepository } from '../repositories/mockRepository';
import type { ActorContext, SalonRepository } from '../repositories/interfaces';
import type {
  Appointment,
  Business,
  BusinessSettings,
  NavRoute,
  Role,
  TenantDatabase,
} from '../types/domain';
import { createDemoId } from '../utils/format';

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

interface AppContextValue {
  repository: SalonRepository;
  db: TenantDatabase;
  refreshDb: () => void;
  resetDemo: () => void;
  signedIn: boolean;
  setSignedIn: (next: boolean) => void;
  activeRoute: NavRoute;
  setActiveRoute: (route: NavRoute) => void;
  activeBusinessId: string;
  setActiveBusinessId: (id: string) => void;
  activeBusiness: Business;
  activeSettings: BusinessSettings;
  demoRole: Role;
  setDemoRole: (role: Role) => void;
  actor: ActorContext;
  // Permissions derived from current demoRole (UI preview only; production enforces server-side)
  canViewRestrictedNotes: boolean;
  canManageSettings: boolean;
  canManageCatalog: boolean;
  canEditBookings: boolean;
  // Booking modal control
  bookingModalState: {
    open: boolean;
    editing?: Appointment | null;
    presetDate?: string;
    presetTime?: string;
    presetStaffId?: string;
  };
  openBookingModal: (opts?: {
    editing?: Appointment | null;
    presetDate?: string;
    presetTime?: string;
    presetStaffId?: string;
  }) => void;
  closeBookingModal: () => void;
  // Toasts
  toasts: ToastMessage[];
  notify: (tone: ToastMessage['tone'], title: string, detail?: string) => void;
  dismissToast: (id: string) => void;
}

const repoSingleton = new MockSalonRepository();

const ROLE_DISPLAY_NAMES: Record<Role, string> = {
  owner: 'Kavita Deshmukh',
  manager: 'Ananya Nair',
  receptionist: 'Sneha Kulkarni',
  stylist: 'Rohan Malhotra',
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<TenantDatabase>(() => repoSingleton.loadDatabase());
  const [signedIn, setSignedIn] = useState(true);
  const [activeRoute, setActiveRoute] = useState<NavRoute>('dashboard');
  const [activeBusinessId, setActiveBusinessId] = useState<string>(
    () => db.businesses[0]?.id || 'biz_kaya_mumbai'
  );
  const [demoRole, setDemoRole] = useState<Role>('owner');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [bookingModalState, setBookingModalState] = useState<AppContextValue['bookingModalState']>({
    open: false,
    editing: null,
  });

  const refreshDb = useCallback(() => {
    setDb(repoSingleton.loadDatabase());
  }, []);

  const notify = useCallback((tone: ToastMessage['tone'], title: string, detail?: string) => {
    const id = createDemoId('toast');
    setToasts((prev) => [{ id, tone, title, detail }, ...prev.slice(0, 3)]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const resetDemo = useCallback(() => {
    const fresh = repoSingleton.resetDemoData();
    setDb(fresh);
    setActiveBusinessId(fresh.businesses[0].id);
    setDemoRole('owner');
    notify('info', 'Demo data reset', 'Restored initial Indian salon dataset across both tenants.');
  }, [notify]);

  const activeBusiness = useMemo(
    () => db.businesses.find((b) => b.id === activeBusinessId) || db.businesses[0],
    [db.businesses, activeBusinessId]
  );

  const activeSettings = useMemo(
    () => db.settings.find((s) => s.businessId === activeBusiness.id) || db.settings[0],
    [db.settings, activeBusiness.id]
  );

  const actor = useMemo<ActorContext>(
    () => ({ name: ROLE_DISPLAY_NAMES[demoRole], role: demoRole }),
    [demoRole]
  );

  const openBookingModal = useCallback(
    (opts?: {
      editing?: Appointment | null;
      presetDate?: string;
      presetTime?: string;
      presetStaffId?: string;
    }) => {
      setBookingModalState({
        open: true,
        editing: opts?.editing ?? null,
        presetDate: opts?.presetDate,
        presetTime: opts?.presetTime,
        presetStaffId: opts?.presetStaffId,
      });
    },
    []
  );

  const closeBookingModal = useCallback(() => {
    setBookingModalState({ open: false, editing: null });
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      repository: repoSingleton,
      db,
      refreshDb,
      resetDemo,
      signedIn,
      setSignedIn,
      activeRoute,
      setActiveRoute,
      activeBusinessId: activeBusiness.id,
      setActiveBusinessId,
      activeBusiness,
      activeSettings,
      demoRole,
      setDemoRole,
      actor,
      canViewRestrictedNotes: demoRole === 'owner' || demoRole === 'manager',
      canManageSettings: demoRole === 'owner' || demoRole === 'manager',
      canManageCatalog: demoRole === 'owner' || demoRole === 'manager',
      canEditBookings: demoRole === 'owner' || demoRole === 'manager' || demoRole === 'receptionist',
      bookingModalState,
      openBookingModal,
      closeBookingModal,
      toasts,
      notify,
      dismissToast,
    }),
    [
      db,
      refreshDb,
      resetDemo,
      signedIn,
      activeRoute,
      activeBusiness,
      activeSettings,
      demoRole,
      actor,
      bookingModalState,
      openBookingModal,
      closeBookingModal,
      toasts,
      notify,
      dismissToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

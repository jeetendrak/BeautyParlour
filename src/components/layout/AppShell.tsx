import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  Clock,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Scissors,
  Settings,
  Sparkles,
  Star,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { NavRoute, Role } from '../../types/domain';
import { PrimaryButton } from '../ui/Surface';

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'services', label: 'Services', icon: Scissors },
  { id: 'staff', label: 'Staff', icon: UserCheck },
  { id: 'crm', label: 'Customers', icon: Users },
  { id: 'waitlist', label: 'Waitlist', icon: Clock },
  { id: 'retention', label: 'Retention', icon: Sparkles },
  { id: 'reviews', label: 'Reviews', icon: Star },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'automation', label: 'Automation', icon: Workflow },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const ROUTE_LABELS: Record<NavRoute, string> = {
  dashboard: 'Owner Dashboard',
  calendar: 'Calendar & Bookings',
  services: 'Services & Add-ons',
  staff: 'Staff & Utilization',
  crm: 'Customers & Consent',
  waitlist: 'Waitlist Queue',
  retention: 'Retention Campaigns',
  reviews: 'Reviews & Feedback',
  reports: 'Weekly Reports',
  automation: 'Automation Centre',
  settings: 'Settings & Audit Log',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    db,
    activeRoute,
    setActiveRoute,
    activeBusiness,
    setActiveBusinessId,
    demoRole,
    setDemoRole,
    canEditBookings,
    openBookingModal,
    setSignedIn,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (route: NavRoute) => {
    setActiveRoute(route);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#F6F2EC] border-r border-[#E6DDD3]">
      <div className="px-5 py-5 border-b border-[#E6DDD3]">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="font-editorial text-[26px] leading-none font-semibold tracking-tight text-[#1F191C] text-left whitespace-nowrap"
        >
          BeautyParlour
        </button>
        <p className="text-[11px] text-[#7E7176] mt-1.5 font-mono">DEMO · Asia/Kolkata · INR</p>
      </div>

      {/* Tenant switcher */}
      <div className="px-4 py-3 border-b border-[#E6DDD3]">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#7E7176]">Active salon tenant</span>
          <select
            aria-label="Select salon tenant"
            value={activeBusiness.id}
            onChange={(e) => setActiveBusinessId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#FFFFFF] border border-[#D6C9BC] text-[#1F191C] focus:outline-none focus:border-[#7A3B48]"
          >
            {db.businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.city}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors text-left whitespace-nowrap ${
                active
                  ? 'bg-[#FFFFFF] text-[#7A3B48] font-semibold border border-[#E6DDD3]'
                  : 'text-[#5F5358] hover:text-[#1F191C] hover:bg-[#EFE9E1] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Demo role switcher + Auth screen entry */}
      <div className="px-4 py-3 border-t border-[#E6DDD3] space-y-2.5 bg-[#F2EDE6]/60">
        <label className="block space-y-1">
          <span className="text-[11px] font-medium text-[#7E7176]">Demo role preview</span>
          <select
            aria-label="Switch demo role"
            value={demoRole}
            onChange={(e) => setDemoRole(e.target.value as Role)}
            className="w-full px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#FFFFFF] border border-[#D6C9BC] text-[#1F191C] focus:outline-none focus:border-[#7A3B48]"
          >
            <option value="owner">Owner (Full access)</option>
            <option value="manager">Manager (Operations + notes)</option>
            <option value="receptionist">Receptionist (Front desk)</option>
            <option value="stylist">Stylist (Schedule view)</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => setSignedIn(false)}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-[#5F5358] hover:text-[#1F191C] border border-[#D6C9BC] rounded-md bg-[#FFFFFF] hover:bg-[#FAF8F5] transition-colors whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign-in & Onboarding Demo
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF8F5] text-[#1F191C]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-[#1F191C]/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 w-[264px] max-w-[85vw] h-full">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-4 right-3 p-1.5 rounded-md text-[#5F5358] hover:bg-[#E6DDD3]"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-[#E6DDD3] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-md text-[#5F5358] hover:bg-[#F2EDE6]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[#7E7176] hidden sm:inline truncate">{activeBusiness.name}</span>
              <span className="text-[#BDB0A5] hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-medium text-[#1F191C] truncate">{ROUTE_LABELS[activeRoute]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PrimaryButton
              type="button"
              disabled={!canEditBookings}
              title={
                canEditBookings
                  ? 'Create a new appointment'
                  : 'Disabled in Stylist demo role. Switch role to Owner, Manager, or Receptionist.'
              }
              onClick={() => openBookingModal()}
              className="py-1.5 px-3.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              New booking
            </PrimaryButton>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

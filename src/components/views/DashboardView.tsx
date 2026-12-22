import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getTodayIST } from '../../data/mockSeed';
import { formatDateShort, formatINR, formatTime12h } from '../../utils/format';
import { EmptyState, Panel, SecondaryButton, SectionTitle, StaffAvatar } from '../ui/Surface';

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  confirmed: { label: 'Confirmed', color: 'text-[#1F191C]' },
  checked_in: { label: 'Checked in', color: 'text-[#7A3B48]' },
  completed: { label: 'Completed', color: 'text-[#2C5E49]' },
  cancelled: { label: 'Cancelled', color: 'text-[#7E7176]' },
  no_show: { label: 'No-show', color: 'text-[#9B2C2C]' },
};

export function DashboardView() {
  const {
    db,
    activeBusiness,
    activeBusinessId,
    setActiveRoute,
    openBookingModal,
    repository,
    refreshDb,
    actor,
    canEditBookings,
    notify,
  } = useApp();

  const today = getTodayIST();

  const tenantAppointments = useMemo(
    () => db.appointments.filter((a) => a.businessId === activeBusinessId),
    [db.appointments, activeBusinessId]
  );
  const todayAppointments = useMemo(
    () =>
      tenantAppointments
        .filter((a) => a.date === today)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [tenantAppointments, today]
  );
  const tenantCustomers = useMemo(
    () => db.customers.filter((c) => c.businessId === activeBusinessId),
    [db.customers, activeBusinessId]
  );
  const tenantStaff = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId && s.active),
    [db.staff, activeBusinessId]
  );
  const tenantReviews = useMemo(
    () => db.reviews.filter((r) => r.businessId === activeBusinessId),
    [db.reviews, activeBusinessId]
  );
  const tenantNotifications = useMemo(
    () => db.notifications.filter((n) => n.businessId === activeBusinessId).slice(0, 4),
    [db.notifications, activeBusinessId]
  );

  const metrics = useMemo(() => {
    const activeToday = todayAppointments.filter((a) => a.status !== 'cancelled' && a.status !== 'no_show');
    const demoRevenueToday = activeToday.reduce((sum, a) => sum + a.totalPriceInr, 0);
    const cancellations = tenantAppointments.filter((a) => a.status === 'cancelled').length;
    const noShows = tenantAppointments.filter((a) => a.status === 'no_show').length;
    const newCustomers = tenantCustomers.filter((c) => c.totalVisits <= 1).length;
    const totalBookedMin = activeToday.reduce((sum, a) => sum + a.totalDurationMin, 0);
    const totalCapacityMin = Math.max(1, tenantStaff.length * 480);
    const utilizationPct = Math.min(100, Math.round((totalBookedMin / totalCapacityMin) * 100));
    return {
      todayCount: todayAppointments.length,
      activeTodayCount: activeToday.length,
      demoRevenueToday,
      newCustomers,
      cancellations,
      noShows,
      utilizationPct,
    };
  }, [todayAppointments, tenantAppointments, tenantCustomers, tenantStaff]);

  const staffUtilRows = useMemo(() => {
    return tenantStaff.map((s) => {
      const bookedMin = todayAppointments
        .filter((a) => a.staffId === s.id && a.status !== 'cancelled' && a.status !== 'no_show')
        .reduce((sum, a) => sum + a.totalDurationMin, 0);
      const pct = Math.min(100, Math.round((bookedMin / 480) * 100));
      return { staff: s, bookedMin, pct };
    });
  }, [tenantStaff, todayAppointments]);

  const handleQuickComplete = (appointmentId: string) => {
    const res = repository.transitionAppointmentStatus(activeBusinessId, appointmentId, 'completed', actor);
    if (res.ok) {
      refreshDb();
      notify('success', 'Appointment completed', 'Queued 2-hour post-visit review check (Demo).');
    }
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title={activeBusiness.name}
        subtitle={`${activeBusiness.address} · ${formatDateShort(today)} · Asia/Kolkata · DEMO dataset (no cloud connection)`}
        action={
          <SecondaryButton type="button" onClick={() => setActiveRoute('calendar')}>
            Open calendar
            <ArrowRight className="w-3.5 h-3.5" />
          </SecondaryButton>
        }
      />

      {/* Full-width single-elevation KPI strip */}
      <Panel className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#E6DDD3]">
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Today’s appointments</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#1F191C]">
            {metrics.todayCount}
          </p>
          <p className="text-xs text-[#7E7176]">{metrics.activeTodayCount} active on floor</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Demo revenue (today)</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#1F191C]">
            {formatINR(metrics.demoRevenueToday)}
          </p>
          <p className="text-xs text-[#7E7176]">INR snapshot · Demo</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">New customers</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#1F191C]">
            {metrics.newCustomers}
          </p>
          <p className="text-xs text-[#7E7176]">First-visit CRM profiles</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Cancels · No-shows</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#1F191C]">
            {metrics.cancellations} / {metrics.noShows}
          </p>
          <p className="text-xs text-[#7E7176]">All-time demo ledger</p>
        </div>
        <div className="p-5 space-y-1 col-span-2 md:col-span-1">
          <p className="text-xs text-[#5F5358]">Staff utilization</p>
          <p className="text-2xl font-semibold tabular-nums font-mono text-[#1F191C]">
            {metrics.utilizationPct}%
          </p>
          <p className="text-xs text-[#7E7176]">Today vs 8h shift cap</p>
        </div>
      </Panel>

      {/* Main 2-column content */}
      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <Panel className="lg:col-span-2 overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#E6DDD3]">
            <div>
              <h2 className="text-xl font-semibold text-[#1F191C]">Today’s Schedule</h2>
              <p className="text-xs text-[#5F5358]">
                Click any appointment to reschedule, edit, or adjust status
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveRoute('calendar')}
              className="text-xs font-medium text-[#7A3B48] hover:underline whitespace-nowrap"
            >
              Full calendar
            </button>
          </div>

          {todayAppointments.length === 0 ? (
            <EmptyState
              title="No appointments scheduled for today"
              description="Create a booking or switch tenant to inspect another salon's schedule."
              action={
                <SecondaryButton
                  type="button"
                  disabled={!canEditBookings}
                  onClick={() => openBookingModal({ presetDate: today })}
                >
                  Book first slot
                </SecondaryButton>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6DDD3] text-xs font-medium text-[#7E7176]">
                    <th className="py-2.5 px-5">Time</th>
                    <th className="py-2.5 px-3">Customer · Service</th>
                    <th className="py-2.5 px-3">Stylist</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-5 text-right">Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E9E1] text-sm">
                  {todayAppointments.map((appt) => {
                    const st = STATUS_LABEL[appt.status] || { label: appt.status, color: 'text-[#1F191C]' };
                    return (
                      <tr key={appt.id} className="hover:bg-[#FAF8F5] transition-colors">
                        <td className="py-3 px-5 font-mono text-xs tabular-nums text-[#1F191C] whitespace-nowrap">
                          {formatTime12h(appt.startTime)}
                          <span className="block text-[#7E7176]">{appt.totalDurationMin} min</span>
                        </td>
                        <td className="py-3 px-3 min-w-[200px]">
                          <button
                            type="button"
                            onClick={() => openBookingModal({ editing: appt })}
                            className="text-left group"
                          >
                            <span className="block font-medium text-[#1F191C] group-hover:text-[#7A3B48] transition-colors">
                              {appt.customerName}
                            </span>
                            <span className="block text-xs text-[#5F5358]">
                              {appt.serviceNameSnapshot} · {appt.source.replace('_', ' ')}
                            </span>
                          </button>
                        </td>
                        <td className="py-3 px-3 text-xs text-[#5F5358] whitespace-nowrap">
                          {appt.staffNameSnapshot}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#1F191C] whitespace-nowrap">
                          {formatINR(appt.totalPriceInr)}
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3">
                            <span className={`text-xs font-medium ${st.color}`}>{st.label}</span>
                            {canEditBookings && (appt.status === 'confirmed' || appt.status === 'checked_in') && (
                              <button
                                type="button"
                                onClick={() => handleQuickComplete(appt.id)}
                                className="text-xs font-medium text-[#7A3B48] hover:underline"
                              >
                                Complete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[#1F191C]">Staff Utilization</h2>
              <button
                type="button"
                onClick={() => setActiveRoute('staff')}
                className="text-xs font-medium text-[#7A3B48] hover:underline"
              >
                Manage
              </button>
            </div>
            <div className="space-y-3.5">
              {staffUtilRows.map(({ staff, bookedMin, pct }) => (
                <div key={staff.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <StaffAvatar
                        src={staff.avatarUrl}
                        name={staff.name}
                        initials={staff.initials}
                        size="sm"
                      />
                      <span className="font-medium text-[#1F191C] truncate">{staff.name}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[#5F5358] shrink-0">
                      {bookedMin}m · {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#F2EDE6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#7A3B48] rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[#1F191C]">Reminders & Alerts</h2>
              <button
                type="button"
                onClick={() => setActiveRoute('reviews')}
                className="text-xs font-medium text-[#7A3B48] hover:underline"
              >
                Reviews
              </button>
            </div>
            {tenantNotifications.length === 0 ? (
              <p className="text-xs text-[#7E7176]">No active alerts for this tenant.</p>
            ) : (
              <ul className="divide-y divide-[#F0E9E1]">
                {tenantNotifications.map((n) => (
                  <li key={n.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                    <p
                      className={`text-xs font-medium ${
                        n.severity === 'urgent'
                          ? 'text-[#9B2C2C]'
                          : n.severity === 'warning'
                          ? 'text-[#8A5312]'
                          : 'text-[#1F191C]'
                      }`}
                    >
                      {n.title}
                    </p>
                    <p className="text-xs text-[#5F5358] leading-relaxed">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel className="p-5 space-y-3">
            <h2 className="text-xl font-semibold text-[#1F191C]">Recent Feedback</h2>
            {tenantReviews.filter((r) => r.rating).length === 0 ? (
              <p className="text-xs text-[#7E7176]">No customer ratings recorded yet.</p>
            ) : (
              <ul className="divide-y divide-[#F0E9E1]">
                {tenantReviews
                  .filter((r) => r.rating)
                  .slice(0, 3)
                  .map((r) => (
                    <li key={r.id} className="py-2.5 first:pt-0 last:pb-0 space-y-0.5">
                      <p className="text-xs font-medium text-[#1F191C]">
                        {r.customerName} · <span className="font-mono tabular-nums">{r.rating}/5</span> ·{' '}
                        <span className="text-[#5F5358] font-normal">
                          {r.route === 'google_redirect' ? 'Google URL' : 'Private owner alert'}
                        </span>
                      </p>
                      <p className="text-xs text-[#5F5358]">{r.feedback}</p>
                    </li>
                  ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

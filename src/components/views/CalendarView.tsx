import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getTodayIST } from '../../data/mockSeed';
import type { Appointment } from '../../types/domain';
import { addDays, formatDateShort, formatINR, formatTime12h } from '../../utils/format';
import { EmptyState, Panel, PrimaryButton, SecondaryButton, SectionTitle, inputClass } from '../ui/Surface';

type CalendarMode = 'day' | 'week' | 'month';

export function CalendarView() {
  const {
    db,
    activeBusinessId,
    openBookingModal,
    repository,
    refreshDb,
    actor,
    canEditBookings,
    notify,
  } = useApp();

  const today = getTodayIST();
  const [viewMode, setViewMode] = useState<CalendarMode>('day');
  const [anchorDate, setAnchorDate] = useState(today);
  const [staffFilter, setStaffFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');

  const staffList = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId),
    [db.staff, activeBusinessId]
  );
  const services = useMemo(
    () => db.services.filter((s) => s.businessId === activeBusinessId),
    [db.services, activeBusinessId]
  );

  const visibleAppointments = useMemo(() => {
    return db.appointments
      .filter((a) => {
        if (a.businessId !== activeBusinessId) return false;
        if (staffFilter !== 'all' && a.staffId !== staffFilter) return false;
        if (serviceFilter !== 'all' && a.serviceId !== serviceFilter) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  }, [db.appointments, activeBusinessId, staffFilter, serviceFilter]);

  const weekDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(anchorDate, i - 1));
  }, [anchorDate]);

  const monthDates = useMemo(() => {
    const [y, m] = anchorDate.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: daysInMonth }, (_, i) => {
      return `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
    });
  }, [anchorDate]);

  const dayAppointments = useMemo(
    () => visibleAppointments.filter((a) => a.date === anchorDate),
    [visibleAppointments, anchorDate]
  );

  const shiftAnchor = (dir: -1 | 1) => {
    if (viewMode === 'day') setAnchorDate(addDays(anchorDate, dir));
    else if (viewMode === 'week') setAnchorDate(addDays(anchorDate, dir * 7));
    else setAnchorDate(addDays(anchorDate, dir * 30));
  };

  const handleStatus = (appt: Appointment, next: Appointment['status']) => {
    const res = repository.transitionAppointmentStatus(activeBusinessId, appt.id, next, actor);
    if (!res.ok) {
      notify('error', 'Action failed', res.error?.message);
      return;
    }
    refreshDb();
    notify(
      'success',
      `Marked ${next.replace('_', '-')}`,
      next === 'cancelled'
        ? 'Slot released and waitlist.slot_opened event emitted to outbox.'
        : `${appt.customerName} updated.`
    );
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Calendar & Bookings"
        subtitle="Prevent staff overlaps locally with buffer rules. Production availability is authoritative server-side."
        action={
          <PrimaryButton
            type="button"
            disabled={!canEditBookings}
            onClick={() => openBookingModal({ presetDate: anchorDate })}
          >
            <Plus className="w-4 h-4" />
            New appointment
          </PrimaryButton>
        }
      />

      {/* Toolbar */}
      <Panel className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-md border border-[#E6DDD3]">
            {(['day', 'week', 'month'] as CalendarMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`px-3 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
                  viewMode === m
                    ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs'
                    : 'text-[#5F5358] hover:text-[#1F191C]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <SecondaryButton type="button" onClick={() => shiftAnchor(-1)} className="px-2.5 py-1.5" aria-label="Previous">
              <ChevronLeft className="w-4 h-4" />
            </SecondaryButton>
            <SecondaryButton type="button" onClick={() => setAnchorDate(today)} className="px-3 py-1.5 text-xs">
              Today
            </SecondaryButton>
            <SecondaryButton type="button" onClick={() => shiftAnchor(1)} className="px-2.5 py-1.5" aria-label="Next">
              <ChevronRight className="w-4 h-4" />
            </SecondaryButton>
          </div>

          <span className="text-sm font-medium text-[#1F191C] font-mono tabular-nums">
            {formatDateShort(anchorDate)}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2.5">
          <select
            aria-label="Filter by staff"
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className={`${inputClass} py-1.5 text-xs w-auto min-w-[150px]`}
          >
            <option value="all">All staff</option>
            {staffList.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by service"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className={`${inputClass} py-1.5 text-xs w-auto min-w-[170px]`}
          >
            <option value="all">All services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </Panel>

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <Panel className="overflow-hidden">
          {dayAppointments.length === 0 ? (
            <EmptyState
              title={`No bookings on ${formatDateShort(anchorDate)}`}
              description="Try changing date or staff/service filters, or book a new slot."
              action={
                <SecondaryButton
                  type="button"
                  disabled={!canEditBookings}
                  onClick={() => openBookingModal({ presetDate: anchorDate })}
                >
                  Book slot
                </SecondaryButton>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6DDD3] text-xs font-medium text-[#7E7176] bg-[#FAF8F5]">
                    <th className="py-2.5 px-5">Slot (IST)</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Service & Add-ons</th>
                    <th className="py-2.5 px-3">Staff</th>
                    <th className="py-2.5 px-3 text-right">Snapshot</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E9E1] text-sm">
                  {dayAppointments.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3 px-5 font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="font-medium text-[#1F191C]">{formatTime12h(a.startTime)}</span>
                        <span className="block text-[#7E7176]">to {formatTime12h(a.endTime)} ({a.totalDurationMin}m)</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-[#1F191C] block">{a.customerName}</span>
                        <span className="font-mono text-xs text-[#7E7176]">{a.customerPhone}</span>
                      </td>
                      <td className="py-3 px-3">
                        <span className="text-[#1F191C] block">{a.serviceNameSnapshot}</span>
                        <span className="text-xs text-[#5F5358]">
                          {a.selectedAddOnSnapshots.length > 0
                            ? `+ ${a.selectedAddOnSnapshots.map((x) => x.name).join(', ')}`
                            : 'No add-ons'}{' '}
                          · {a.source.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#5F5358] whitespace-nowrap">
                        {a.staffNameSnapshot}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-[#1F191C] whitespace-nowrap">
                        {formatINR(a.totalPriceInr)}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium whitespace-nowrap capitalize">
                        <span
                          className={
                            a.status === 'completed'
                              ? 'text-[#2C5E49]'
                              : a.status === 'no_show'
                              ? 'text-[#9B2C2C]'
                              : a.status === 'cancelled'
                              ? 'text-[#7E7176]'
                              : 'text-[#7A3B48]'
                          }
                        >
                          {a.status.replace('_', '-')}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        {canEditBookings ? (
                          <div className="inline-flex items-center gap-2.5 text-xs font-medium">
                            <button
                              type="button"
                              onClick={() => openBookingModal({ editing: a })}
                              className="text-[#1F191C] hover:text-[#7A3B48] hover:underline"
                            >
                              Edit
                            </button>
                            {a.status !== 'completed' && a.status !== 'cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleStatus(a, 'completed')}
                                  className="text-[#2C5E49] hover:underline"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatus(a, 'no_show')}
                                  className="text-[#8A5312] hover:underline"
                                >
                                  No-show
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStatus(a, 'cancelled')}
                                  className="text-[#9B2C2C] hover:underline"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[#7E7176]">Read-only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-7 gap-3">
          {weekDates.map((d) => {
            const list = visibleAppointments.filter((a) => a.date === d);
            const isToday = d === today;
            return (
              <Panel key={d} className="p-3 space-y-2.5 min-h-[200px]">
                <div className="flex items-center justify-between pb-2 border-b border-[#E6DDD3]">
                  <button
                    type="button"
                    onClick={() => {
                      setAnchorDate(d);
                      setViewMode('day');
                    }}
                    className={`text-xs font-medium font-mono tabular-nums ${
                      isToday ? 'text-[#7A3B48]' : 'text-[#1F191C]'
                    } hover:underline`}
                  >
                    {d.slice(5)}
                  </button>
                  <span className="text-[11px] text-[#7E7176] tabular-nums">{list.length}</span>
                </div>
                {list.length === 0 ? (
                  <p className="text-xs text-[#968A8E] pt-2">Open</p>
                ) : (
                  <div className="space-y-2">
                    {list.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => openBookingModal({ editing: a })}
                        className="w-full text-left p-2 rounded bg-[#FAF8F5] border border-[#E6DDD3] hover:border-[#7A3B48] transition-colors space-y-0.5"
                      >
                        <p className="font-mono text-[11px] tabular-nums text-[#7A3B48]">
                          {a.startTime} · {a.status.replace('_', '-')}
                        </p>
                        <p className="text-xs font-medium text-[#1F191C] truncate">{a.customerName}</p>
                        <p className="text-[11px] text-[#5F5358] truncate">{a.staffNameSnapshot}</p>
                      </button>
                    ))}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <Panel className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {monthDates.map((d) => {
              const count = visibleAppointments.filter((a) => a.date === d).length;
              const revenue = visibleAppointments
                .filter((a) => a.date === d && a.status !== 'cancelled' && a.status !== 'no_show')
                .reduce((s, a) => s + a.totalPriceInr, 0);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setAnchorDate(d);
                    setViewMode('day');
                  }}
                  className={`p-2.5 rounded-md border text-left transition-colors min-h-[68px] ${
                    d === today
                      ? 'bg-[#F5ECEE] border-[#7A3B48]'
                      : 'bg-[#FAF8F5] border-[#E6DDD3] hover:border-[#BDAEA0]'
                  }`}
                >
                  <p className="font-mono text-xs tabular-nums text-[#1F191C]">{d.slice(8)}</p>
                  {count > 0 ? (
                    <p className="text-[11px] text-[#5F5358] mt-1 tabular-nums">
                      {count} appt{count > 1 ? 's' : ''} · {formatINR(revenue)}
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#968A8E] mt-1">—</p>
                  )}
                </button>
              );
            })}
          </div>
        </Panel>
      )}
    </div>
  );
}

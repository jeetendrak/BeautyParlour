import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getTodayIST } from '../../data/mockSeed';
import type { WaitlistStatus } from '../../types/domain';
import { addDays, formatDateShort, formatDateTimeIST, formatTime12h } from '../../utils/format';
import {
  Field,
  Modal,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  inputClass,
} from '../ui/Surface';

export function WaitlistView() {
  const { db, activeBusinessId, activeSettings, repository, refreshDb, actor, notify } = useApp();
  const tomorrow = addDays(getTodayIST(), 1);

  const [statusFilter, setStatusFilter] = useState<'all' | WaitlistStatus>('all');
  const [simOpen, setSimOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const services = useMemo(
    () => db.services.filter((s) => s.businessId === activeBusinessId && s.active),
    [db.services, activeBusinessId]
  );
  const staffList = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId && s.active),
    [db.staff, activeBusinessId]
  );
  const customers = useMemo(
    () => db.customers.filter((c) => c.businessId === activeBusinessId),
    [db.customers, activeBusinessId]
  );

  // Simulator state
  const [simServiceId, setSimServiceId] = useState(services[0]?.id || 'svc_haircut');
  const [simStaffId, setSimStaffId] = useState(staffList[0]?.id || 'stf_ananya');
  const [simDate, setSimDate] = useState(tomorrow);
  const [simStart, setSimStart] = useState('13:00');
  const [simLeadMin, setSimLeadMin] = useState('180');

  // Add entry state
  const [newCustomerId, setNewCustomerId] = useState(customers[0]?.id || '');
  const [newServiceId, setNewServiceId] = useState(services[0]?.id || '');
  const [newDate, setNewDate] = useState(tomorrow);
  const [winStart, setWinStart] = useState('11:00');
  const [winEnd, setWinEnd] = useState('17:00');
  const [priority, setPriority] = useState('2');

  const entries = useMemo(
    () =>
      db.waitlist
        .filter((w) => w.businessId === activeBusinessId && (statusFilter === 'all' || w.status === statusFilter))
        .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate) || a.priority - b.priority),
    [db.waitlist, activeBusinessId, statusFilter]
  );

  const handleSimulateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const res = repository.simulateSlotOpening(
      activeBusinessId,
      {
        serviceId: simServiceId,
        staffId: simStaffId,
        date: simDate,
        startTime: simStart,
        endTime: '14:00',
        minutesUntilStart: Number(simLeadMin) || 180,
      },
      actor
    );
    if (res.ok && res.data) {
      refreshDb();
      setSimOpen(false);
      notify(
        res.data.mode === 'alert_owner' ? 'warning' : res.data.mode === 'offer_batch' ? 'success' : 'info',
        res.data.mode === 'alert_owner'
          ? 'Owner alerted (< 1h slot)'
          : res.data.mode === 'offer_batch'
          ? `Offered to ${res.data.matchedIds.length} guest(s)`
          : 'No matching waitlist entries',
        res.data.reason
      );
    }
  };

  const handleAtomicAccept = (entryId: string, customerName: string) => {
    const res = repository.acceptWaitlistOffer(activeBusinessId, entryId, actor);
    if (!res.ok) {
      notify('error', 'Acceptance blocked', res.error?.message);
      refreshDb();
      return;
    }
    refreshDb();
    notify(
      'success',
      `${customerName} won the slot`,
      'Atomic demo transaction booked the appointment and expired sibling offers for the same slot.'
    );
  };

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const cust = customers.find((c) => c.id === newCustomerId);
    const svc = services.find((s) => s.id === newServiceId);
    if (!cust || !svc) return;
    repository.addWaitlistEntry(
      activeBusinessId,
      {
        customerId: cust.id,
        customerName: cust.name,
        customerPhone: cust.phone,
        serviceId: svc.id,
        serviceName: svc.name,
        preferredDate: newDate,
        preferredWindowStart: winStart,
        preferredWindowEnd: winEnd,
        priority: Number(priority) || 2,
        notes: 'Added from waitlist queue.',
      },
      actor
    );
    refreshDb();
    setAddOpen(false);
    notify('success', 'Added to waitlist', `${cust.name} · ${svc.name}`);
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Waitlist Queue"
        subtitle={`Offers open slots to top ${activeSettings.waitlistMaxBatchSize} matching customers (${activeSettings.waitlistOfferWindowMin}-minute window). First valid acceptance wins atomically. Slots under ${activeSettings.waitlistMinSlotLeadMin} minutes alert the owner instead.`}
        action={
          <>
            <SecondaryButton type="button" onClick={() => setSimOpen(true)}>
              Simulate slot opening
            </SecondaryButton>
            <PrimaryButton type="button" onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" />
              Add guest
            </PrimaryButton>
          </>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-md border border-[#E6DDD3] w-fit flex-wrap">
        {(['all', 'waiting', 'offered', 'booked', 'expired', 'cancelled'] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1 text-xs font-medium rounded capitalize transition-colors whitespace-nowrap ${
              statusFilter === st
                ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs'
                : 'text-[#5F5358] hover:text-[#1F191C]'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      <Panel className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6DDD3] text-xs font-medium text-[#7E7176] bg-[#FAF8F5]">
                <th className="py-2.5 px-5">Guest</th>
                <th className="py-2.5 px-3">Service preference</th>
                <th className="py-2.5 px-3">Date & Window</th>
                <th className="py-2.5 px-3">Priority</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E9E1] text-sm">
              {entries.map((w) => (
                <tr key={w.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-3 px-5">
                    <span className="font-medium text-[#1F191C] block">{w.customerName}</span>
                    <span className="font-mono text-xs text-[#7E7176]">{w.customerPhone}</span>
                  </td>
                  <td className="py-3 px-3 text-xs text-[#5F5358]">
                    <span className="text-[#1F191C] font-medium block">{w.serviceName}</span>
                    {w.notes}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums text-[#5F5358] whitespace-nowrap">
                    {formatDateShort(w.preferredDate)}
                    <span className="block text-[#7E7176]">
                      {w.preferredWindowStart}–{w.preferredWindowEnd}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs tabular-nums text-[#1F191C]">
                    #{w.priority}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <span
                      className={`font-medium capitalize ${
                        w.status === 'booked'
                          ? 'text-[#2C5E49]'
                          : w.status === 'offered'
                          ? 'text-[#7A3B48]'
                          : w.status === 'expired'
                          ? 'text-[#9B2C2C]'
                          : 'text-[#5F5358]'
                      }`}
                    >
                      {w.status}
                    </span>
                    {w.offeredSlot && w.status === 'offered' && (
                      <span className="block text-[11px] text-[#7E7176] font-mono">
                        {formatTime12h(w.offeredSlot.startTime)} · exp{' '}
                        {formatDateTimeIST(w.offeredSlot.expiresAt).split(', ')[1]}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-5 text-right whitespace-nowrap">
                    {w.status === 'offered' ? (
                      <SecondaryButton
                        type="button"
                        onClick={() => handleAtomicAccept(w.id, w.customerName)}
                        className="py-1 px-2.5 text-xs"
                      >
                        Simulate accept
                      </SecondaryButton>
                    ) : (
                      <span className="text-xs text-[#7E7176]">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[#7E7176]">
                    No waitlist entries in this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Modal
        open={simOpen}
        onClose={() => setSimOpen(false)}
        title="Simulate Slot Opening (BP-02)"
        subtitle="Try 180 min lead time to offer top 3 matching guests, or 30 min lead time to trigger an owner alert instead."
      >
        <form onSubmit={handleSimulateSlot} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Service">
              <select value={simServiceId} onChange={(e) => setSimServiceId(e.target.value)} className={inputClass}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Staff">
              <select value={simStaffId} onChange={(e) => setSimStaffId(e.target.value)} className={inputClass}>
                {staffList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Date">
              <input type="date" value={simDate} onChange={(e) => setSimDate(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Start time">
              <input type="time" value={simStart} onChange={(e) => setSimStart(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Minutes until slot">
              <input type="number" min={5} value={simLeadMin} onChange={(e) => setSimLeadMin(e.target.value)} className={`${inputClass} tabular-nums`} />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setSimOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Run simulation</PrimaryButton>
          </div>
        </form>
      </Modal>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add to Waitlist" maxWidth="max-w-lg">
        <form onSubmit={handleAddEntry} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Customer">
              <select value={newCustomerId} onChange={(e) => setNewCustomerId(e.target.value)} className={inputClass}>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Service">
              <select value={newServiceId} onChange={(e) => setNewServiceId(e.target.value)} className={inputClass}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <Field label="Preferred date">
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputClass} />
              </Field>
            </div>
            <Field label="Window start">
              <input type="time" value={winStart} onChange={(e) => setWinStart(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Window end">
              <input type="time" value={winEnd} onChange={(e) => setWinEnd(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Priority (1 = highest)">
            <input type="number" min={1} max={10} value={priority} onChange={(e) => setPriority(e.target.value)} className={`${inputClass} w-24 tabular-nums`} />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setAddOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Add to queue</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

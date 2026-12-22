import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { computeBookingSnapshot, computeEndTime } from '../../domain/rules';
import { validateBookingInput } from '../../domain/validation';
import type { AppointmentSource } from '../../types/domain';
import { formatINR } from '../../utils/format';
import { getTodayIST } from '../../data/mockSeed';
import { Field, Modal, PrimaryButton, SecondaryButton, inputClass } from '../ui/Surface';

const SOURCES: Array<{ value: AppointmentSource; label: string }> = [
  { value: 'walk_in', label: 'Walk-in' },
  { value: 'phone', label: 'Phone call' },
  { value: 'whatsapp', label: 'WhatsApp (demo)' },
  { value: 'missed_call', label: 'Missed call (max 1 add-on)' },
  { value: 'waitlist', label: 'Waitlist offer' },
  { value: 'online', label: 'Online booking' },
];

export function BookingModal() {
  const {
    db,
    activeBusinessId,
    activeSettings,
    bookingModalState,
    closeBookingModal,
    repository,
    refreshDb,
    actor,
    notify,
  } = useApp();

  const editing = bookingModalState.editing;
  const services = useMemo(
    () => db.services.filter((s) => s.businessId === activeBusinessId && (s.active || s.id === editing?.serviceId)),
    [db.services, activeBusinessId, editing?.serviceId]
  );
  const staffList = useMemo(
    () => db.staff.filter((s) => s.businessId === activeBusinessId && s.active),
    [db.staff, activeBusinessId]
  );
  const customers = useMemo(
    () => db.customers.filter((c) => c.businessId === activeBusinessId),
    [db.customers, activeBusinessId]
  );

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([]);
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(getTodayIST());
  const [startTime, setStartTime] = useState('12:00');
  const [source, setSource] = useState<AppointmentSource>('phone');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!bookingModalState.open) return;
    setErrors({});
    setServerError(null);
    if (editing) {
      setCustomerId(editing.customerId);
      setCustomerName(editing.customerName);
      setCustomerPhone(editing.customerPhone);
      setServiceId(editing.serviceId);
      setSelectedAddOnIds(editing.selectedAddOnIds);
      setStaffId(editing.staffId);
      setDate(editing.date);
      setStartTime(editing.startTime);
      setSource(editing.source);
      setNotes(editing.notes);
    } else {
      const firstSvc = services[0];
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('+9198');
      setServiceId(firstSvc?.id || '');
      setSelectedAddOnIds([]);
      setStaffId(
        bookingModalState.presetStaffId || firstSvc?.eligibleStaffIds[0] || staffList[0]?.id || ''
      );
      setDate(bookingModalState.presetDate || getTodayIST());
      setStartTime(bookingModalState.presetTime || '13:00');
      setSource('phone');
      setNotes('');
    }
  }, [bookingModalState, editing, services, staffList]);

  const selectedService = services.find((s) => s.id === serviceId);
  const eligibleStaff = useMemo(() => {
    if (!selectedService) return staffList;
    return staffList.filter((s) => selectedService.eligibleStaffIds.includes(s.id));
  }, [selectedService, staffList]);

  const snapshot = useMemo(() => {
    if (!selectedService) return null;
    return computeBookingSnapshot(
      selectedService,
      selectedAddOnIds,
      source,
      activeSettings.missedCallMaxAddOns
    );
  }, [selectedService, selectedAddOnIds, source, activeSettings.missedCallMaxAddOns]);

  const toggleAddOn = (id: string) => {
    setSelectedAddOnIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (source === 'missed_call' && prev.length >= activeSettings.missedCallMaxAddOns) {
        return [id];
      }
      return [...prev, id];
    });
  };

  const handleCustomerPick = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const v = validateBookingInput({ customerName, customerPhone, serviceId, staffId, date, startTime });
    if (Object.keys(v).length > 0) {
      setErrors(v);
      return;
    }

    const res = editing
      ? repository.updateAppointment(
          activeBusinessId,
          {
            id: editing.id,
            customerId: customerId || undefined,
            customerName,
            customerPhone,
            serviceId,
            selectedAddOnIds,
            staffId,
            date,
            startTime,
            source,
            notes,
          },
          actor
        )
      : repository.createAppointment(
          activeBusinessId,
          {
            customerId: customerId || undefined,
            customerName,
            customerPhone,
            serviceId,
            selectedAddOnIds,
            staffId,
            date,
            startTime,
            source,
            notes,
          },
          actor
        );

    if (!res.ok) {
      setServerError(res.error?.message || 'Unable to save appointment.');
      return;
    }

    refreshDb();
    notify(
      'success',
      editing ? 'Appointment updated' : 'Appointment created (Demo)',
      `${customerName} · ${date} ${startTime} (overlap guard passed)`
    );
    closeBookingModal();
  };

  return (
    <Modal
      open={bookingModalState.open}
      onClose={closeBookingModal}
      title={editing ? 'Edit / Reschedule Booking' : 'New Appointment'}
      subtitle="Mock overlap guard checks staff collisions + buffer time. Production availability is backend-authoritative."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {serverError && (
          <div className="px-3.5 py-2.5 text-sm text-[#9B2C2C] bg-[#FCEEEE] border border-[#EBCACA] rounded-md">
            {serverError}
          </div>
        )}

        <Field label="Existing customer (optional quick fill)">
          <select
            value={customerId}
            onChange={(e) => handleCustomerPick(e.target.value)}
            className={inputClass}
          >
            <option value="">New or walk-in customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.phone}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Customer name" error={errors.customerName}>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Aarti Joshi"
              className={inputClass}
            />
          </Field>
          <Field label="Mobile number (India)" error={errors.customerPhone}>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+919820012345"
              className={`${inputClass} font-mono`}
            />
          </Field>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Service" error={errors.serviceId}>
            <select
              value={serviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setServiceId(nextId);
                setSelectedAddOnIds([]);
                const svc = services.find((s) => s.id === nextId);
                if (svc && !svc.eligibleStaffIds.includes(staffId)) {
                  setStaffId(svc.eligibleStaffIds[0] || '');
                }
              }}
              className={inputClass}
            >
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.durationMin}m · {formatINR(s.priceInr)})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Booking source">
            <select
              value={source}
              onChange={(e) => {
                const next = e.target.value as AppointmentSource;
                setSource(next);
                if (next === 'missed_call' && selectedAddOnIds.length > activeSettings.missedCallMaxAddOns) {
                  setSelectedAddOnIds((prev) => prev.slice(0, activeSettings.missedCallMaxAddOns));
                }
              }}
              className={inputClass}
            >
              {SOURCES.map((src) => (
                <option key={src.value} value={src.value}>
                  {src.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        {selectedService && selectedService.addOns.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#5F5358]">Optional add-ons</span>
              {source === 'missed_call' && (
                <span className="text-xs text-[#8A5312]">
                  Missed-call rule: max {activeSettings.missedCallMaxAddOns} add-on
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {selectedService.addOns
                .filter((a) => a.active)
                .map((addon) => {
                  const checked = selectedAddOnIds.includes(addon.id);
                  return (
                    <label
                      key={addon.id}
                      className={`flex items-start gap-2.5 p-2.5 rounded-md border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#F5ECEE] border-[#7A3B48] text-[#1F191C]'
                          : 'bg-[#FAF8F5] border-[#E6DDD3] text-[#5F5358] hover:border-[#D6C9BC]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAddOn(addon.id)}
                        className="mt-0.5 accent-[#7A3B48]"
                      />
                      <span className="flex-1">
                        <span className="block font-medium text-[#1F191C]">{addon.name}</span>
                        <span className="font-mono tabular-nums">
                          +{addon.durationMin}m · {formatINR(addon.priceInr)}
                        </span>
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <Field label="Eligible staff" error={errors.staffId}>
            <select
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              className={inputClass}
            >
              {eligibleStaff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date" error={errors.date}>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </Field>
          <Field label="Start time (IST)" error={errors.startTime}>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </Field>
        </div>

        <Field label="Booking notes">
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Hair preference, shade notes, arrival instructions..."
            className={inputClass}
          />
        </Field>

        {snapshot && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-md bg-[#F2EDE6] border border-[#E6DDD3] text-xs">
            <span className="text-[#5F5358]">
              Price & duration snapshot:{' '}
              <span className="font-mono tabular-nums text-[#1F191C]">
                {startTime}–{computeEndTime(startTime, snapshot.totalDurationMin)} ({snapshot.totalDurationMin} min)
              </span>
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums text-[#1F191C]">
              {formatINR(snapshot.totalPriceInr)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6DDD3]">
          <SecondaryButton type="button" onClick={closeBookingModal}>
            Cancel
          </SecondaryButton>
          <PrimaryButton type="submit">
            {editing ? 'Save changes' : 'Confirm booking'}
          </PrimaryButton>
        </div>
      </form>
    </Modal>
  );
}

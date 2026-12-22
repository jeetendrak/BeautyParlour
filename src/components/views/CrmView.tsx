import React, { useMemo, useState } from 'react';
import { Lock, Plus, Search } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { validateCustomerInput } from '../../domain/validation';
import type { Customer } from '../../types/domain';
import { formatDateShort, formatDateTimeIST, formatINR } from '../../utils/format';
import {
  DangerButton,
  Field,
  Modal,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  inputClass,
} from '../ui/Surface';

export function CrmView() {
  const {
    db,
    activeBusinessId,
    canViewRestrictedNotes,
    repository,
    refreshDb,
    actor,
    notify,
  } = useApp();

  const [query, setQuery] = useState('');
  const [consentFilter, setConsentFilter] = useState<'all' | 'opted_in' | 'opted_out' | 'pending'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+9198');
  const [email, setEmail] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [preferences, setPreferences] = useState('');
  const [restrictedNotes, setRestrictedNotes] = useState('');
  const [consent, setConsent] = useState<Customer['marketingConsent']>('pending');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const customers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.customers.filter((c) => {
      if (c.businessId !== activeBusinessId) return false;
      if (consentFilter !== 'all' && c.marketingConsent !== consentFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.phone.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.customers, activeBusinessId, query, consentFilter]);

  const selected = useMemo(
    () => customers.find((c) => c.id === selectedId) || customers[0] || null,
    [customers, selectedId]
  );

  const visits = useMemo(() => {
    if (!selected) return [];
    return db.appointments
      .filter((a) => a.businessId === activeBusinessId && a.customerId === selected.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [db.appointments, activeBusinessId, selected]);

  const consentLogs = useMemo(() => {
    if (!selected) return [];
    return db.consentLogs.filter(
      (l) => l.businessId === activeBusinessId && l.customerId === selected.id
    );
  }, [db.consentLogs, activeBusinessId, selected]);

  const handleConsentToggle = (customer: Customer, action: 'opt_in' | 'opt_out') => {
    repository.updateConsent(
      activeBusinessId,
      customer.id,
      action,
      action === 'opt_out' ? 'CRM manual STOP suppression (demo)' : 'CRM desk verbal + WhatsApp opt-in (demo)',
      action === 'opt_out' ? 'Immediately suppressed all promo campaigns.' : 'Explicit marketing consent recorded.',
      actor
    );
    refreshDb();
    notify(
      action === 'opt_out' ? 'warning' : 'success',
      action === 'opt_out' ? 'STOP opt-out applied' : 'Marketing consent recorded',
      `${customer.name} logged in consentLogs.`
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const v = validateCustomerInput({ name, phone, email });
    if (Object.keys(v).length > 0) {
      setErrors(v);
      return;
    }
    const res = repository.upsertCustomer(
      activeBusinessId,
      {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        tags: tagsText
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        preferences: preferences.trim(),
        restrictedNotes: restrictedNotes.trim() || undefined,
        marketingConsent: consent,
        consentSource: consent === 'opted_in' ? 'Manual CRM form (demo)' : undefined,
        consentUpdatedAt: new Date().toISOString(),
      },
      actor
    );
    if (res.ok && res.data) {
      refreshDb();
      setSelectedId(res.data.id);
      setModalOpen(false);
      setName('');
      setPhone('+9198');
      setEmail('');
      setTagsText('');
      setPreferences('');
      setRestrictedNotes('');
      notify('success', 'Customer added (Demo)', res.data.name);
    }
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Customers & Consent"
        subtitle="Visit history, preferences, RBAC-gated restricted notes, marketing consent source/timestamp, and instant STOP opt-out suppression."
        action={
          <PrimaryButton type="button" onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Add customer
          </PrimaryButton>
        }
      />

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Customer list */}
        <Panel className="lg:col-span-5 overflow-hidden">
          <div className="p-4 border-b border-[#E6DDD3] space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#7E7176] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or phone..."
                className={`${inputClass} pl-9 py-1.5 text-xs`}
              />
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-md">
              {(
                [
                  ['all', 'All'],
                  ['opted_in', 'Opted in'],
                  ['opted_out', 'Opted out'],
                  ['pending', 'Pending'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setConsentFilter(id)}
                  className={`flex-1 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    consentFilter === id
                      ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs'
                      : 'text-[#5F5358] hover:text-[#1F191C]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-[#F0E9E1] max-h-[560px] overflow-y-auto">
            {customers.map((c) => {
              const active = selected?.id === c.id;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors ${
                      active ? 'bg-[#F5ECEE]' : 'hover:bg-[#FAF8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm text-[#1F191C]">{c.name}</span>
                      <span
                        className={`text-xs font-medium ${
                          c.marketingConsent === 'opted_in'
                            ? 'text-[#2C5E49]'
                            : c.marketingConsent === 'opted_out'
                            ? 'text-[#9B2C2C]'
                            : 'text-[#8A5312]'
                        }`}
                      >
                        {c.marketingConsent.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#5F5358] font-mono tabular-nums mt-0.5">
                      {c.phone} · {c.totalVisits} visits · {formatINR(c.totalSpentInr)}
                    </p>
                  </button>
                </li>
              );
            })}
            {customers.length === 0 && (
              <li className="px-4 py-8 text-center text-xs text-[#7E7176]">
                No matching customers.
              </li>
            )}
          </ul>
        </Panel>

        {/* Customer detail */}
        <div className="lg:col-span-7 space-y-5">
          {!selected ? (
            <Panel className="p-10 text-center text-sm text-[#5F5358]">
              Select a customer to view visit history, consent logs, and restricted notes.
            </Panel>
          ) : (
            <>
              <Panel className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E6DDD3]">
                  <div>
                    <h2 className="text-2xl font-semibold text-[#1F191C]">{selected.name}</h2>
                    <p className="text-xs text-[#5F5358] font-mono mt-1">
                      {selected.phone} · {selected.email || 'No email'} · Last visit:{' '}
                      {selected.lastVisitDate ? formatDateShort(selected.lastVisitDate) : '—'}
                    </p>
                    {selected.tags.length > 0 && (
                      <p className="text-xs text-[#7E7176] mt-1">{selected.tags.join(' · ')}</p>
                    )}
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="font-mono text-xl font-semibold tabular-nums text-[#1F191C]">
                      {formatINR(selected.totalSpentInr)}
                    </p>
                    <p className="text-xs text-[#7E7176] tabular-nums">
                      {selected.totalVisits} visits · {selected.marketingMessagesThisMonth}/2 msgs this mo
                    </p>
                  </div>
                </div>

                <div className="space-y-2 text-sm">
                  <p>
                    <span className="font-medium text-[#1F191C]">Preferences:</span>{' '}
                    <span className="text-[#5F5358]">{selected.preferences || 'None recorded.'}</span>
                  </p>
                </div>

                {/* Restricted notes RBAC section */}
                <div className="p-3.5 rounded-md bg-[#FAF8F5] border border-[#E6DDD3] space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#1F191C]">
                    <Lock className="w-3.5 h-3.5 text-[#7A3B48]" />
                    Restricted notes (Owner & Manager only)
                  </div>
                  {canViewRestrictedNotes ? (
                    <p className="text-xs text-[#5F5358]">
                      {selected.restrictedNotes || 'No restricted allergy or clinical notes.'}
                    </p>
                  ) : (
                    <p className="text-xs text-[#7E7176]">
                      Hidden for your current demo role ({actor.role}). Switch role to Owner or Manager to view.
                    </p>
                  )}
                </div>

                {/* Marketing consent controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#E6DDD3]">
                  <div className="text-xs text-[#5F5358] space-y-0.5">
                    <p>
                      Marketing consent:{' '}
                      <span
                        className={`font-medium ${
                          selected.marketingConsent === 'opted_in'
                            ? 'text-[#2C5E49]'
                            : selected.marketingConsent === 'opted_out'
                            ? 'text-[#9B2C2C]'
                            : 'text-[#8A5312]'
                        }`}
                      >
                        {selected.marketingConsent.replace('_', ' ')}
                      </span>
                    </p>
                    <p>
                      Source: {selected.consentSource || 'Not recorded'} ·{' '}
                      {selected.consentUpdatedAt ? formatDateTimeIST(selected.consentUpdatedAt) : '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {selected.marketingConsent !== 'opted_in' && (
                      <SecondaryButton
                        type="button"
                        onClick={() => handleConsentToggle(selected, 'opt_in')}
                        className="py-1.5 px-3 text-xs"
                      >
                        Record opt-in
                      </SecondaryButton>
                    )}
                    {selected.marketingConsent !== 'opted_out' && (
                      <DangerButton
                        type="button"
                        onClick={() => handleConsentToggle(selected, 'opt_out')}
                        className="py-1.5 px-3 text-xs"
                      >
                        Simulate STOP opt-out
                      </DangerButton>
                    )}
                  </div>
                </div>
              </Panel>

              <Panel className="p-5 space-y-3">
                <h3 className="text-base font-semibold text-[#1F191C]">Visit History</h3>
                {visits.length === 0 ? (
                  <p className="text-xs text-[#7E7176]">No appointments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E6DDD3] text-[#7E7176]">
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 px-2">Service</th>
                          <th className="py-2 px-2">Staff</th>
                          <th className="py-2 px-2">Status</th>
                          <th className="py-2 pl-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E9E1]">
                        {visits.map((v) => (
                          <tr key={v.id}>
                            <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                              {formatDateShort(v.date)}
                            </td>
                            <td className="py-2 px-2 text-[#1F191C]">{v.serviceNameSnapshot}</td>
                            <td className="py-2 px-2 text-[#5F5358]">{v.staffNameSnapshot}</td>
                            <td className="py-2 px-2 capitalize text-[#5F5358]">{v.status}</td>
                            <td className="py-2 pl-2 text-right font-mono tabular-nums">
                              {formatINR(v.totalPriceInr)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Panel>

              <Panel className="p-5 space-y-3">
                <h3 className="text-base font-semibold text-[#1F191C]">Consent Audit Log</h3>
                {consentLogs.length === 0 ? (
                  <p className="text-xs text-[#7E7176]">No consent events logged for this customer.</p>
                ) : (
                  <ul className="divide-y divide-[#F0E9E1] text-xs">
                    {consentLogs.map((l) => (
                      <li key={l.id} className="py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                        <div>
                          <span className="font-medium text-[#1F191C]">{l.action.replace('_', ' ')}</span> ·{' '}
                          <span className="text-[#5F5358]">{l.source}</span>
                          <p className="text-[#7E7176]">{l.note}</p>
                        </div>
                        <span className="font-mono text-[#7E7176] shrink-0">
                          {formatDateTimeIST(l.timestamp)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add Customer" maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Full name" error={errors.name}>
              <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Indian mobile" error={errors.phone}>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClass} font-mono`} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Email" error={errors.email}>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Initial marketing consent">
              <select
                value={consent}
                onChange={(e) => setConsent(e.target.value as Customer['marketingConsent'])}
                className={inputClass}
              >
                <option value="pending">Pending</option>
                <option value="opted_in">Opted in</option>
                <option value="opted_out">Opted out</option>
              </select>
            </Field>
          </div>
          <Field label="Tags (comma separated)">
            <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} placeholder="VIP, Hair Colour" className={inputClass} />
          </Field>
          <Field label="Preferences">
            <textarea rows={2} value={preferences} onChange={(e) => setPreferences(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Restricted note (Owner/Manager only)">
            <textarea rows={2} value={restrictedNotes} onChange={(e) => setRestrictedNotes(e.target.value)} placeholder="Allergies, sensitivity notes..." className={inputClass} />
          </Field>
          <div className="flex justify-end gap-2">
            <SecondaryButton type="button" onClick={() => setModalOpen(false)}>
              Cancel
            </SecondaryButton>
            <PrimaryButton type="submit">Save customer</PrimaryButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}

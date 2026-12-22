import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { Role } from '../../types/domain';
import { formatDateTimeIST, formatINR } from '../../utils/format';
import {
  DangerButton,
  Field,
  Panel,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  inputClass,
} from '../ui/Surface';

type SettingsTab = 'business' | 'policies' | 'integrations' | 'roles' | 'subscription' | 'audit';

export function SettingsView() {
  const {
    db,
    activeBusiness,
    activeBusinessId,
    activeSettings,
    canManageSettings,
    repository,
    refreshDb,
    resetDemo,
    actor,
    notify,
  } = useApp();

  const [tab, setTab] = useState<SettingsTab>('business');
  const [name, setName] = useState(activeBusiness.name);
  const [address, setAddress] = useState(activeBusiness.address);
  const [phone, setPhone] = useState(activeBusiness.phone);
  const [googleUrl, setGoogleUrl] = useState(activeBusiness.googleReviewUrl);

  const [leadMin, setLeadMin] = useState(String(activeSettings.bookingLeadTimeMin));
  const [bufferMin, setBufferMin] = useState(String(activeSettings.bufferBetweenAppointmentsMin));
  const [capPerMonth, setCapPerMonth] = useState(String(activeSettings.marketingCapPerMonth));
  const [reviewCooldown, setReviewCooldown] = useState(String(activeSettings.reviewCooldownDays));

  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('stylist');

  const members = useMemo(
    () => db.members.filter((m) => m.businessId === activeBusinessId),
    [db.members, activeBusinessId]
  );
  const auditLogs = useMemo(
    () => db.auditLogs.filter((a) => a.businessId === activeBusinessId),
    [db.auditLogs, activeBusinessId]
  );

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    repository.updateBusinessAndSettings(
      activeBusinessId,
      {
        name: name.trim(),
        address: address.trim(),
        phone: phone.trim(),
        googleReviewUrl: googleUrl.trim(),
      },
      {
        bookingLeadTimeMin: Number(leadMin) || 30,
        bufferBetweenAppointmentsMin: Number(bufferMin) || 10,
        marketingCapPerMonth: Number(capPerMonth) || 2,
        reviewCooldownDays: Number(reviewCooldown) || 90,
      },
      actor
    );
    refreshDb();
    notify('success', 'Settings saved locally', 'Updated mock salon profile and policy parameters.');
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim()) return;
    repository.inviteMember(activeBusinessId, inviteName, inviteEmail, inviteRole, actor);
    refreshDb();
    setInviteName('');
    setInviteEmail('');
    notify('info', 'Demo invite created', 'No real email sent — Firebase Auth is not connected.');
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Settings & Audit Log"
        subtitle="Business profile, Asia/Kolkata hours, consent & booking policies, disconnected integration checklist, RBAC roles, monthly plan preview, and audit trail."
        action={
          <DangerButton type="button" onClick={resetDemo} className="text-xs py-1.5 px-3">
            Reset demo data
          </DangerButton>
        }
      />

      <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-md border border-[#E6DDD3] w-fit flex-wrap">
        {(
          [
            ['business', 'Business & Hours'],
            ['policies', 'Policies & Consent'],
            ['integrations', 'Integrations'],
            ['roles', 'Team & Roles'],
            ['subscription', 'Subscription'],
            ['audit', 'Audit Log'],
          ] as Array<[SettingsTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs'
                : 'text-[#5F5358] hover:text-[#1F191C]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'business' && (
        <Panel className="p-6 space-y-6">
          <form onSubmit={handleSaveBusiness} className="space-y-4 max-w-2xl">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Salon name">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!canManageSettings}
                  className={inputClass}
                />
              </Field>
              <Field label="Phone">
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={!canManageSettings}
                  className={`${inputClass} font-mono`}
                />
              </Field>
            </div>
            <Field label="Address">
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                disabled={!canManageSettings}
                className={inputClass}
              />
            </Field>
            <Field label="Google review URL (4–5★ target)">
              <input
                value={googleUrl}
                onChange={(e) => setGoogleUrl(e.target.value)}
                disabled={!canManageSettings}
                className={`${inputClass} font-mono text-xs`}
              />
            </Field>
            <p className="text-xs text-[#7E7176] font-mono">
              Timezone: {activeBusiness.timezone} · Currency: {activeBusiness.currency} · Tenant ID:{' '}
              {activeBusiness.id}
            </p>
            <PrimaryButton type="submit" disabled={!canManageSettings}>
              Save business profile
            </PrimaryButton>
          </form>

          <div className="pt-5 border-t border-[#E6DDD3]">
            <h3 className="text-sm font-semibold text-[#1F191C] mb-3">Working Hours (Asia/Kolkata)</h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
              {activeBusiness.hours.map((h) => (
                <div
                  key={h.day}
                  className="p-2.5 rounded-md bg-[#FAF8F5] border border-[#E6DDD3] flex justify-between"
                >
                  <span className="font-medium text-[#1F191C]">{h.label}</span>
                  <span className="font-mono tabular-nums text-[#5F5358]">
                    {h.open ? `${h.start}–${h.end}` : 'Closed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {tab === 'policies' && (
        <Panel className="p-6 max-w-2xl space-y-5">
          <form onSubmit={handleSaveBusiness} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Booking lead time (minutes)">
                <input
                  type="number"
                  value={leadMin}
                  onChange={(e) => setLeadMin(e.target.value)}
                  disabled={!canManageSettings}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
              <Field label="Buffer between appointments (minutes)">
                <input
                  type="number"
                  value={bufferMin}
                  onChange={(e) => setBufferMin(e.target.value)}
                  disabled={!canManageSettings}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
              <Field label="Max marketing messages / month">
                <input
                  type="number"
                  value={capPerMonth}
                  onChange={(e) => setCapPerMonth(e.target.value)}
                  disabled={!canManageSettings}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
              <Field label="Review cooldown (days)">
                <input
                  type="number"
                  value={reviewCooldown}
                  onChange={(e) => setReviewCooldown(e.target.value)}
                  disabled={!canManageSettings}
                  className={`${inputClass} tabular-nums`}
                />
              </Field>
            </div>
            <div className="text-xs text-[#5F5358] bg-[#FAF8F5] border border-[#E6DDD3] rounded-md p-3.5 space-y-1">
              <p>• Missed-call booking add-on limit: max {activeSettings.missedCallMaxAddOns}</p>
              <p>• Waitlist response window: {activeSettings.waitlistOfferWindowMin} min · Batch cap: top {activeSettings.waitlistMaxBatchSize}</p>
              <p>• Urgent waitlist alert threshold: under {activeSettings.waitlistMinSlotLeadMin} min alerts owner</p>
              <p>• STOP keyword opt-out suppression: Always enforced</p>
            </div>
            <PrimaryButton type="submit" disabled={!canManageSettings}>
              Save policy rules
            </PrimaryButton>
          </form>
        </Panel>
      )}

      {tab === 'integrations' && (
        <Panel className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6DDD3]">
            <h2 className="text-xl font-semibold text-[#1F191C]">External Integrations (All Disconnected)</h2>
            <p className="text-xs text-[#5F5358]">
              Target project <span className="font-mono">beautyparlour-007</span> is documented for future approval only. No cloud resource has been provisioned.
            </p>
          </div>
          <ul className="divide-y divide-[#F0E9E1] text-sm">
            {[
              ['Firebase (Auth, Firestore, Functions)', 'beautyparlour-007 · Architecture context only', 'Requires separate approval'],
              ['WhatsApp Business API', 'Inbound/outbound messaging & STOP webhooks', 'Not connected'],
              ['Telephony / Missed-Call Provider', 'POST /telephony/missed-call HMAC webhook', 'Not connected'],
              ['Google Calendar Sync', 'Optional read/busy block mirroring', 'Not connected'],
              ['n8n Workflow Engine', 'BP-01 through BP-05 orchestration only', 'Not connected'],
            ].map(([title, desc, status]) => (
              <li key={title} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-[#1F191C]">{title}</p>
                  <p className="text-xs text-[#5F5358]">{desc}</p>
                </div>
                <span className="text-xs font-mono text-[#8A5312] whitespace-nowrap">{status}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === 'roles' && (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <Panel className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E6DDD3]">
              <h2 className="text-xl font-semibold text-[#1F191C]">Team Members</h2>
            </div>
            <ul className="divide-y divide-[#F0E9E1] text-sm">
              {members.map((m) => (
                <li key={m.id} className="px-5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#1F191C]">{m.name}</p>
                    <p className="text-xs font-mono text-[#7E7176]">{m.email}</p>
                  </div>
                  <span className="text-xs text-[#5F5358] capitalize">
                    {m.role} · {m.status}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-5 space-y-4">
            <h2 className="text-xl font-semibold text-[#1F191C]">Invite Member (Demo)</h2>
            <form onSubmit={handleInvite} className="space-y-3">
              <Field label="Full name">
                <input value={inviteName} onChange={(e) => setInviteName(e.target.value)} disabled={!canManageSettings} className={inputClass} required />
              </Field>
              <Field label="Email">
                <input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} disabled={!canManageSettings} className={inputClass} required />
              </Field>
              <Field label="Role">
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as Role)} disabled={!canManageSettings} className={inputClass}>
                  <option value="manager">Manager</option>
                  <option value="receptionist">Receptionist</option>
                  <option value="stylist">Stylist</option>
                </select>
              </Field>
              <SecondaryButton type="submit" disabled={!canManageSettings}>
                Create demo invite
              </SecondaryButton>
            </form>
          </Panel>
        </div>
      )}

      {tab === 'subscription' && (
        <Panel className="p-6 max-w-xl space-y-4">
          <p className="text-xs font-mono text-[#7E7176]">Monthly SaaS Subscription · Demo UI Only</p>
          <h2 className="text-2xl font-semibold text-[#1F191C]">{activeBusiness.plan.name}</h2>
          <p className="font-mono text-3xl font-semibold tabular-nums text-[#1F191C]">
            {formatINR(activeBusiness.plan.priceInrMonthly)}
            <span className="text-sm font-sans font-normal text-[#5F5358]"> / month</span>
          </p>
          <p className="text-sm text-[#5F5358]">
            Status: <span className="font-medium text-[#1F191C]">{activeBusiness.plan.status.replace('_', ' ')}</span> ·
            Simulated renewal: <span className="font-mono">{activeBusiness.plan.renewsAt}</span>.
          </p>
          <p className="text-xs text-[#7E7176] bg-[#FAF8F5] border border-[#E6DDD3] rounded-md p-3">
            No live billing gateway or card storage is attached. Zero payment card data is stored anywhere in BeautyParlour.
          </p>
          <SecondaryButton type="button" disabled title="Live billing is not connected in demo mode">
            Manage billing (disabled — no live billing)
          </SecondaryButton>
        </Panel>
      )}

      {tab === 'audit' && (
        <Panel className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E6DDD3]">
            <h2 className="text-xl font-semibold text-[#1F191C]">Audit Log ({auditLogs.length})</h2>
            <p className="text-xs text-[#5F5358]">Immutable-style demo log of local mutations scoped by businessId.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6DDD3] text-[#7E7176] bg-[#FAF8F5]">
                  <th className="py-2.5 px-5">Timestamp</th>
                  <th className="py-2.5 px-3">Actor</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E9E1]">
                {auditLogs.slice(0, 40).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-5 font-mono text-[#7E7176] whitespace-nowrap">
                      {formatDateTimeIST(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="text-[#1F191C] font-medium">{log.actorName}</span>{' '}
                      <span className="text-[#7E7176]">({log.actorRole})</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#7A3B48] whitespace-nowrap">{log.action}</td>
                    <td className="py-2.5 px-5 text-[#5F5358]">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}

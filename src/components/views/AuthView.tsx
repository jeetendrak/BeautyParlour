import React, { useState } from 'react';
import { DEMO_SALON_HERO_IMAGE } from '../../data/mockSeed';
import { useApp } from '../../context/AppContext';
import type { Role } from '../../types/domain';
import { Field, PrimaryButton, SecondaryButton, inputClass } from '../ui/Surface';

type AuthMode = 'signin' | 'forgot' | 'invite' | 'onboarding';

export function AuthView() {
  const { setSignedIn, activeBusiness, activeSettings, repository, refreshDb, actor, setDemoRole, notify } =
    useApp();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [heroError, setHeroError] = useState(false);

  // Sign-in form
  const [email, setEmail] = useState('kavita@kayaatelier.demo');
  const [password, setPassword] = useState('demo-local-only');
  const [selectedRole, setSelectedRole] = useState<Role>('owner');

  // Forgot password
  const [resetSent, setResetSent] = useState(false);

  // Invite acceptance
  const [inviteCode, setInviteCode] = useState('BP-DEMO-INV-2026');
  const [inviteAccepted, setInviteAccepted] = useState(false);

  // Onboarding salon profile
  const [salonName, setSalonName] = useState(activeBusiness.name);
  const [salonCity, setSalonCity] = useState(activeBusiness.city);
  const [salonAddress, setSalonAddress] = useState(activeBusiness.address);
  const [leadTime, setLeadTime] = useState(String(activeSettings.bookingLeadTimeMin));

  const handleSignIn = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoRole(selectedRole);
    setSignedIn(true);
    notify('success', 'Entered demo workspace', `Signed in locally as ${selectedRole} (no cloud auth used).`);
  };

  const handleForgot = (e: React.FormEvent) => {
    e.preventDefault();
    setResetSent(true);
    notify('info', 'Reset link simulated', 'No real email was dispatched in local demo mode.');
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteAccepted(true);
    notify('success', 'Invite preview accepted', 'Local demo membership activated — no live account created.');
  };

  const handleOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    repository.updateBusinessAndSettings(
      activeBusiness.id,
      { name: salonName.trim() || activeBusiness.name, city: salonCity.trim() || activeBusiness.city, address: salonAddress.trim() || activeBusiness.address },
      { bookingLeadTimeMin: Number(leadTime) || 30 },
      actor
    );
    refreshDb();
    setSignedIn(true);
    notify('success', 'Salon profile updated (Demo)', 'Saved locally to browser mock repository.');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] grid lg:grid-cols-2 items-stretch">
      {/* Left editorial hero image */}
      <div className="relative min-h-[280px] lg:min-h-screen bg-[#261E21] overflow-hidden">
        {!heroError ? (
          <img
            src={DEMO_SALON_HERO_IMAGE}
            alt="Kaya & Co. Atelier salon interior with arched mirrors and travertine styling stations"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#3D252C] via-[#2A1D21] to-[#1A1315]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#1A1315]/85 via-[#1A1315]/35 to-[#1A1315]/20" />
        <div className="relative z-10 h-full flex flex-col justify-between p-8 lg:p-12 text-[#FAF8F5]">
          <div>
            <p className="font-editorial text-3xl font-semibold tracking-tight">BeautyParlour</p>
            <p className="text-xs text-[#E8DDD5] mt-1 font-mono">
              Multi-tenant Salon SaaS · Local Demo Only
            </p>
          </div>
          <div className="max-w-md space-y-3">
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight text-white">
              Calm, disciplined operations for modern Indian salons.
            </h1>
            <p className="text-sm text-[#EDE4DC] leading-relaxed">
              Target architecture: <span className="font-mono">beautyparlour-007</span>. Cloud provisioning,
              WhatsApp, telephony, Google Calendar, and n8n remain disconnected until separately approved.
            </p>
          </div>
        </div>
      </div>

      {/* Right auth/onboarding surface */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-lg border border-[#E6DDD3]">
            {(
              [
                ['signin', 'Sign in'],
                ['forgot', 'Forgot'],
                ['invite', 'Invite'],
                ['onboarding', 'Onboarding'],
              ] as Array<[AuthMode, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setResetSent(false);
                  setInviteAccepted(false);
                }}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === id
                    ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs border border-[#E6DDD3]'
                    : 'text-[#5F5358] hover:text-[#1F191C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-3xl font-semibold text-[#1F191C]">
                  Demo Workspace Sign-in
                </h2>
                <p className="text-sm text-[#5F5358]">
                  Local simulation only — no Firebase Auth call is executed.
                </p>
              </div>
              <Field label="Email address">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Password (local placeholder)">
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Demo role">
                <select
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as Role)}
                  className={inputClass}
                >
                  <option value="owner">Owner — Kavita Deshmukh</option>
                  <option value="manager">Manager — Ananya Nair</option>
                  <option value="receptionist">Receptionist — Sneha Kulkarni</option>
                  <option value="stylist">Stylist — Rohan Malhotra</option>
                </select>
              </Field>
              <PrimaryButton type="submit" className="w-full py-2.5">
                Enter demo workspace
              </PrimaryButton>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-3xl font-semibold text-[#1F191C]">
                  Reset Password (Demo)
                </h2>
                <p className="text-sm text-[#5F5358]">
                  Preview the password recovery state without sending emails.
                </p>
              </div>
              <Field label="Registered email">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              {resetSent && (
                <p className="text-sm text-[#2C5E49] bg-[#ECF4F0] border border-[#CFE3D9] rounded-md px-3.5 py-2.5">
                  Demo confirmation: if Firebase Auth were connected, a reset email would be sent to{' '}
                  <span className="font-mono">{email}</span>.
                </p>
              )}
              <PrimaryButton type="submit" className="w-full py-2.5">
                Simulate reset link
              </PrimaryButton>
            </form>
          )}

          {mode === 'invite' && (
            <form onSubmit={handleInvite} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-3xl font-semibold text-[#1F191C]">
                  Accept Staff Invite (Demo)
                </h2>
                <p className="text-sm text-[#5F5358]">
                  Join <span className="font-medium text-[#1F191C]">{activeBusiness.name}</span> as a team member.
                </p>
              </div>
              <Field label="Invite token">
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  className={`${inputClass} font-mono`}
                  required
                />
              </Field>
              {inviteAccepted && (
                <p className="text-sm text-[#2C5E49] bg-[#ECF4F0] border border-[#CFE3D9] rounded-md px-3.5 py-2.5">
                  Invite validated locally. Click below to open the workspace.
                </p>
              )}
              <div className="flex gap-2">
                <PrimaryButton type="submit" className="flex-1 py-2.5">
                  Validate invite
                </PrimaryButton>
                <SecondaryButton type="button" onClick={() => setSignedIn(true)}>
                  Open app
                </SecondaryButton>
              </div>
            </form>
          )}

          {mode === 'onboarding' && (
            <form onSubmit={handleOnboarding} className="space-y-4">
              <div className="space-y-1">
                <h2 className="font-editorial text-3xl font-semibold text-[#1F191C]">
                  Salon Profile Setup
                </h2>
                <p className="text-sm text-[#5F5358]">
                  Configure tenant profile, Asia/Kolkata hours, and subscription preview (no live billing).
                </p>
              </div>
              <Field label="Salon display name">
                <input
                  type="text"
                  value={salonName}
                  onChange={(e) => setSalonName(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="City">
                  <input
                    type="text"
                    value={salonCity}
                    onChange={(e) => setSalonCity(e.target.value)}
                    className={inputClass}
                    required
                  />
                </Field>
                <Field label="Booking lead time (min)">
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={leadTime}
                    onChange={(e) => setLeadTime(e.target.value)}
                    className={`${inputClass} tabular-nums`}
                  />
                </Field>
              </div>
              <Field label="Address">
                <input
                  type="text"
                  value={salonAddress}
                  onChange={(e) => setSalonAddress(e.target.value)}
                  className={inputClass}
                  required
                />
              </Field>
              <div className="text-xs text-[#5F5358] bg-[#F2EDE6] border border-[#E6DDD3] rounded-md px-3.5 py-2.5 space-y-1">
                <p className="font-medium text-[#1F191C]">
                  {activeBusiness.plan.name} · ₹{activeBusiness.plan.priceInrMonthly.toLocaleString('en-IN')}/month
                </p>
                <p>Timezone: Asia/Kolkata · Currency: INR · Live billing not connected.</p>
              </div>
              <PrimaryButton type="submit" className="w-full py-2.5">
                Save & enter workspace
              </PrimaryButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

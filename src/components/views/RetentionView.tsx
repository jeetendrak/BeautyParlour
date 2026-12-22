import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { evaluateMarketingEligibility } from '../../domain/rules';
import { formatDateTimeIST } from '../../utils/format';
import { Panel, PrimaryButton, SecondaryButton, SectionTitle } from '../ui/Surface';

export function RetentionView() {
  const { db, activeBusinessId, activeSettings, repository, refreshDb, actor, notify } = useApp();
  const [inactivityThreshold, setInactivityThreshold] = useState<number>(
    activeSettings.inactivityWinbackDays || 60
  );

  const campaigns = useMemo(
    () => db.campaigns.filter((c) => c.businessId === activeBusinessId),
    [db.campaigns, activeBusinessId]
  );

  const customers = useMemo(
    () => db.customers.filter((c) => c.businessId === activeBusinessId),
    [db.customers, activeBusinessId]
  );

  const audiencePreview = useMemo(() => {
    return customers.map((c) => {
      const daysSinceVisit = c.lastVisitDate
        ? Math.floor((Date.now() - new Date(c.lastVisitDate).getTime()) / (86400 * 1000))
        : 0;
      const eligibility = evaluateMarketingEligibility(c, activeSettings.marketingCapPerMonth);
      const matchesInactivity = daysSinceVisit >= inactivityThreshold;
      return { customer: c, daysSinceVisit, eligibility, matchesInactivity };
    });
  }, [customers, inactivityThreshold, activeSettings.marketingCapPerMonth]);

  const handleDryRun = (campaignId: string, name: string) => {
    const res = repository.simulateCampaignRun(activeBusinessId, campaignId, actor);
    if (res.ok && res.data) {
      refreshDb();
      notify(
        'info',
        `Dry-run completed: ${name}`,
        `${res.data.sent} simulated sends · ${res.data.suppressedOptOut} consent/STOP suppressed · ${res.data.suppressedCap} cap suppressed.`
      );
    }
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Retention Campaigns"
        subtitle={`Birthday daily ${activeSettings.birthdaySendTime} AM · Winback/due-service daily ${activeSettings.winbackSendTime} AM · Consent required · Cap max ${activeSettings.marketingCapPerMonth} marketing msgs/month.`}
      />

      {/* Configurable 60-90 day inactivity selector */}
      <Panel className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-[#1F191C]">Inactivity winback threshold preview</p>
          <p className="text-xs text-[#5F5358]">
            Adjust between 60 and 90 days to preview which customers qualify after consent & STOP suppression.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-[#F2EDE6] rounded-md border border-[#E6DDD3] shrink-0">
          {[60, 75, 90].map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setInactivityThreshold(days)}
              className={`px-3 py-1 text-xs font-medium rounded font-mono tabular-nums transition-colors ${
                inactivityThreshold === days
                  ? 'bg-[#FFFFFF] text-[#1F191C] shadow-xs'
                  : 'text-[#5F5358] hover:text-[#1F191C]'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
      </Panel>

      {/* Campaign cards */}
      <div className="grid md:grid-cols-3 gap-4">
        {campaigns.map((cmp) => (
          <Panel key={cmp.id} className="p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <p className="text-xs text-[#7E7176] font-mono">
                {cmp.type.replace('_', ' ')} · {cmp.scheduleLabel}
              </p>
              <h2 className="text-xl font-semibold text-[#1F191C]">{cmp.name}</h2>
              <p className="text-xs text-[#5F5358] bg-[#FAF8F5] border border-[#E6DDD3] rounded-md p-3 leading-relaxed">
                “{cmp.messagePreview}”
              </p>
              <div className="text-xs text-[#5F5358] space-y-1 pt-1 tabular-nums">
                <p>
                  Last demo eligible: <span className="font-mono text-[#1F191C]">{cmp.eligibleCount}</span>
                </p>
                <p>
                  Suppressed (opt-out / no consent):{' '}
                  <span className="font-mono text-[#9B2C2C]">{cmp.suppressedOptOutCount}</span>
                </p>
                <p>
                  Suppressed (monthly cap):{' '}
                  <span className="font-mono text-[#8A5312]">{cmp.suppressedCapCount}</span>
                </p>
                {cmp.lastSimulatedRun && (
                  <p className="text-[11px] text-[#7E7176]">
                    Last simulated: {formatDateTimeIST(cmp.lastSimulatedRun)}
                  </p>
                )}
              </div>
            </div>
            <PrimaryButton
              type="button"
              onClick={() => handleDryRun(cmp.id, cmp.name)}
              className="w-full py-2 text-xs"
            >
              Run consent dry-run (Demo)
            </PrimaryButton>
          </Panel>
        ))}
        {campaigns.length === 0 && (
          <Panel className="md:col-span-3 p-8 text-center text-sm text-[#5F5358]">
            No retention campaigns configured for this tenant yet.
          </Panel>
        )}
      </div>

      {/* Live Suppression Audience Table */}
      <Panel className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6DDD3] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-[#1F191C]">Consent & Suppression Guard</h2>
            <p className="text-xs text-[#5F5358]">
              Evaluated dynamically against STOP opt-out, explicit opt-in consent, and the 2 messages/month cap.
            </p>
          </div>
          <SecondaryButton
            type="button"
            onClick={() =>
              notify('info', 'Outbound messaging disabled', 'WhatsApp Business API is not connected in this demo.')
            }
            className="text-xs py-1.5 px-3"
          >
            WhatsApp status: Not connected
          </SecondaryButton>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E6DDD3] text-[#7E7176] bg-[#FAF8F5]">
                <th className="py-2.5 px-5">Customer</th>
                <th className="py-2.5 px-3 text-right">Days Inactive</th>
                <th className="py-2.5 px-3">Matches {inactivityThreshold}d</th>
                <th className="py-2.5 px-3">Consent</th>
                <th className="py-2.5 px-3 text-right">Msgs / Mo</th>
                <th className="py-2.5 px-5">Guard Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0E9E1]">
              {audiencePreview.map(({ customer, daysSinceVisit, eligibility, matchesInactivity }) => (
                <tr key={customer.id} className="hover:bg-[#FAF8F5]">
                  <td className="py-3 px-5">
                    <span className="font-medium text-[#1F191C] block">{customer.name}</span>
                    <span className="font-mono text-[#7E7176]">{customer.phone}</span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1F191C]">
                    {daysSinceVisit}d
                  </td>
                  <td className="py-3 px-3 text-[#5F5358]">
                    {matchesInactivity ? 'Yes' : 'No'}
                  </td>
                  <td className="py-3 px-3 font-medium">
                    <span
                      className={
                        customer.marketingConsent === 'opted_in'
                          ? 'text-[#2C5E49]'
                          : customer.marketingConsent === 'opted_out'
                          ? 'text-[#9B2C2C]'
                          : 'text-[#8A5312]'
                      }
                    >
                      {customer.marketingConsent.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {customer.marketingMessagesThisMonth}/{activeSettings.marketingCapPerMonth}
                  </td>
                  <td className={`py-3 px-5 ${eligibility.eligible ? 'text-[#2C5E49]' : 'text-[#9B2C2C]'}`}>
                    {eligibility.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

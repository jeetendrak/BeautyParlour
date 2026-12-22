import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { downloadCsv, formatINR } from '../../utils/format';
import { Panel, PrimaryButton, SectionTitle } from '../ui/Surface';

export function ReportsView() {
  const { db, activeBusiness, activeBusinessId, notify } = useApp();

  const report = useMemo(
    () => db.reports.find((r) => r.businessId === activeBusinessId),
    [db.reports, activeBusinessId]
  );

  const handleExportCsv = () => {
    if (!report) return;
    downloadCsv(
      `beautyparlour-weekly-report-${activeBusinessId}.csv`,
      ['Metric', 'Value', 'Notes'],
      [
        ['Salon', activeBusiness.name, 'DEMO DATA'],
        ['Period', report.periodLabel, report.scheduleLabel],
        ['Total Appointments', report.totalAppointments, 'All statuses'],
        ['Completed', report.completedAppointments, ''],
        ['Cancelled', report.cancelledAppointments, ''],
        ['No-shows', report.noShowAppointments, ''],
        ['Revenue (INR)', report.revenueInr, 'Demo snapshot'],
        ['New Customers', report.newCustomers, ''],
        ['Repeat Customers', report.repeatCustomers, ''],
        ['Avg Staff Utilization (%)', report.avgStaffUtilizationPct, ''],
        ...report.topServices.map((s) => [`Service: ${s.name}`, s.revenueInr, `${s.bookings} bookings`]),
        ...report.staffUtilization.map((st) => [`Staff: ${st.name}`, `${st.pct}%`, `${st.bookedMin}/${st.capacityMin} min`]),
        ['Campaign Demo Sends', report.campaignResults.sentDemo, ''],
        ['Campaign Suppressed (Opt-out)', report.campaignResults.suppressedOptOut, ''],
        ['Campaign Suppressed (Cap)', report.campaignResults.suppressedMonthlyCap, ''],
      ]
    );
    notify('success', 'CSV exported (Demo)', 'Downloaded formula-safe weekly owner report CSV.');
  };

  if (!report) {
    return (
      <div className="space-y-6">
        <SectionTitle
          title="Weekly Reports"
          subtitle="Scheduled every Monday at 10:00 AM Asia/Kolkata via BP-05 (Not connected / Demo)."
        />
        <Panel className="p-10 text-center text-sm text-[#5F5358]">
          No weekly report snapshot exists yet for {activeBusiness.name}. Switch to Kaya & Co. Atelier to inspect the full seeded weekly report.
        </Panel>
      </div>
    );
  }

  const maxSvcRevenue = Math.max(...report.topServices.map((s) => s.revenueInr), 1);

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Weekly Owner Report"
        subtitle={`${report.periodLabel} · Scheduled ${report.scheduleLabel} · BP-05 Not connected / Demo`}
        action={
          <PrimaryButton type="button" onClick={handleExportCsv}>
            <Download className="w-4 h-4" />
            Export CSV (Demo)
          </PrimaryButton>
        }
      />

      <Panel className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#E6DDD3]">
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Appointments</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1F191C]">
            {report.totalAppointments}
          </p>
          <p className="text-xs text-[#7E7176]">{report.completedAppointments} completed</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Demo revenue</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1F191C]">
            {formatINR(report.revenueInr)}
          </p>
          <p className="text-xs text-[#7E7176]">INR snapshot</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">Cancels · No-shows</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1F191C]">
            {report.cancelledAppointments} / {report.noShowAppointments}
          </p>
          <p className="text-xs text-[#7E7176]">Tracked weekly</p>
        </div>
        <div className="p-5 space-y-1">
          <p className="text-xs text-[#5F5358]">New · Repeat</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1F191C]">
            {report.newCustomers} / {report.repeatCustomers}
          </p>
          <p className="text-xs text-[#7E7176]">68% repeat mix</p>
        </div>
        <div className="p-5 space-y-1 col-span-2 md:col-span-1">
          <p className="text-xs text-[#5F5358]">Avg utilization</p>
          <p className="text-2xl font-mono font-semibold tabular-nums text-[#1F191C]">
            {report.avgStaffUtilizationPct}%
          </p>
          <p className="text-xs text-[#7E7176]">Across 4 stylists</p>
        </div>
      </Panel>

      <div className="grid lg:grid-cols-2 gap-6">
        <Panel className="p-5 space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-[#1F191C]">Top Services by Revenue</h2>
            <p className="text-xs text-[#5F5358]">Ranked by snapshot INR revenue for the demo week</p>
          </div>
          <div className="space-y-3.5">
            {report.topServices.map((s) => {
              const widthPct = Math.round((s.revenueInr / maxSvcRevenue) * 100);
              return (
                <div key={s.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#1F191C] truncate">{s.name}</span>
                    <span className="font-mono tabular-nums text-[#5F5358] shrink-0">
                      {s.bookings} bookings · {formatINR(s.revenueInr)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F2EDE6] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#7A3B48] rounded-full"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-5 space-y-4">
          <div>
            <h2 className="text-xl font-semibold text-[#1F191C]">Staff Utilization</h2>
            <p className="text-xs text-[#5F5358]">Booked minutes divided by scheduled shift minutes</p>
          </div>
          <div className="space-y-3.5">
            {report.staffUtilization.map((st) => (
              <div key={st.staffId} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[#1F191C]">{st.name}</span>
                  <span className="font-mono tabular-nums text-[#5F5358]">
                    {st.bookedMin} / {st.capacityMin} min · {st.pct}%
                  </span>
                </div>
                <div className="h-2 w-full bg-[#F2EDE6] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2C5E49] rounded-full"
                    style={{ width: `${st.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-[#E6DDD3] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-[#7E7176]">Demo sends</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[#1F191C]">
                {report.campaignResults.sentDemo}
              </p>
            </div>
            <div>
              <p className="text-[#7E7176]">Opt-out blocked</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[#9B2C2C]">
                {report.campaignResults.suppressedOptOut}
              </p>
            </div>
            <div>
              <p className="text-[#7E7176]">Cap blocked</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[#8A5312]">
                {report.campaignResults.suppressedMonthlyCap}
              </p>
            </div>
            <div>
              <p className="text-[#7E7176]">Est. replies</p>
              <p className="font-mono text-base font-semibold tabular-nums text-[#2C5E49]">
                {report.campaignResults.estimatedReplies}
              </p>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}

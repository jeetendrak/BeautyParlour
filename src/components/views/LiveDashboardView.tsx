import React from 'react';

interface Membership {
  businessId: string;
  memberId: string;
  name: string;
  email: string;
  role: 'owner' | 'manager' | 'receptionist' | 'stylist';
}

interface LiveDashboardProps {
  business: Record<string, any>;
  member: Record<string, any>;
  dashboard: Record<string, any>;
  date: string;
  timezone: string;
  memberships: Membership[];
  selectedBusinessId: string;
  onSelectBusiness: (id: string) => void;
  onSignOut: () => void;
  onOpenSettings: () => void;
  onOpenServices: () => void;
  onOpenStaff: () => void;
  onOpenOperations: () => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
}

const money = (value: unknown) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(typeof value === 'number' && Number.isFinite(value) ? value : 0);

const safeText = (value: unknown, fallback = '—') =>
  typeof value === 'string' && value.trim() ? value : fallback;

export function LiveDashboardView(props: LiveDashboardProps) {
  const {
    business,
    member,
    dashboard,
    date,
    timezone,
    memberships,
    selectedBusinessId,
    onSelectBusiness,
    onSignOut,
    onOpenSettings,
    onOpenServices,
    onOpenStaff,
    onOpenOperations,
    loading,
    error,
    onRetry,
  } = props;

  const appointments = Array.isArray(dashboard.appointments)
    ? dashboard.appointments
    : [];
  const staff = Array.isArray(dashboard.staff) ? dashboard.staff : [];
  const notifications = Array.isArray(dashboard.notifications)
    ? dashboard.notifications
    : [];
  const reviews = Array.isArray(dashboard.reviews) ? dashboard.reviews : [];
  const isStylist = member.role === 'stylist';

  const formattedDate = date
    ? new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Date unavailable';

  return (
    <main className="min-h-screen bg-[#FAF8F5] text-[#1F191C]">
      <header className="sticky top-0 z-20 border-b border-[#E6DDD3] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div>
            <p className="font-editorial text-2xl font-semibold">BeautyParlour</p>
            <p className="mt-1 text-xs text-[#7E7176]">LIVE SALON WORKSPACE</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {memberships.length > 1 && (
              <label className="text-xs text-[#5F5358]">
                <span className="mb-1 block">Active salon</span>
                <select
                  value={selectedBusinessId}
                  onChange={event => onSelectBusiness(event.target.value)}
                  className="min-w-[180px] rounded-md border border-[#D8CEC4] bg-white px-3 py-2 text-sm text-[#261E21]"
                >
                  {memberships.map(item => (
                    <option key={item.memberId} value={item.businessId}>
                      {item.name || item.businessId}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="text-right text-xs text-[#5F5358]">
              <p>{safeText(member.name, 'Signed-in user')}</p>
              <p className="capitalize">{safeText(member.role, 'Member')}</p>
            </div>
            <button
              type="button"
              onClick={onOpenServices}
              className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs font-medium hover:bg-[#FAF8F5]"
            >
              Services &amp; Pricing
            </button>
            <button
              type="button"
              onClick={onOpenStaff}
              className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs font-medium hover:bg-[#FAF8F5]"
            >
              Staff Management
            </button>
            <button
              type="button"
              onClick={onOpenOperations}
              className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs font-medium hover:bg-[#FAF8F5]"
            >
              Salon Operations
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs font-medium hover:bg-[#FAF8F5]"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-md border border-[#D8CEC4] px-3 py-2 text-xs font-medium hover:bg-[#FAF8F5]"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-7 sm:px-8">
        <section>
          <p className="text-xs font-medium uppercase tracking-widest text-[#8A747B]">
            Salon overview · Live data
          </p>
          <h1 className="mt-2 font-editorial text-3xl font-semibold">
            {safeText(business.name, 'Salon workspace')}
          </h1>
          <p className="mt-2 text-sm text-[#6E6266]">
            {[business.address, business.city].filter(Boolean).join(', ') || 'Salon address not available'}
            {' · '}{formattedDate}{' · '}{timezone || 'Asia/Kolkata'}
          </p>
        </section>

        {loading && (
          <section className="rounded-lg border border-[#E6DDD3] bg-white p-6 text-sm text-[#5F5358]">
            Loading live salon information…
          </section>
        )}

        {error && (
          <section className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <p className="font-medium text-amber-900">Live workspace could not be loaded</p>
            <p className="mt-2 text-sm text-amber-800">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 rounded-md bg-[#261E21] px-4 py-2 text-sm text-white"
            >
              Retry
            </button>
          </section>
        )}

        {!loading && !error && (
          <>
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Metric
                label="Today's appointments"
                value={dashboard.appointmentCount ?? 0}
                note="Appointments scheduled today"
              />
              <Metric
                label="Completed appointments"
                value={dashboard.completedAppointmentCount ?? 0}
                note="Marked completed today"
              />
              <Metric
                label="Completed revenue"
                value={typeof dashboard.completedRevenueInr === 'number' && Number.isFinite(dashboard.completedRevenueInr) ? money(dashboard.completedRevenueInr) : '—'}
                note="Completed appointments only · INR"
              />
            </section>

            <section className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
              <div className="overflow-hidden rounded-lg border border-[#E6DDD3] bg-white">
                <div className="border-b border-[#E6DDD3] px-5 py-4">
                  <h2 className="text-lg font-semibold">Today's appointments</h2>
                  <p className="mt-1 text-xs text-[#7E7176]">
                    Records returned by the live workspace API
                  </p>
                </div>

                {appointments.length === 0 ? (
                  <Empty message="No appointments have been recorded for today." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className={`w-full ${isStylist ? 'min-w-[420px]' : 'min-w-[620px]'} text-left text-sm`}>
                      <thead className="bg-[#FAF8F5] text-xs text-[#7E7176]">
                        <tr>
                          <th className="px-4 py-3">Time</th>
                          <th className="px-4 py-3">{isStylist ? 'Service' : 'Customer / Service'}</th>
                          {isStylist ? (
                            <th className="px-4 py-3">Duration</th>
                          ) : (
                            <>
                              <th className="px-4 py-3">Staff</th>
                              <th className="px-4 py-3">Amount</th>
                            </>
                          )}
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E9E1]">
                        {appointments.map((item: Record<string, any>) => (
                          <tr key={item.id}>
                            <td className="whitespace-nowrap px-4 py-3">
                              {safeText(item.startTime)}
                            </td>
                            <td className="px-4 py-3">
                              {isStylist ? (
                                <p className="font-medium">{safeText(item.serviceNameSnapshot, 'Service')}</p>
                              ) : (
                                <>
                                  <p className="font-medium">{safeText(item.customerName, 'Customer')}</p>
                                  <p className="mt-1 text-xs text-[#7E7176]">
                                    {safeText(item.serviceNameSnapshot)}
                                  </p>
                                </>
                              )}
                            </td>
                            {isStylist ? (
                              <td className="px-4 py-3 text-xs">
                                {typeof item.totalDurationMin === 'number'
                                  ? `${item.totalDurationMin} min`
                                  : '—'}
                              </td>
                            ) : (
                              <>
                                <td className="px-4 py-3 text-xs">
                                  {safeText(item.staffNameSnapshot)}
                                </td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  {typeof item.totalPriceInr === 'number' && Number.isFinite(item.totalPriceInr)
                                    ? money(item.totalPriceInr)
                                    : '—'}
                                </td>
                              </>
                            )}
                            <td className="px-4 py-3">
                              <span className="rounded-full bg-[#F2EDE6] px-2 py-1 text-xs capitalize">
                                {safeText(item.status)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <section className="rounded-lg border border-[#E6DDD3] bg-white p-5">
                  <h2 className="text-lg font-semibold">Staff</h2>
                  <p className="mt-1 text-xs text-[#7E7176]">
                    Staff records available to your role
                  </p>
                  {staff.length === 0 ? (
                    <Empty message="No staff records available." />
                  ) : (
                    <ul className="mt-4 divide-y divide-[#F0E9E1]">
                      {staff.map((item: Record<string, any>) => (
                        <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-medium">{safeText(item.name, 'Staff member')}</p>
                            <p className="mt-1 text-xs text-[#7E7176]">{safeText(item.title)}</p>
                          </div>
                          <span className="text-xs text-[#5F5358]">
                            {item.active === true ? 'Active' : item.active === false ? 'Inactive' : 'Status unavailable'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-lg border border-[#E6DDD3] bg-white p-5">
                  <h2 className="text-lg font-semibold">Reminders & alerts</h2>
                  {notifications.length === 0 ? (
                    <Empty message="No notifications available for this account." />
                  ) : (
                    <ul className="mt-3 divide-y divide-[#F0E9E1]">
                      {notifications.map((item: Record<string, any>) => (
                        <li key={item.id} className="py-3">
                          <p className="text-sm font-medium">{safeText(item.title, 'Notification')}</p>
                          <p className="mt-1 text-xs leading-relaxed text-[#6E6266]">
                            {safeText(item.message, '')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="rounded-lg border border-[#E6DDD3] bg-white p-5">
                  <h2 className="text-lg font-semibold">Recent feedback</h2>
                  {reviews.length === 0 ? (
                    <Empty message="No reviews available for this account." />
                  ) : (
                    <ul className="mt-3 divide-y divide-[#F0E9E1]">
                      {reviews.map((item: Record<string, any>) => (
                        <li key={item.id} className="py-3">
                          <p className="text-sm font-medium">
                            {safeText(item.customerName, 'Customer')}
                            {typeof item.rating === 'number' ? ` · ${item.rating}/5` : ''}
                          </p>
                          <p className="mt-1 text-xs text-[#6E6266]">
                            {safeText(item.feedback, 'No written feedback')}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function Metric({ label, value, note }: { label: string; value: React.ReactNode; note: string }) {
  return (
    <section className="rounded-lg border border-[#E6DDD3] bg-white p-5">
      <p className="text-xs text-[#6E6266]">{label}</p>
      <p className="mt-3 font-mono text-2xl font-semibold tabular-nums">{value}</p>
      <p className="mt-2 text-xs text-[#8A7C80]">{note}</p>
    </section>
  );
}

function Empty({ message }: { message: string }) {
  return <p className="py-4 text-xs leading-relaxed text-[#7E7176]">{message}</p>;
}

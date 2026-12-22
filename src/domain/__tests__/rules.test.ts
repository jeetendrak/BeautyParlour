/**
 * Executable domain rule tests.
 * Run locally with: npx tsx src/domain/__tests__/rules.test.ts
 */

import assert from 'node:assert/strict';
import {
  acceptWaitlistAtomically,
  canRequestReview,
  checkAppointmentOverlap,
  computeBookingSnapshot,
  evaluateMarketingEligibility,
  evaluateWaitlistOffers,
  findIdempotentRecord,
  routeReviewRating,
} from '../rules';
import type { Appointment, Customer, ServiceItem, WaitlistEntry } from '../../types/domain';

function run(name: string, fn: () => void) {
  fn();
  console.log(`PASS  ${name}`);
}

const sampleAppointments: Appointment[] = [
  {
    id: 'appt_1',
    businessId: 'biz_a',
    customerId: 'cust_1',
    customerName: 'Neha Verma',
    customerPhone: '+919820011111',
    serviceId: 'svc_1',
    serviceNameSnapshot: 'Haircut & Blowdry',
    serviceDurationSnapshotMin: 60,
    servicePriceSnapshotInr: 1800,
    selectedAddOnIds: [],
    selectedAddOnSnapshots: [],
    totalDurationMin: 60,
    totalPriceInr: 1800,
    staffId: 'stf_1',
    staffNameSnapshot: 'Ananya',
    date: '2026-12-22',
    startTime: '11:00',
    endTime: '12:00',
    status: 'confirmed',
    source: 'whatsapp',
    notes: '',
    createdAt: '2026-12-21T10:00:00Z',
    updatedAt: '2026-12-21T10:00:00Z',
  },
  {
    id: 'appt_cancelled',
    businessId: 'biz_a',
    customerId: 'cust_2',
    customerName: 'Cancelled Guest',
    customerPhone: '+919820022222',
    serviceId: 'svc_1',
    serviceNameSnapshot: 'Haircut & Blowdry',
    serviceDurationSnapshotMin: 60,
    servicePriceSnapshotInr: 1800,
    selectedAddOnIds: [],
    selectedAddOnSnapshots: [],
    totalDurationMin: 60,
    totalPriceInr: 1800,
    staffId: 'stf_1',
    staffNameSnapshot: 'Ananya',
    date: '2026-12-22',
    startTime: '14:00',
    endTime: '15:00',
    status: 'cancelled',
    source: 'phone',
    notes: '',
    createdAt: '2026-12-21T10:00:00Z',
    updatedAt: '2026-12-21T10:00:00Z',
  },
];

run('Overlap prevention blocks colliding slot for same staff & tenant', () => {
  const res = checkAppointmentOverlap(sampleAppointments, {
    businessId: 'biz_a',
    staffId: 'stf_1',
    date: '2026-12-22',
    startTime: '11:30',
    endTime: '12:30',
  });
  assert.equal(res.hasOverlap, true);
  assert.equal(res.conflictingAppointmentId, 'appt_1');
});

run('Overlap prevention ignores cancelled slots and different tenants', () => {
  const cancelledSlot = checkAppointmentOverlap(sampleAppointments, {
    businessId: 'biz_a',
    staffId: 'stf_1',
    date: '2026-12-22',
    startTime: '14:00',
    endTime: '15:00',
  });
  assert.equal(cancelledSlot.hasOverlap, false);

  const otherTenant = checkAppointmentOverlap(sampleAppointments, {
    businessId: 'biz_b',
    staffId: 'stf_1',
    date: '2026-12-22',
    startTime: '11:00',
    endTime: '12:00',
  });
  assert.equal(otherTenant.hasOverlap, false);
});

run('Missed-call booking enforces max 1 add-on and preserves snapshots', () => {
  const svc: ServiceItem = {
    id: 'svc_1',
    businessId: 'biz_a',
    name: 'Global Colour',
    category: 'Hair',
    description: '',
    durationMin: 90,
    priceInr: 4500,
    eligibleStaffIds: ['stf_1'],
    addOns: [
      { id: 'ao_1', name: 'Olaplex Shot', durationMin: 15, priceInr: 1200, active: true },
      { id: 'ao_2', name: 'Scalp Spa', durationMin: 20, priceInr: 900, active: true },
    ],
    active: true,
    rebookIntervalDays: 45,
    createdAt: '2026-12-01T00:00:00Z',
  };

  const blocked = computeBookingSnapshot(svc, ['ao_1', 'ao_2'], 'missed_call', 1);
  assert.equal(blocked.allowed, false);

  const allowed = computeBookingSnapshot(svc, ['ao_1'], 'missed_call', 1);
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.totalDurationMin, 105);
  assert.equal(allowed.totalPriceInr, 5700);
});

run('Waitlist alerts owner when slot is < 60 min away and caps offers at top 3', () => {
  const makeEntry = (id: string, priority: number): WaitlistEntry => ({
    id,
    businessId: 'biz_a',
    customerId: `c_${id}`,
    customerName: `Guest ${id}`,
    customerPhone: '+919820000000',
    serviceId: 'svc_1',
    serviceName: 'Facial',
    preferredDate: '2026-12-22',
    preferredWindowStart: '10:00',
    preferredWindowEnd: '16:00',
    status: 'waiting',
    priority,
    offerHistory: [],
    notes: '',
    createdAt: `2026-12-21T0${priority}:00:00Z`,
  });

  const list = [makeEntry('1', 1), makeEntry('2', 2), makeEntry('3', 3), makeEntry('4', 4)];
  const urgent = evaluateWaitlistOffers(
    list,
    { businessId: 'biz_a', serviceId: 'svc_1', staffId: 'stf_1', date: '2026-12-22', startTime: '12:00', endTime: '13:00' },
    45,
    { waitlistMinSlotLeadMin: 60, waitlistMaxBatchSize: 3, waitlistOfferWindowMin: 30 }
  );
  assert.equal(urgent.mode, 'alert_owner');

  const batch = evaluateWaitlistOffers(
    list,
    { businessId: 'biz_a', serviceId: 'svc_1', staffId: 'stf_1', date: '2026-12-22', startTime: '12:00', endTime: '13:00' },
    180,
    { waitlistMinSlotLeadMin: 60, waitlistMaxBatchSize: 3, waitlistOfferWindowMin: 30 }
  );
  assert.equal(batch.mode, 'offer_batch');
  assert.deepEqual(batch.matchedEntryIds, ['1', '2', '3']);
});

run('Atomic waitlist acceptance lets first valid guest win and supersedes siblings', () => {
  const slot = {
    date: '2026-12-22',
    startTime: '15:00',
    endTime: '16:00',
    staffId: 'stf_1',
    staffName: 'Ananya',
    offeredAt: '2026-12-21T10:00:00Z',
    expiresAt: '2026-12-21T10:30:00Z',
  };
  const offered: WaitlistEntry[] = ['w1', 'w2'].map((id) => ({
    id,
    businessId: 'biz_a',
    customerId: `c_${id}`,
    customerName: `Guest ${id}`,
    customerPhone: '+919820000001',
    serviceId: 'svc_1',
    serviceName: 'Facial',
    preferredDate: '2026-12-22',
    preferredWindowStart: '14:00',
    preferredWindowEnd: '17:00',
    status: 'offered',
    priority: 1,
    offeredSlot: slot,
    offerHistory: [{ customerId: `c_${id}`, customerName: `Guest ${id}`, offeredAt: slot.offeredAt, expiresAt: slot.expiresAt, response: 'pending' }],
    notes: '',
    createdAt: '2026-12-21T08:00:00Z',
  }));

  const first = acceptWaitlistAtomically(offered, 'w1', '2026-12-21T10:12:00Z');
  assert.equal(first.ok, true);
  assert.equal(first.updatedEntries.find((e) => e.id === 'w1')?.status, 'booked');
  assert.equal(first.updatedEntries.find((e) => e.id === 'w2')?.status, 'expired');

  const second = acceptWaitlistAtomically(first.updatedEntries, 'w2', '2026-12-21T10:14:00Z');
  assert.equal(second.ok, false);
});

run('Consent suppression blocks opted-out, missing consent, and monthly cap', () => {
  const baseCustomer: Customer = {
    id: 'c1',
    businessId: 'biz_a',
    name: 'Priya',
    phone: '+919820033333',
    email: '',
    tags: [],
    preferences: '',
    marketingConsent: 'opted_out',
    marketingMessagesThisMonth: 0,
    totalVisits: 1,
    totalSpentInr: 1000,
    createdAt: '2026-12-01T00:00:00Z',
  };

  assert.equal(evaluateMarketingEligibility(baseCustomer, 2).eligible, false);
  assert.equal(evaluateMarketingEligibility({ ...baseCustomer, marketingConsent: 'pending' }, 2).reason, 'consent_missing');
  assert.equal(
    evaluateMarketingEligibility({ ...baseCustomer, marketingConsent: 'opted_in', marketingMessagesThisMonth: 2 }, 2).reason,
    'monthly_cap_reached'
  );
  assert.equal(
    evaluateMarketingEligibility({ ...baseCustomer, marketingConsent: 'opted_in', marketingMessagesThisMonth: 1 }, 2).eligible,
    true
  );
});

run('Review frequency enforces 2h post-visit delay, 90d cooldown, and star routing', () => {
  assert.equal(
    canRequestReview({ lastReviewRequestAt: '2026-11-01T10:00:00Z' }, '2026-12-21T06:00:00Z', '2026-12-21T10:00:00Z').allowed,
    false
  );
  assert.equal(
    canRequestReview({ lastReviewRequestAt: '2026-08-01T10:00:00Z' }, '2026-12-21T09:00:00Z', '2026-12-21T10:00:00Z').allowed,
    false
  );
  assert.equal(
    canRequestReview({ lastReviewRequestAt: '2026-08-01T10:00:00Z' }, '2026-12-21T07:00:00Z', '2026-12-21T10:00:00Z').allowed,
    true
  );
  assert.equal(routeReviewRating(5), 'google_redirect');
  assert.equal(routeReviewRating(3), 'private_alert');
});

run('Idempotency lookup returns existing record scoped by tenant & operation', () => {
  const keys = [
    { key: 'req-abc', businessId: 'biz_a', operation: 'booking.create', resultId: 'appt_99', createdAt: '2026-12-21T10:00:00Z' },
  ];
  assert.equal(findIdempotentRecord(keys, 'biz_a', 'booking.create', 'req-abc')?.resultId, 'appt_99');
  assert.equal(findIdempotentRecord(keys, 'biz_b', 'booking.create', 'req-abc'), undefined);
});

console.log('\nAll 8 BeautyParlour domain rule tests passed.');

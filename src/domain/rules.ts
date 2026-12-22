/**
 * Pure Domain Business Logic — testable in isolation with zero React/DOM dependencies.
 * Note: In production, authoritative enforcement MUST live on the server/Firebase Functions.
 */

import type {
  Appointment,
  AppointmentSource,
  BusinessSettings,
  Customer,
  IdempotencyRecord,
  ReviewRecord,
  ServiceItem,
  WaitlistEntry,
} from '../types/domain';
import { minutesToTime, timeToMinutes } from '../utils/format';

export interface OverlapCheckResult {
  hasOverlap: boolean;
  conflictingAppointmentId?: string;
  reason?: string;
}

/**
 * Prevents double-booking for the same staff member on the same date, including optional buffer.
 * Cancelled and no-show appointments release the slot.
 */
export function checkAppointmentOverlap(
  existing: Appointment[],
  candidate: {
    businessId: string;
    excludeId?: string;
    staffId: string;
    date: string;
    startTime: string;
    endTime: string;
  },
  bufferMinutes = 0
): OverlapCheckResult {
  const candStart = timeToMinutes(candidate.startTime);
  const candEnd = timeToMinutes(candidate.endTime);

  if (candEnd <= candStart) {
    return { hasOverlap: true, reason: 'End time must be after start time.' };
  }

  for (const appt of existing) {
    if (appt.businessId !== candidate.businessId) continue;
    if (candidate.excludeId && appt.id === candidate.excludeId) continue;
    if (appt.staffId !== candidate.staffId) continue;
    if (appt.date !== candidate.date) continue;
    if (appt.status === 'cancelled' || appt.status === 'no_show') continue;

    const aStart = timeToMinutes(appt.startTime) - bufferMinutes;
    const aEnd = timeToMinutes(appt.endTime) + bufferMinutes;

    if (candStart < aEnd && candEnd > aStart) {
      return {
        hasOverlap: true,
        conflictingAppointmentId: appt.id,
        reason: `Overlaps with ${appt.customerName} (${appt.startTime}–${appt.endTime}).`,
      };
    }
  }

  return { hasOverlap: false };
}

/**
 * Missed-call booking rule: allow at most 1 add-on (configurable via settings.missedCallMaxAddOns)
 * and preserve immutable duration/price snapshots.
 */
export function computeBookingSnapshot(
  service: ServiceItem,
  selectedAddOnIds: string[],
  source: AppointmentSource,
  maxMissedCallAddOns = 1
): {
  allowed: boolean;
  error?: string;
  selectedAddOnSnapshots: Array<{ id: string; name: string; durationMin: number; priceInr: number }>;
  totalDurationMin: number;
  totalPriceInr: number;
} {
  const uniqueIds = Array.from(new Set(selectedAddOnIds));
  if (source === 'missed_call' && uniqueIds.length > maxMissedCallAddOns) {
    return {
      allowed: false,
      error: `Missed-call bookings may include at most ${maxMissedCallAddOns} add-on.`,
      selectedAddOnSnapshots: [],
      totalDurationMin: service.durationMin,
      totalPriceInr: service.priceInr,
    };
  }

  const snapshots = uniqueIds
    .map((id) => service.addOns.find((a) => a.id === id && a.active))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((a) => ({
      id: a.id,
      name: a.name,
      durationMin: a.durationMin,
      priceInr: a.priceInr,
    }));

  const addOnMin = snapshots.reduce((sum, a) => sum + a.durationMin, 0);
  const addOnPrice = snapshots.reduce((sum, a) => sum + a.priceInr, 0);

  return {
    allowed: true,
    selectedAddOnSnapshots: snapshots,
    totalDurationMin: service.durationMin + addOnMin,
    totalPriceInr: service.priceInr + addOnPrice,
  };
}

export function computeEndTime(startTime: string, totalDurationMin: number): string {
  return minutesToTime(timeToMinutes(startTime) + totalDurationMin);
}

/**
 * Waitlist slot opening decision:
 * - If slot starts less than minLeadMinutes (60 min) away -> alert owner instead of offering.
 * - Otherwise select up to maxBatchSize (3) waiting entries matching service/date/staff/window.
 */
export function evaluateWaitlistOffers(
  entries: WaitlistEntry[],
  openedSlot: {
    businessId: string;
    serviceId: string;
    staffId: string;
    date: string;
    startTime: string;
    endTime: string;
  },
  minutesUntilSlotStart: number,
  settings: Pick<BusinessSettings, 'waitlistMinSlotLeadMin' | 'waitlistMaxBatchSize' | 'waitlistOfferWindowMin'>
): {
  mode: 'alert_owner' | 'offer_batch' | 'no_match';
  reason: string;
  matchedEntryIds: string[];
} {
  if (minutesUntilSlotStart < settings.waitlistMinSlotLeadMin) {
    return {
      mode: 'alert_owner',
      reason: `Slot starts in ${minutesUntilSlotStart} min (< ${settings.waitlistMinSlotLeadMin} min). Alert owner instead of automated waitlist offer.`,
      matchedEntryIds: [],
    };
  }

  const slotStartMin = timeToMinutes(openedSlot.startTime);
  const matches = entries
    .filter((e) => {
      if (e.businessId !== openedSlot.businessId) return false;
      if (e.status !== 'waiting') return false;
      if (e.serviceId !== openedSlot.serviceId) return false;
      if (e.preferredDate !== openedSlot.date) return false;
      if (e.preferredStaffId && e.preferredStaffId !== openedSlot.staffId) return false;
      const winStart = timeToMinutes(e.preferredWindowStart);
      const winEnd = timeToMinutes(e.preferredWindowEnd);
      return slotStartMin >= winStart && slotStartMin <= winEnd;
    })
    .sort((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))
    .slice(0, settings.waitlistMaxBatchSize);

  if (matches.length === 0) {
    return {
      mode: 'no_match',
      reason: 'No waiting customers match this service, date, staff, and time window.',
      matchedEntryIds: [],
    };
  }

  return {
    mode: 'offer_batch',
    reason: `Offered to top ${matches.length} matching customer(s) with a ${settings.waitlistOfferWindowMin}-minute response window.`,
    matchedEntryIds: matches.map((m) => m.id),
  };
}

/**
 * Atomic waitlist acceptance simulation:
 * Only the first valid non-expired 'offered' entry for a given slot wins.
 * Sibling 'offered' entries for the same slot become 'expired' (superseded).
 */
export function acceptWaitlistAtomically(
  entries: WaitlistEntry[],
  entryId: string,
  nowIso: string
): {
  ok: boolean;
  reason?: string;
  updatedEntries: WaitlistEntry[];
  winner?: WaitlistEntry;
} {
  const target = entries.find((e) => e.id === entryId);
  if (!target) {
    return { ok: false, reason: 'Waitlist entry not found.', updatedEntries: entries };
  }
  if (target.status !== 'offered' || !target.offeredSlot) {
    return {
      ok: false,
      reason: `Cannot accept entry in status "${target.status}".`,
      updatedEntries: entries,
    };
  }
  if (new Date(nowIso).getTime() > new Date(target.offeredSlot.expiresAt).getTime()) {
    const expiredList = entries.map((e) =>
      e.id === entryId ? { ...e, status: 'expired' as const } : e
    );
    return {
      ok: false,
      reason: 'Offer window (30 min) has expired.',
      updatedEntries: expiredList,
    };
  }

  const slotKey = `${target.businessId}|${target.offeredSlot.date}|${target.offeredSlot.startTime}|${target.offeredSlot.staffId}`;

  let winner: WaitlistEntry | undefined;
  const updatedEntries = entries.map((e) => {
    if (e.id === entryId) {
      const updated: WaitlistEntry = {
        ...e,
        status: 'booked',
        offerHistory: e.offerHistory.map((oh, idx) =>
          idx === e.offerHistory.length - 1 ? { ...oh, response: 'accepted' as const } : oh
        ),
      };
      winner = updated;
      return updated;
    }
    if (e.status === 'offered' && e.offeredSlot) {
      const otherKey = `${e.businessId}|${e.offeredSlot.date}|${e.offeredSlot.startTime}|${e.offeredSlot.staffId}`;
      if (otherKey === slotKey) {
        return {
          ...e,
          status: 'expired' as const,
          offerHistory: e.offerHistory.map((oh, idx) =>
            idx === e.offerHistory.length - 1 ? { ...oh, response: 'superseded' as const } : oh
          ),
        };
      }
    }
    return e;
  });

  return { ok: true, updatedEntries, winner };
}

/**
 * Marketing eligibility & STOP suppression check.
 */
export function evaluateMarketingEligibility(
  customer: Customer,
  monthlyCap = 2
): {
  eligible: boolean;
  reason?: 'opted_out' | 'consent_missing' | 'monthly_cap_reached';
  message: string;
} {
  if (customer.marketingConsent === 'opted_out' || customer.optedOutAt) {
    return {
      eligible: false,
      reason: 'opted_out',
      message: 'Suppressed: customer opted out (STOP).',
    };
  }
  if (customer.marketingConsent !== 'opted_in') {
    return {
      eligible: false,
      reason: 'consent_missing',
      message: 'Suppressed: explicit marketing consent not recorded.',
    };
  }
  if (customer.marketingMessagesThisMonth >= monthlyCap) {
    return {
      eligible: false,
      reason: 'monthly_cap_reached',
      message: `Suppressed: monthly cap reached (${customer.marketingMessagesThisMonth}/${monthlyCap}).`,
    };
  }
  return {
    eligible: true,
    message: `Eligible (${customer.marketingMessagesThisMonth}/${monthlyCap} sent this month).`,
  };
}

/**
 * Review request frequency enforcement:
 * - Wait 2 hours after completion
 * - Max 1 request per customer per 90 days
 */
export function canRequestReview(
  customer: Pick<Customer, 'lastReviewRequestAt'>,
  completedAtIso: string | undefined,
  nowIso: string,
  delayHours = 2,
  cooldownDays = 90
): { allowed: boolean; reason: string } {
  const nowMs = new Date(nowIso).getTime();

  if (customer.lastReviewRequestAt) {
    const lastMs = new Date(customer.lastReviewRequestAt).getTime();
    const diffDays = (nowMs - lastMs) / (1000 * 60 * 60 * 24);
    if (diffDays < cooldownDays) {
      return {
        allowed: false,
        reason: `Cooldown active: last review requested ${Math.floor(diffDays)} day(s) ago (limit: 1 per ${cooldownDays} days).`,
      };
    }
  }

  if (completedAtIso) {
    const completedMs = new Date(completedAtIso).getTime();
    const diffHours = (nowMs - completedMs) / (1000 * 60 * 60);
    if (diffHours < delayHours) {
      return {
        allowed: false,
        reason: `Waiting for post-visit delay (${diffHours.toFixed(1)}h elapsed of ${delayHours}h).`,
      };
    }
  }

  return { allowed: true, reason: 'Eligible for review request.' };
}

export function routeReviewRating(rating: number): ReviewRecord['route'] {
  return rating >= 4 ? 'google_redirect' : 'private_alert';
}

/**
 * Idempotency helper to prevent duplicate critical mutations.
 */
export function findIdempotentRecord(
  records: IdempotencyRecord[],
  businessId: string,
  operation: string,
  key?: string
): IdempotencyRecord | undefined {
  if (!key || !key.trim()) return undefined;
  return records.find(
    (r) => r.businessId === businessId && r.operation === operation && r.key === key.trim()
  );
}

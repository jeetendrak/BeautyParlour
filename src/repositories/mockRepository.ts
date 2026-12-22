/**
 * LocalStorage-backed MockSalonRepository.
 * Implements tenant isolation, overlap checks, idempotency keys, atomic waitlist acceptance,
 * consent/STOP suppression, review cooldown, transactional outbox events, and audit logs.
 */

import { createSeedDatabase } from '../data/mockSeed';
import {
  acceptWaitlistAtomically,
  canRequestReview,
  checkAppointmentOverlap,
  computeBookingSnapshot,
  computeEndTime,
  evaluateMarketingEligibility,
  evaluateWaitlistOffers,
  findIdempotentRecord,
  routeReviewRating,
} from '../domain/rules';
import type {
  ApiEnvelope,
  Appointment,
  Business,
  BusinessSettings,
  Customer,
  Member,
  Role,
  ServiceItem,
  StaffMember,
  TenantDatabase,
  WaitlistEntry,
  WorkflowId,
} from '../types/domain';
import { createDemoId } from '../utils/format';
import type {
  ActorContext,
  CreateBookingPayload,
  SalonRepository,
  UpdateBookingPayload,
} from './interfaces';

const STORAGE_KEY = 'beautyparlour_demo_db_v1';

function ok<T>(data: T, opts?: { idempotencyKey?: string; replayed?: boolean }): ApiEnvelope<T> {
  return {
    ok: true,
    data,
    meta: {
      requestId: createDemoId('req'),
      timestamp: new Date().toISOString(),
      mode: 'demo',
      idempotencyKey: opts?.idempotencyKey,
      replayed: opts?.replayed,
    },
  };
}

function fail<T>(code: string, message: string, details?: Record<string, unknown>): ApiEnvelope<T> {
  return {
    ok: false,
    error: { code, message, details },
    meta: {
      requestId: createDemoId('req'),
      timestamp: new Date().toISOString(),
      mode: 'demo',
    },
  };
}

function appendAudit(
  db: TenantDatabase,
  businessId: string,
  actor: ActorContext,
  action: string,
  entityType: string,
  entityId: string,
  details: string
) {
  db.auditLogs.unshift({
    id: createDemoId('aud'),
    businessId,
    actorName: actor.name,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    details,
    timestamp: new Date().toISOString(),
  });
}

function emitOutbox(
  db: TenantDatabase,
  businessId: string,
  eventType: TenantDatabase['events'][number]['eventType'],
  payloadSummary: string,
  idempotencyKey: string
) {
  const now = new Date().toISOString();
  db.events.unshift({
    id: createDemoId('evt'),
    businessId,
    eventType,
    payloadSummary,
    status: 'pending',
    attempts: 0,
    maxAttempts: 3,
    idempotencyKey,
    createdAt: now,
    updatedAt: now,
  });
}

export class MockSalonRepository implements SalonRepository {
  readonly mode = 'demo' as const;

  loadDatabase(): TenantDatabase {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TenantDatabase;
        if (parsed && Array.isArray(parsed.businesses) && parsed.businesses.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fall back to fresh seed if localStorage is unavailable or corrupted
    }
    const seed = createSeedDatabase();
    this.saveDatabase(seed);
    return seed;
  }

  saveDatabase(db: TenantDatabase): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }

  resetDemoData(): TenantDatabase {
    const seed = createSeedDatabase();
    this.saveDatabase(seed);
    return seed;
  }

  private getSettings(db: TenantDatabase, businessId: string): BusinessSettings {
    const found = db.settings.find((s) => s.businessId === businessId);
    if (found) return found;
    return {
      id: `set_${businessId}`,
      businessId,
      bookingLeadTimeMin: 30,
      cancellationWindowHours: 4,
      bufferBetweenAppointmentsMin: 10,
      waitlistOfferWindowMin: 30,
      waitlistMinSlotLeadMin: 60,
      waitlistMaxBatchSize: 3,
      missedCallMaxAddOns: 1,
      marketingCapPerMonth: 2,
      inactivityWinbackDays: 60,
      birthdaySendTime: '09:00',
      winbackSendTime: '11:00',
      reviewDelayHours: 2,
      reviewCooldownDays: 90,
      weeklyReportDay: 'Monday',
      weeklyReportTime: '10:00',
      requireConsentForMarketing: true,
      autoSuppressOnStop: true,
    };
  }

  createAppointment(
    businessId: string,
    payload: CreateBookingPayload,
    actor: ActorContext
  ): ApiEnvelope<Appointment> {
    const db = this.loadDatabase();
    const settings = this.getSettings(db, businessId);

    // Idempotency replay check
    const existingKey = findIdempotentRecord(
      db.idempotencyKeys,
      businessId,
      'booking.create',
      payload.idempotencyKey
    );
    if (existingKey) {
      const prior = db.appointments.find((a) => a.id === existingKey.resultId && a.businessId === businessId);
      if (prior) return ok(prior, { idempotencyKey: existingKey.key, replayed: true });
    }

    const service = db.services.find((s) => s.id === payload.serviceId && s.businessId === businessId);
    if (!service) return fail('SERVICE_NOT_FOUND', 'Selected service does not belong to this salon.');

    const staff = db.staff.find((s) => s.id === payload.staffId && s.businessId === businessId);
    if (!staff) return fail('STAFF_NOT_FOUND', 'Selected staff member does not belong to this salon.');

    if (!service.eligibleStaffIds.includes(staff.id)) {
      return fail('STAFF_NOT_ELIGIBLE', `${staff.name} is not eligible for ${service.name}.`);
    }

    const snapshot = computeBookingSnapshot(
      service,
      payload.selectedAddOnIds,
      payload.source,
      settings.missedCallMaxAddOns
    );
    if (!snapshot.allowed) return fail('ADDON_LIMIT_EXCEEDED', snapshot.error || 'Add-on limit exceeded.');

    const endTime = computeEndTime(payload.startTime, snapshot.totalDurationMin);
    const overlap = checkAppointmentOverlap(
      db.appointments,
      {
        businessId,
        staffId: staff.id,
        date: payload.date,
        startTime: payload.startTime,
        endTime,
      },
      settings.bufferBetweenAppointmentsMin
    );
    if (overlap.hasOverlap) {
      return fail('SLOT_OVERLAP', overlap.reason || 'Selected slot overlaps another booking.');
    }

    // Match or create CRM customer profile
    let customerId = payload.customerId;
    if (!customerId) {
      const normalizedPhone = payload.customerPhone.replace(/[\s-]/g, '');
      const existingCustomer = db.customers.find(
        (c) => c.businessId === businessId && c.phone.replace(/[\s-]/g, '') === normalizedPhone
      );
      if (existingCustomer) {
        customerId = existingCustomer.id;
      } else {
        const newCust: Customer = {
          id: createDemoId('cust'),
          businessId,
          name: payload.customerName.trim(),
          phone: normalizedPhone.startsWith('+') ? normalizedPhone : `+91${normalizedPhone}`,
          email: '',
          tags: ['New'],
          preferences: '',
          marketingConsent: 'pending',
          marketingMessagesThisMonth: 0,
          totalVisits: 0,
          totalSpentInr: 0,
          createdAt: new Date().toISOString(),
        };
        db.customers.unshift(newCust);
        customerId = newCust.id;
      }
    }

    const now = new Date().toISOString();
    const idempotencyKey = payload.idempotencyKey?.trim() || createDemoId('idem');
    const appointment: Appointment = {
      id: createDemoId('appt'),
      businessId,
      customerId,
      customerName: payload.customerName.trim(),
      customerPhone: payload.customerPhone.trim(),
      serviceId: service.id,
      serviceNameSnapshot: service.name,
      serviceDurationSnapshotMin: service.durationMin,
      servicePriceSnapshotInr: service.priceInr,
      selectedAddOnIds: snapshot.selectedAddOnSnapshots.map((a) => a.id),
      selectedAddOnSnapshots: snapshot.selectedAddOnSnapshots,
      totalDurationMin: snapshot.totalDurationMin,
      totalPriceInr: snapshot.totalPriceInr,
      staffId: staff.id,
      staffNameSnapshot: staff.name,
      date: payload.date,
      startTime: payload.startTime,
      endTime,
      status: 'confirmed',
      source: payload.source,
      notes: payload.notes.trim(),
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    };

    db.appointments.unshift(appointment);
    db.idempotencyKeys.unshift({
      key: idempotencyKey,
      businessId,
      operation: 'booking.create',
      resultId: appointment.id,
      createdAt: now,
    });
    emitOutbox(
      db,
      businessId,
      'booking.created',
      `${appointment.id} · ${appointment.customerName} · ${appointment.serviceNameSnapshot}`,
      `evt_booking_created_${appointment.id}`
    );
    appendAudit(
      db,
      businessId,
      actor,
      'booking.created',
      'appointment',
      appointment.id,
      `${appointment.customerName} booked ${appointment.serviceNameSnapshot} with ${staff.name} (${appointment.date} ${appointment.startTime}, source: ${appointment.source}).`
    );

    this.saveDatabase(db);
    return ok(appointment, { idempotencyKey });
  }

  updateAppointment(
    businessId: string,
    payload: UpdateBookingPayload,
    actor: ActorContext
  ): ApiEnvelope<Appointment> {
    const db = this.loadDatabase();
    const settings = this.getSettings(db, businessId);
    const idx = db.appointments.findIndex((a) => a.id === payload.id && a.businessId === businessId);
    if (idx === -1) return fail('BOOKING_NOT_FOUND', 'Appointment not found in this salon.');

    const service = db.services.find((s) => s.id === payload.serviceId && s.businessId === businessId);
    const staff = db.staff.find((s) => s.id === payload.staffId && s.businessId === businessId);
    if (!service || !staff) return fail('REFERENCE_NOT_FOUND', 'Service or staff member not found.');

    const snapshot = computeBookingSnapshot(
      service,
      payload.selectedAddOnIds,
      payload.source,
      settings.missedCallMaxAddOns
    );
    if (!snapshot.allowed) return fail('ADDON_LIMIT_EXCEEDED', snapshot.error || 'Add-on limit exceeded.');

    const endTime = computeEndTime(payload.startTime, snapshot.totalDurationMin);
    const overlap = checkAppointmentOverlap(
      db.appointments,
      {
        businessId,
        excludeId: payload.id,
        staffId: staff.id,
        date: payload.date,
        startTime: payload.startTime,
        endTime,
      },
      settings.bufferBetweenAppointmentsMin
    );
    if (overlap.hasOverlap) return fail('SLOT_OVERLAP', overlap.reason || 'Overlapping appointment.');

    const updated: Appointment = {
      ...db.appointments[idx],
      customerName: payload.customerName.trim(),
      customerPhone: payload.customerPhone.trim(),
      serviceId: service.id,
      serviceNameSnapshot: service.name,
      serviceDurationSnapshotMin: service.durationMin,
      servicePriceSnapshotInr: service.priceInr,
      selectedAddOnIds: snapshot.selectedAddOnSnapshots.map((a) => a.id),
      selectedAddOnSnapshots: snapshot.selectedAddOnSnapshots,
      totalDurationMin: snapshot.totalDurationMin,
      totalPriceInr: snapshot.totalPriceInr,
      staffId: staff.id,
      staffNameSnapshot: staff.name,
      date: payload.date,
      startTime: payload.startTime,
      endTime,
      source: payload.source,
      notes: payload.notes.trim(),
      updatedAt: new Date().toISOString(),
    };

    db.appointments[idx] = updated;
    appendAudit(
      db,
      businessId,
      actor,
      'booking.updated',
      'appointment',
      updated.id,
      `Rescheduled/edited ${updated.customerName} to ${updated.date} ${updated.startTime}–${updated.endTime}.`
    );
    this.saveDatabase(db);
    return ok(updated);
  }

  transitionAppointmentStatus(
    businessId: string,
    appointmentId: string,
    status: Appointment['status'],
    actor: ActorContext
  ): ApiEnvelope<Appointment> {
    const db = this.loadDatabase();
    const idx = db.appointments.findIndex((a) => a.id === appointmentId && a.businessId === businessId);
    if (idx === -1) return fail('BOOKING_NOT_FOUND', 'Appointment not found.');

    const now = new Date().toISOString();
    const prev = db.appointments[idx];
    const updated: Appointment = {
      ...prev,
      status,
      updatedAt: now,
      completedAt: status === 'completed' ? now : prev.completedAt,
    };
    db.appointments[idx] = updated;

    if (status === 'completed') {
      // Update customer stats
      const cIdx = db.customers.findIndex((c) => c.id === updated.customerId && c.businessId === businessId);
      if (cIdx !== -1) {
        db.customers[cIdx] = {
          ...db.customers[cIdx],
          lastVisitDate: updated.date,
          totalVisits: db.customers[cIdx].totalVisits + (prev.status !== 'completed' ? 1 : 0),
          totalSpentInr: db.customers[cIdx].totalSpentInr + (prev.status !== 'completed' ? updated.totalPriceInr : 0),
        };
      }
      // Queue review check (2 hours post-completion)
      const hasReview = db.reviews.some((r) => r.appointmentId === updated.id);
      if (!hasReview) {
        db.reviews.unshift({
          id: createDemoId('rev'),
          businessId,
          appointmentId: updated.id,
          customerId: updated.customerId,
          customerName: updated.customerName,
          serviceName: updated.serviceNameSnapshot,
          route: 'pending_send',
          scheduledFor: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
          ownerAlerted: false,
        });
      }
      emitOutbox(
        db,
        businessId,
        'booking.completed',
        `${updated.id} · ${updated.customerName} completed`,
        `evt_completed_${updated.id}`
      );
    } else if (status === 'cancelled') {
      emitOutbox(
        db,
        businessId,
        'waitlist.slot_opened',
        `Slot opened from cancel: ${updated.date} ${updated.startTime} (${updated.staffNameSnapshot})`,
        `evt_slot_opened_${updated.id}`
      );
    } else if (status === 'no_show') {
      emitOutbox(
        db,
        businessId,
        'booking.no_show',
        `${updated.id} · ${updated.customerName} marked no-show`,
        `evt_noshow_${updated.id}`
      );
    }

    appendAudit(
      db,
      businessId,
      actor,
      `booking.${status}`,
      'appointment',
      updated.id,
      `Changed status from ${prev.status} to ${status} for ${updated.customerName}.`
    );
    this.saveDatabase(db);
    return ok(updated);
  }

  addWaitlistEntry(
    businessId: string,
    entry: Omit<WaitlistEntry, 'id' | 'businessId' | 'status' | 'offerHistory' | 'createdAt'>,
    actor: ActorContext
  ): ApiEnvelope<WaitlistEntry> {
    const db = this.loadDatabase();
    const record: WaitlistEntry = {
      ...entry,
      id: createDemoId('wl'),
      businessId,
      status: 'waiting',
      offerHistory: [],
      createdAt: new Date().toISOString(),
    };
    db.waitlist.unshift(record);
    appendAudit(db, businessId, actor, 'waitlist.added', 'waitlist', record.id, `Added ${record.customerName} for ${record.serviceName}.`);
    this.saveDatabase(db);
    return ok(record);
  }

  simulateSlotOpening(
    businessId: string,
    slot: {
      serviceId: string;
      staffId: string;
      date: string;
      startTime: string;
      endTime: string;
      minutesUntilStart: number;
    },
    actor: ActorContext
  ): ApiEnvelope<{ mode: 'alert_owner' | 'offer_batch' | 'no_match'; reason: string; matchedIds: string[] }> {
    const db = this.loadDatabase();
    const settings = this.getSettings(db, businessId);
    const staff = db.staff.find((s) => s.id === slot.staffId && s.businessId === businessId);
    if (!staff) return fail('STAFF_NOT_FOUND', 'Staff member not found.');

    const decision = evaluateWaitlistOffers(
      db.waitlist,
      {
        businessId,
        serviceId: slot.serviceId,
        staffId: slot.staffId,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
      },
      slot.minutesUntilStart,
      settings
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + settings.waitlistOfferWindowMin * 60 * 1000).toISOString();

    if (decision.mode === 'alert_owner') {
      db.notifications.unshift({
        id: createDemoId('ntf'),
        businessId,
        severity: 'urgent',
        title: 'Urgent slot opening (< 1 hour away)',
        message: `${slot.date} ${slot.startTime} with ${staff.name}. ${decision.reason}`,
        category: 'waitlist',
        read: false,
        createdAt: now.toISOString(),
      });
    } else if (decision.mode === 'offer_batch') {
      db.waitlist = db.waitlist.map((w) => {
        if (!decision.matchedEntryIds.includes(w.id)) return w;
        return {
          ...w,
          status: 'offered',
          offeredSlot: {
            date: slot.date,
            startTime: slot.startTime,
            endTime: slot.endTime,
            staffId: staff.id,
            staffName: staff.name,
            offeredAt: now.toISOString(),
            expiresAt,
          },
          offerHistory: [
            ...w.offerHistory,
            {
              customerId: w.customerId,
              customerName: w.customerName,
              offeredAt: now.toISOString(),
              expiresAt,
              response: 'pending',
            },
          ],
        };
      });
      emitOutbox(
        db,
        businessId,
        'waitlist.slot_opened',
        `Offered ${slot.date} ${slot.startTime} to ${decision.matchedEntryIds.length} waiting guests (30m window)`,
        createDemoId('evt_wl_offer')
      );
    }

    db.automationLogs.unshift({
      id: createDemoId('alog'),
      businessId,
      workflowId: 'BP-02',
      action: `waitlist.${decision.mode}`,
      status: 'demo_simulated',
      summary: decision.reason,
      attempts: 1,
      timestamp: now.toISOString(),
    });
    appendAudit(db, businessId, actor, `waitlist.${decision.mode}`, 'waitlist', slot.serviceId, decision.reason);
    this.saveDatabase(db);
    return ok({ mode: decision.mode, reason: decision.reason, matchedIds: decision.matchedEntryIds });
  }

  acceptWaitlistOffer(
    businessId: string,
    entryId: string,
    actor: ActorContext
  ): ApiEnvelope<{ waitlist: WaitlistEntry; appointment: Appointment }> {
    const db = this.loadDatabase();
    const res = acceptWaitlistAtomically(
      db.waitlist.filter((w) => w.businessId === businessId),
      entryId,
      new Date().toISOString()
    );
    if (!res.ok || !res.winner || !res.winner.offeredSlot) {
      return fail('WAITLIST_ACCEPT_FAILED', res.reason || 'Could not accept waitlist offer.');
    }

    const otherTenantEntries = db.waitlist.filter((w) => w.businessId !== businessId);
    db.waitlist = [...res.updatedEntries, ...otherTenantEntries];
    this.saveDatabase(db);

    const slot = res.winner.offeredSlot;
    const bookingRes = this.createAppointment(
      businessId,
      {
        customerId: res.winner.customerId,
        customerName: res.winner.customerName,
        customerPhone: res.winner.customerPhone,
        serviceId: res.winner.serviceId,
        selectedAddOnIds: [],
        staffId: slot.staffId,
        date: slot.date,
        startTime: slot.startTime,
        source: 'waitlist',
        notes: 'Booked via atomic waitlist acceptance simulation.',
        idempotencyKey: `wl_accept_${res.winner.id}`,
      },
      actor
    );
    if (!bookingRes.ok || !bookingRes.data) {
      return fail(bookingRes.error?.code || 'BOOKING_FAILED', bookingRes.error?.message || 'Booking creation failed.');
    }

    const dbAfter = this.loadDatabase();
    emitOutbox(
      dbAfter,
      businessId,
      'waitlist.accepted',
      `${res.winner.customerName} won slot ${slot.date} ${slot.startTime}; sibling offers expired.`,
      `evt_wl_accept_${res.winner.id}`
    );
    this.saveDatabase(dbAfter);

    return ok({ waitlist: res.winner, appointment: bookingRes.data });
  }

  upsertCustomer(
    businessId: string,
    customer: Omit<Customer, 'id' | 'businessId' | 'createdAt' | 'totalVisits' | 'totalSpentInr' | 'marketingMessagesThisMonth'> & { id?: string },
    actor: ActorContext
  ): ApiEnvelope<Customer> {
    const db = this.loadDatabase();
    const now = new Date().toISOString();
    if (customer.id) {
      const idx = db.customers.findIndex((c) => c.id === customer.id && c.businessId === businessId);
      if (idx === -1) return fail('CUSTOMER_NOT_FOUND', 'Customer not found.');
      const updated: Customer = { ...db.customers[idx], ...customer, id: customer.id };
      db.customers[idx] = updated;
      appendAudit(db, businessId, actor, 'customer.updated', 'customer', updated.id, `Updated CRM profile for ${updated.name}.`);
      this.saveDatabase(db);
      return ok(updated);
    }

    const created: Customer = {
      ...customer,
      id: createDemoId('cust'),
      businessId,
      marketingMessagesThisMonth: 0,
      totalVisits: 0,
      totalSpentInr: 0,
      createdAt: now,
    };
    db.customers.unshift(created);
    db.consentLogs.unshift({
      id: createDemoId('cl'),
      businessId,
      customerId: created.id,
      action: created.marketingConsent === 'opted_in' ? 'opt_in' : created.marketingConsent === 'opted_out' ? 'opt_out' : 'renewed',
      source: created.consentSource || 'Manual CRM entry (demo)',
      note: `Initial status set to ${created.marketingConsent}.`,
      actor: `${actor.name} (${actor.role})`,
      timestamp: now,
    });
    appendAudit(db, businessId, actor, 'customer.created', 'customer', created.id, `Created customer ${created.name}.`);
    this.saveDatabase(db);
    return ok(created);
  }

  updateConsent(
    businessId: string,
    customerId: string,
    action: 'opt_in' | 'opt_out',
    source: string,
    note: string,
    actor: ActorContext
  ): ApiEnvelope<Customer> {
    const db = this.loadDatabase();
    const idx = db.customers.findIndex((c) => c.id === customerId && c.businessId === businessId);
    if (idx === -1) return fail('CUSTOMER_NOT_FOUND', 'Customer not found.');

    const now = new Date().toISOString();
    const updated: Customer = {
      ...db.customers[idx],
      marketingConsent: action === 'opt_in' ? 'opted_in' : 'opted_out',
      consentSource: source,
      consentUpdatedAt: now,
      optedOutAt: action === 'opt_out' ? now : undefined,
    };
    db.customers[idx] = updated;
    db.consentLogs.unshift({
      id: createDemoId('cl'),
      businessId,
      customerId,
      action,
      source,
      note,
      actor: `${actor.name} (${actor.role})`,
      timestamp: now,
    });
    if (action === 'opt_out') {
      emitOutbox(db, businessId, 'consent.opted_out', `${updated.name} opted out via ${source}`, createDemoId('evt_optout'));
    }
    appendAudit(db, businessId, actor, `consent.${action}`, 'customer', customerId, `${updated.name} -> ${action} (${source}).`);
    this.saveDatabase(db);
    return ok(updated);
  }

  upsertService(
    businessId: string,
    service: Omit<ServiceItem, 'id' | 'businessId' | 'createdAt'> & { id?: string },
    actor: ActorContext
  ): ApiEnvelope<ServiceItem> {
    const db = this.loadDatabase();
    if (service.id) {
      const idx = db.services.findIndex((s) => s.id === service.id && s.businessId === businessId);
      if (idx === -1) return fail('SERVICE_NOT_FOUND', 'Service not found.');
      const updated: ServiceItem = { ...db.services[idx], ...service, id: service.id };
      db.services[idx] = updated;
      appendAudit(db, businessId, actor, 'service.updated', 'service', updated.id, `Updated ${updated.name} (₹${updated.priceInr}, ${updated.durationMin}m).`);
      this.saveDatabase(db);
      return ok(updated);
    }
    const created: ServiceItem = {
      ...service,
      id: createDemoId('svc'),
      businessId,
      createdAt: new Date().toISOString(),
    };
    db.services.unshift(created);
    appendAudit(db, businessId, actor, 'service.created', 'service', created.id, `Created service ${created.name}.`);
    this.saveDatabase(db);
    return ok(created);
  }

  upsertStaff(
    businessId: string,
    staff: Omit<StaffMember, 'id' | 'businessId'> & { id?: string },
    actor: ActorContext
  ): ApiEnvelope<StaffMember> {
    const db = this.loadDatabase();
    if (staff.id) {
      const idx = db.staff.findIndex((s) => s.id === staff.id && s.businessId === businessId);
      if (idx === -1) return fail('STAFF_NOT_FOUND', 'Staff member not found.');
      const updated: StaffMember = { ...db.staff[idx], ...staff, id: staff.id };
      db.staff[idx] = updated;
      appendAudit(db, businessId, actor, 'staff.updated', 'staff', updated.id, `Updated staff profile for ${updated.name}.`);
      this.saveDatabase(db);
      return ok(updated);
    }
    const created: StaffMember = {
      ...staff,
      id: createDemoId('stf'),
      businessId,
    };
    db.staff.unshift(created);
    appendAudit(db, businessId, actor, 'staff.created', 'staff', created.id, `Added staff member ${created.name}.`);
    this.saveDatabase(db);
    return ok(created);
  }

  simulateCampaignRun(
    businessId: string,
    campaignId: string,
    actor: ActorContext
  ): ApiEnvelope<{ sent: number; suppressedOptOut: number; suppressedCap: number }> {
    const db = this.loadDatabase();
    const settings = this.getSettings(db, businessId);
    const cIdx = db.campaigns.findIndex((c) => c.id === campaignId && c.businessId === businessId);
    if (cIdx === -1) return fail('CAMPAIGN_NOT_FOUND', 'Campaign not found.');

    const campaign = db.campaigns[cIdx];
    const customers = db.customers.filter((c) => c.businessId === businessId);
    let sent = 0;
    let suppressedOptOut = 0;
    let suppressedCap = 0;
    const now = new Date().toISOString();

    for (const cust of customers) {
      if (campaign.inactivityDays && cust.lastVisitDate) {
        const diffDays = (Date.now() - new Date(cust.lastVisitDate).getTime()) / (86400 * 1000);
        if (diffDays < campaign.inactivityDays) continue;
      }
      const check = evaluateMarketingEligibility(cust, settings.marketingCapPerMonth);
      if (!check.eligible) {
        if (check.reason === 'opted_out' || check.reason === 'consent_missing') {
          suppressedOptOut += 1;
          db.consentLogs.unshift({
            id: createDemoId('cl'),
            businessId,
            customerId: cust.id,
            action: 'suppressed_attempt',
            source: campaign.name,
            note: check.message,
            actor: 'Campaign guard (demo)',
            timestamp: now,
          });
        } else {
          suppressedCap += 1;
        }
      } else {
        sent += 1;
        const target = db.customers.find((x) => x.id === cust.id);
        if (target) target.marketingMessagesThisMonth += 1;
      }
    }

    db.campaigns[cIdx] = {
      ...campaign,
      eligibleCount: sent,
      suppressedOptOutCount: suppressedOptOut,
      suppressedCapCount: suppressedCap,
      lastSimulatedRun: now,
    };
    db.automationLogs.unshift({
      id: createDemoId('alog'),
      businessId,
      workflowId: campaign.type === 'winback' || campaign.type === 'due_service' ? 'BP-03' : 'BP-04',
      action: 'campaign.simulated_dispatch',
      status: 'demo_simulated',
      summary: `${campaign.name}: ${sent} demo sends, ${suppressedOptOut} suppressed (consent/STOP), ${suppressedCap} suppressed (monthly cap).`,
      attempts: 1,
      timestamp: now,
    });
    appendAudit(db, businessId, actor, 'campaign.simulated', 'campaign', campaignId, `Dry-run completed (${sent} sent, ${suppressedOptOut + suppressedCap} suppressed).`);
    this.saveDatabase(db);
    return ok({ sent, suppressedOptOut, suppressedCap });
  }

  sendReviewRequest(
    businessId: string,
    reviewId: string,
    actor: ActorContext
  ): ApiEnvelope<{ status: string; reason: string }> {
    const db = this.loadDatabase();
    const settings = this.getSettings(db, businessId);
    const rIdx = db.reviews.findIndex((r) => r.id === reviewId && r.businessId === businessId);
    if (rIdx === -1) return fail('REVIEW_NOT_FOUND', 'Review item not found.');

    const review = db.reviews[rIdx];
    const customer = db.customers.find((c) => c.id === review.customerId && c.businessId === businessId);
    const appt = db.appointments.find((a) => a.id === review.appointmentId && a.businessId === businessId);
    const now = new Date().toISOString();

    const check = canRequestReview(
      customer || {},
      appt?.completedAt,
      now,
      settings.reviewDelayHours,
      settings.reviewCooldownDays
    );
    if (!check.allowed) {
      db.reviews[rIdx] = { ...review, route: 'cooldown_blocked' };
      this.saveDatabase(db);
      return ok({ status: 'cooldown_blocked', reason: check.reason });
    }

    db.reviews[rIdx] = { ...review, route: 'sent_demo' };
    if (customer) customer.lastReviewRequestAt = now;
    db.automationLogs.unshift({
      id: createDemoId('alog'),
      businessId,
      workflowId: 'BP-04',
      action: 'review.request_simulated',
      status: 'demo_simulated',
      summary: `Simulated WhatsApp review prompt for ${review.customerName} (${review.serviceName}).`,
      attempts: 1,
      timestamp: now,
    });
    appendAudit(db, businessId, actor, 'review.requested_demo', 'review', reviewId, check.reason);
    this.saveDatabase(db);
    return ok({ status: 'sent_demo', reason: 'Demo review request marked sent (no real message sent).' });
  }

  submitDemoReviewResponse(
    businessId: string,
    reviewId: string,
    rating: number,
    feedback: string,
    actor: ActorContext
  ): ApiEnvelope<{ route: string }> {
    const db = this.loadDatabase();
    const rIdx = db.reviews.findIndex((r) => r.id === reviewId && r.businessId === businessId);
    if (rIdx === -1) return fail('REVIEW_NOT_FOUND', 'Review item not found.');

    const route = routeReviewRating(rating);
    const now = new Date().toISOString();
    const prev = db.reviews[rIdx];
    db.reviews[rIdx] = {
      ...prev,
      rating,
      feedback: feedback.trim(),
      route,
      respondedAt: now,
      ownerAlerted: route === 'private_alert',
    };

    if (route === 'private_alert') {
      db.notifications.unshift({
        id: createDemoId('ntf'),
        businessId,
        severity: 'urgent',
        title: `Private owner alert: ${rating}-star feedback`,
        message: `${prev.customerName} (${prev.serviceName}): "${feedback.trim() || 'No comment provided'}"`,
        category: 'review',
        read: false,
        createdAt: now,
      });
      emitOutbox(db, businessId, 'review.low_rating_alert', `${prev.customerName} rated ${rating}/5`, createDemoId('evt_rev_alert'));
    }

    appendAudit(db, businessId, actor, 'review.responded_demo', 'review', reviewId, `${rating}★ routed to ${route}.`);
    this.saveDatabase(db);
    return ok({ route });
  }

  simulateWorkflowRun(
    businessId: string,
    workflowId: WorkflowId,
    actor: ActorContext
  ): ApiEnvelope<{ logId: string; summary: string }> {
    const db = this.loadDatabase();
    const now = new Date().toISOString();
    const summaryMap: Record<WorkflowId, string> = {
      'BP-01': 'Dry-run validated missed-call webhook envelope, service catalogue lookup, and 1 add-on limit. No real call or WhatsApp message sent.',
      'BP-02': 'Dry-run scanned pending reminders and waitlist entries (30m response window; <60m alerts owner). No live dispatch.',
      'BP-03': 'Dry-run checked 60–90 day inactive customers with opt-in consent and max 2 marketing msgs/month cap.',
      'BP-04': 'Dry-run checked birthdays (9 AM), festival drafts, and 2h post-visit review queue (90-day cooldown).',
      'BP-05': 'Dry-run compiled weekly owner KPI snapshot (Monday 10 AM IST) without exposing restricted notes.',
    };
    const logId = createDemoId('alog');
    db.automationLogs.unshift({
      id: logId,
      businessId,
      workflowId,
      action: 'workflow.manual_dry_run',
      status: 'demo_simulated',
      summary: summaryMap[workflowId],
      attempts: 1,
      timestamp: now,
    });
    appendAudit(db, businessId, actor, 'automation.dry_run', 'workflow', workflowId, summaryMap[workflowId]);
    this.saveDatabase(db);
    return ok({ logId, summary: summaryMap[workflowId] });
  }

  processOutboxEvent(
    businessId: string,
    eventId: string,
    action: 'claim' | 'ack' | 'fail',
    actor: ActorContext
  ): ApiEnvelope<{ status: string }> {
    const db = this.loadDatabase();
    const idx = db.events.findIndex((e) => e.id === eventId && e.businessId === businessId);
    if (idx === -1) return fail('EVENT_NOT_FOUND', 'Outbox event not found.');
    const evt = db.events[idx];
    const now = new Date().toISOString();

    if (action === 'claim') {
      evt.status = 'claimed';
      evt.attempts += 1;
    } else if (action === 'ack') {
      evt.status = 'acked';
      evt.lastError = undefined;
    } else if (action === 'fail') {
      if (evt.attempts >= evt.maxAttempts) {
        evt.status = 'dead_letter';
        evt.lastError = 'Simulated max retries exhausted -> moved to dead-letter queue.';
      } else {
        evt.status = 'failed';
        evt.lastError = `Simulated transient failure (attempt ${evt.attempts}/${evt.maxAttempts}); exponential backoff scheduled.`;
      }
    }
    evt.updatedAt = now;
    appendAudit(db, businessId, actor, `outbox.${action}`, 'event', eventId, `Outbox event transitioned to ${evt.status}.`);
    this.saveDatabase(db);
    return ok({ status: evt.status });
  }

  updateBusinessAndSettings(
    businessId: string,
    businessPatch: Partial<Business>,
    settingsPatch: Partial<BusinessSettings>,
    actor: ActorContext
  ): ApiEnvelope<Business> {
    const db = this.loadDatabase();
    const bIdx = db.businesses.findIndex((b) => b.id === businessId);
    if (bIdx === -1) return fail('BUSINESS_NOT_FOUND', 'Business tenant not found.');

    db.businesses[bIdx] = { ...db.businesses[bIdx], ...businessPatch, id: businessId };
    const sIdx = db.settings.findIndex((s) => s.businessId === businessId);
    if (sIdx !== -1) {
      db.settings[sIdx] = { ...db.settings[sIdx], ...settingsPatch, businessId };
    }
    appendAudit(db, businessId, actor, 'settings.updated', 'business', businessId, 'Updated salon profile and operational policies (demo).');
    this.saveDatabase(db);
    return ok(db.businesses[bIdx]);
  }

  inviteMember(
    businessId: string,
    name: string,
    email: string,
    role: Role,
    actor: ActorContext
  ): ApiEnvelope<Member> {
    const db = this.loadDatabase();
    const member: Member = {
      id: createDemoId('mem'),
      businessId,
      uid: createDemoId('usr_inv'),
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      status: 'invited',
      invitedAt: new Date().toISOString(),
    };
    db.members.unshift(member);
    appendAudit(db, businessId, actor, 'member.invited_demo', 'member', member.id, `Created demo invite for ${member.email} as ${role} (no email sent).`);
    this.saveDatabase(db);
    return ok(member);
  }
}

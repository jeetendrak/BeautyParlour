/**
 * Repository & Future Backend Adapter Interfaces
 *
 * These contracts decouple all React components from storage details.
 * Today: MockSalonRepository (localStorage, demo-only).
 * Later (requires separate approval): Firebase / REST API implementation targeting
 * project `beautyparlour-007` and backend-authoritative endpoints.
 */

import type {
  ApiEnvelope,
  Appointment,
  AppointmentSource,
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

export interface CreateBookingPayload {
  customerId?: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  selectedAddOnIds: string[];
  staffId: string;
  date: string;
  startTime: string;
  source: AppointmentSource;
  notes: string;
  idempotencyKey?: string;
}

export interface UpdateBookingPayload extends CreateBookingPayload {
  id: string;
}

export interface ActorContext {
  name: string;
  role: Role;
}

export interface SalonRepository {
  readonly mode: 'demo' | 'firebase_stub';
  loadDatabase(): TenantDatabase;
  saveDatabase(db: TenantDatabase): void;
  resetDemoData(): TenantDatabase;

  // Bookings (server-authoritative in production)
  createAppointment(
    businessId: string,
    payload: CreateBookingPayload,
    actor: ActorContext
  ): ApiEnvelope<Appointment>;
  updateAppointment(
    businessId: string,
    payload: UpdateBookingPayload,
    actor: ActorContext
  ): ApiEnvelope<Appointment>;
  transitionAppointmentStatus(
    businessId: string,
    appointmentId: string,
    status: Appointment['status'],
    actor: ActorContext
  ): ApiEnvelope<Appointment>;

  // Waitlist (atomic accept in production)
  addWaitlistEntry(
    businessId: string,
    entry: Omit<WaitlistEntry, 'id' | 'businessId' | 'status' | 'offerHistory' | 'createdAt'>,
    actor: ActorContext
  ): ApiEnvelope<WaitlistEntry>;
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
  ): ApiEnvelope<{ mode: 'alert_owner' | 'offer_batch' | 'no_match'; reason: string; matchedIds: string[] }>;
  acceptWaitlistOffer(
    businessId: string,
    entryId: string,
    actor: ActorContext
  ): ApiEnvelope<{ waitlist: WaitlistEntry; appointment: Appointment }>;

  // Customers & Consent
  upsertCustomer(
    businessId: string,
    customer: Omit<Customer, 'id' | 'businessId' | 'createdAt' | 'totalVisits' | 'totalSpentInr' | 'marketingMessagesThisMonth'> & { id?: string },
    actor: ActorContext
  ): ApiEnvelope<Customer>;
  updateConsent(
    businessId: string,
    customerId: string,
    action: 'opt_in' | 'opt_out',
    source: string,
    note: string,
    actor: ActorContext
  ): ApiEnvelope<Customer>;

  // Services & Staff
  upsertService(businessId: string, service: Omit<ServiceItem, 'id' | 'businessId' | 'createdAt'> & { id?: string }, actor: ActorContext): ApiEnvelope<ServiceItem>;
  upsertStaff(businessId: string, staff: Omit<StaffMember, 'id' | 'businessId'> & { id?: string }, actor: ActorContext): ApiEnvelope<StaffMember>;

  // Retention, Reviews, Automation & Settings
  simulateCampaignRun(businessId: string, campaignId: string, actor: ActorContext): ApiEnvelope<{ sent: number; suppressedOptOut: number; suppressedCap: number }>;
  sendReviewRequest(businessId: string, reviewId: string, actor: ActorContext): ApiEnvelope<{ status: string; reason: string }>;
  submitDemoReviewResponse(businessId: string, reviewId: string, rating: number, feedback: string, actor: ActorContext): ApiEnvelope<{ route: string }>;
  simulateWorkflowRun(businessId: string, workflowId: WorkflowId, actor: ActorContext): ApiEnvelope<{ logId: string; summary: string }>;
  processOutboxEvent(businessId: string, eventId: string, action: 'claim' | 'ack' | 'fail', actor: ActorContext): ApiEnvelope<{ status: string }>;
  updateBusinessAndSettings(businessId: string, businessPatch: Partial<Business>, settingsPatch: Partial<BusinessSettings>, actor: ActorContext): ApiEnvelope<Business>;
  inviteMember(businessId: string, name: string, email: string, role: Role, actor: ActorContext): ApiEnvelope<Member>;
}

/**
 * Future REST API Contract Catalogue (STUB ONLY — DO NOT CALL)
 */
export const FUTURE_API_CONTRACTS = [
  { method: 'POST', path: '/telephony/missed-call', auth: 'Webhook HMAC', idempotent: true, purpose: 'Log missed call & emit BP-01 outbox event' },
  { method: 'POST', path: '/whatsapp/inbound', auth: 'Webhook HMAC', idempotent: true, purpose: 'Process inbound message, STOP opt-out, or booking reply' },
  { method: 'GET', path: '/services', auth: 'Bearer / API Key', idempotent: true, purpose: 'List active services & add-ons scoped to businessId' },
  { method: 'GET', path: '/availability', auth: 'Bearer / API Key', idempotent: true, purpose: 'Authoritative slot calculation considering bookings, breaks & leave' },
  { method: 'POST', path: '/bookings', auth: 'Bearer / API Key', idempotent: true, purpose: 'Create booking transactionally with snapshot & overlap lock' },
  { method: 'GET', path: '/bookings/{id}', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Read tenant-scoped booking detail' },
  { method: 'POST', path: '/bookings/{id}/cancel', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Cancel booking & emit waitlist.slot_opened outbox event' },
  { method: 'POST', path: '/bookings/{id}/reschedule', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Atomically move slot & verify zero overlap' },
  { method: 'POST', path: '/waitlist', auth: 'Bearer / API Key', idempotent: true, purpose: 'Register waiting guest preference window' },
  { method: 'POST', path: '/waitlist/{id}/accept', auth: 'Signed Token / Bearer', idempotent: true, purpose: 'First-winner atomic transaction; expire sibling offers' },
  { method: 'POST', path: '/appointments/{id}/complete', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Complete appointment & schedule 2h review prompt check' },
  { method: 'POST', path: '/appointments/{id}/no-show', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Mark no-show & update metrics' },
  { method: 'POST', path: '/customers/{id}/consent', auth: 'Bearer / RBAC', idempotent: true, purpose: 'Record opt-in consent with source/time audit log' },
  { method: 'POST', path: '/customers/opt-out', auth: 'Webhook HMAC / Bearer', idempotent: true, purpose: 'Immediately enforce STOP suppression' },
  { method: 'GET', path: '/automation/due-reminders', auth: 'n8n Service JWT', idempotent: true, purpose: 'Fetch upcoming 24h/2h reminders without direct DB writes' },
  { method: 'POST', path: '/automation/messages', auth: 'n8n Service JWT', idempotent: true, purpose: 'Send message via server policy gate (consent + monthly cap)' },
  { method: 'POST', path: '/automation/events/claim', auth: 'n8n Service JWT', idempotent: true, purpose: 'Claim pending transactional outbox events with lease' },
  { method: 'POST', path: '/automation/events/{id}/ack', auth: 'n8n Service JWT', idempotent: true, purpose: 'Acknowledge successfully orchestrated event' },
  { method: 'POST', path: '/automation/events/{id}/fail', auth: 'n8n Service JWT', idempotent: true, purpose: 'Record retryable failure or transition to dead-letter' },
  { method: 'GET', path: '/reports/weekly', auth: 'Bearer / Service JWT', idempotent: true, purpose: 'Read Monday 10 AM weekly KPI aggregation' },
] as const;

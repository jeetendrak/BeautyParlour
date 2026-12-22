/**
 * BeautyParlour Domain Models
 * Target future Firestore hierarchy (documentation only, NOT connected):
 *   /users/{uid}
 *   /businesses/{businessId}/{members|services|staff|customers|appointments|waitlist|campaigns|calls|conversations|reviews|notifications|automationLogs|events|settings|reports|consentLogs}/{documentId}
 */

export type Role = 'owner' | 'manager' | 'receptionist' | 'stylist';

export type AppointmentStatus =
  | 'confirmed'
  | 'checked_in'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type AppointmentSource =
  | 'walk_in'
  | 'phone'
  | 'whatsapp'
  | 'missed_call'
  | 'waitlist'
  | 'online';

export type WaitlistStatus =
  | 'waiting'
  | 'offered'
  | 'booked'
  | 'expired'
  | 'cancelled';

export type ConsentStatus = 'opted_in' | 'opted_out' | 'pending';

export type WorkflowId = 'BP-01' | 'BP-02' | 'BP-03' | 'BP-04' | 'BP-05';

export type OutboxEventStatus = 'pending' | 'claimed' | 'acked' | 'failed' | 'dead_letter';

export type NavRoute =
  | 'dashboard'
  | 'calendar'
  | 'services'
  | 'staff'
  | 'crm'
  | 'waitlist'
  | 'retention'
  | 'reviews'
  | 'reports'
  | 'automation'
  | 'settings';

export interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta: {
    requestId: string;
    timestamp: string;
    mode: 'demo';
    idempotencyKey?: string;
    replayed?: boolean;
  };
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone: string;
  activeBusinessId: string;
  createdAt: string;
}

export interface WorkingDayHours {
  day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
  label: string;
  open: boolean;
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface Business {
  id: string;
  name: string;
  legalName: string;
  city: string;
  address: string;
  phone: string;
  email: string;
  timezone: 'Asia/Kolkata';
  currency: 'INR';
  googleReviewUrl: string;
  hours: WorkingDayHours[];
  plan: {
    name: string;
    priceInrMonthly: number;
    status: 'demo_active' | 'trial' | 'past_due';
    renewsAt: string;
    billingConnected: false;
  };
  createdAt: string;
}

export interface Member {
  id: string;
  businessId: string;
  uid: string;
  name: string;
  email: string;
  role: Role;
  status: 'active' | 'invited' | 'disabled';
  invitedAt?: string;
  joinedAt?: string;
}

export interface ServiceAddOn {
  id: string;
  name: string;
  durationMin: number;
  priceInr: number;
  active: boolean;
}

export interface ServiceItem {
  id: string;
  businessId: string;
  name: string;
  category: 'Hair' | 'Skin' | 'Nails' | 'Bridal' | 'Spa' | 'Grooming';
  description: string;
  durationMin: number;
  priceInr: number;
  eligibleStaffIds: string[];
  addOns: ServiceAddOn[];
  active: boolean;
  rebookIntervalDays: number; // used by BP-03 due-service reminders
  createdAt: string;
}

export interface StaffBreak {
  id: string;
  day: WorkingDayHours['day'];
  start: string;
  end: string;
  label: string;
}

export interface StaffLeave {
  id: string;
  date: string; // YYYY-MM-DD
  reason: string;
  status: 'approved' | 'pending';
}

export interface StaffMember {
  id: string;
  businessId: string;
  name: string;
  title: string;
  phone: string;
  email: string;
  avatarUrl?: string;
  initials: string;
  skills: string[];
  workingDays: WorkingDayHours['day'][];
  shiftStart: string;
  shiftEnd: string;
  breaks: StaffBreak[];
  leaves: StaffLeave[];
  active: boolean;
}

export interface Customer {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string;
  birthday?: string; // MM-DD
  tags: string[];
  preferences: string;
  restrictedNotes?: string; // visible only to owner/manager
  marketingConsent: ConsentStatus;
  consentSource?: string;
  consentUpdatedAt?: string;
  optedOutAt?: string;
  marketingMessagesThisMonth: number;
  lastVisitDate?: string; // YYYY-MM-DD
  totalVisits: number;
  totalSpentInr: number;
  lastReviewRequestAt?: string;
  createdAt: string;
}

export interface ConsentLog {
  id: string;
  businessId: string;
  customerId: string;
  action: 'opt_in' | 'opt_out' | 'renewed' | 'suppressed_attempt';
  source: string;
  note: string;
  actor: string;
  timestamp: string;
}

export interface Appointment {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceNameSnapshot: string;
  serviceDurationSnapshotMin: number;
  servicePriceSnapshotInr: number;
  selectedAddOnIds: string[];
  selectedAddOnSnapshots: Array<{
    id: string;
    name: string;
    durationMin: number;
    priceInr: number;
  }>;
  totalDurationMin: number;
  totalPriceInr: number;
  staffId: string;
  staffNameSnapshot: string;
  date: string;      // YYYY-MM-DD
  startTime: string; // HH:mm (24h Asia/Kolkata)
  endTime: string;   // HH:mm
  status: AppointmentStatus;
  source: AppointmentSource;
  notes: string;
  idempotencyKey?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WaitlistOffer {
  customerId: string;
  customerName: string;
  offeredAt: string;
  expiresAt: string;
  response: 'pending' | 'accepted' | 'declined' | 'expired' | 'superseded';
}

export interface WaitlistEntry {
  id: string;
  businessId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  serviceId: string;
  serviceName: string;
  preferredStaffId?: string;
  preferredDate: string; // YYYY-MM-DD
  preferredWindowStart: string; // HH:mm
  preferredWindowEnd: string;   // HH:mm
  status: WaitlistStatus;
  priority: number;
  offeredSlot?: {
    date: string;
    startTime: string;
    endTime: string;
    staffId: string;
    staffName: string;
    offeredAt: string;
    expiresAt: string;
  };
  offerHistory: WaitlistOffer[];
  notes: string;
  createdAt: string;
}

export interface Campaign {
  id: string;
  businessId: string;
  name: string;
  type: 'birthday' | 'due_service' | 'winback' | 'festival';
  scheduleLabel: string;
  inactivityDays?: number;
  consentRequired: true;
  monthlyCapPerCustomer: number;
  messagePreview: string;
  eligibleCount: number;
  suppressedOptOutCount: number;
  suppressedCapCount: number;
  status: 'demo_scheduled' | 'draft' | 'paused';
  lastSimulatedRun?: string;
}

export interface CallRecord {
  id: string;
  businessId: string;
  fromPhone: string;
  customerId?: string;
  customerName?: string;
  direction: 'inbound';
  outcome: 'missed' | 'answered' | 'voicemail';
  followUpStatus: 'demo_queued' | 'booked' | 'no_reply';
  receivedAt: string;
}

export interface ConversationMessage {
  id: string;
  businessId: string;
  customerId: string;
  channel: 'whatsapp_demo' | 'sms_demo';
  direction: 'inbound' | 'outbound';
  body: string;
  templateKey?: string;
  timestamp: string;
}

export interface ReviewRecord {
  id: string;
  businessId: string;
  appointmentId: string;
  customerId: string;
  customerName: string;
  serviceName: string;
  rating?: number; // 1-5
  feedback?: string;
  route: 'pending_send' | 'sent_demo' | 'google_redirect' | 'private_alert' | 'cooldown_blocked';
  scheduledFor: string;
  respondedAt?: string;
  ownerAlerted: boolean;
}

export interface AppNotification {
  id: string;
  businessId: string;
  severity: 'info' | 'warning' | 'urgent';
  title: string;
  message: string;
  category: 'waitlist' | 'review' | 'booking' | 'consent' | 'report';
  read: boolean;
  createdAt: string;
}

export interface AutomationWorkflow {
  id: WorkflowId;
  name: string;
  purpose: string;
  scheduleOrTrigger: string;
  status: 'Not connected / Demo';
  lastRunLabel: string;
  apiEndpointsUsed: string[];
  configSummary: Record<string, string | number | boolean>;
  safetyRules: string[];
  jsonImportStatus: 'Template documented — not imported or active';
}

export interface AutomationLog {
  id: string;
  businessId: string;
  workflowId: WorkflowId;
  eventId?: string;
  action: string;
  status: 'demo_simulated' | 'suppressed' | 'failed_retryable' | 'dead_letter';
  summary: string;
  attempts: number;
  timestamp: string;
}

export interface OutboxEvent {
  id: string;
  businessId: string;
  eventType:
    | 'booking.created'
    | 'booking.cancelled'
    | 'booking.completed'
    | 'booking.no_show'
    | 'waitlist.slot_opened'
    | 'waitlist.accepted'
    | 'review.requested'
    | 'review.low_rating_alert'
    | 'consent.opted_out';
  payloadSummary: string;
  status: OutboxEventStatus;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  lastError?: string;
}

export interface BusinessSettings {
  id: string;
  businessId: string;
  bookingLeadTimeMin: number;
  cancellationWindowHours: number;
  bufferBetweenAppointmentsMin: number;
  waitlistOfferWindowMin: number;       // 30
  waitlistMinSlotLeadMin: number;       // 60 (<1 hour alerts owner)
  waitlistMaxBatchSize: number;         // 3
  missedCallMaxAddOns: number;          // 1
  marketingCapPerMonth: number;         // 2
  inactivityWinbackDays: number;        // 60-90
  birthdaySendTime: string;             // 09:00
  winbackSendTime: string;              // 11:00
  reviewDelayHours: number;             // 2
  reviewCooldownDays: number;           // 90
  weeklyReportDay: 'Monday';
  weeklyReportTime: string;             // 10:00
  requireConsentForMarketing: true;
  autoSuppressOnStop: true;
}

export interface WeeklyReportSnapshot {
  id: string;
  businessId: string;
  periodLabel: string;
  generatedAt: string;
  scheduleLabel: string;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  noShowAppointments: number;
  revenueInr: number;
  newCustomers: number;
  repeatCustomers: number;
  avgStaffUtilizationPct: number;
  topServices: Array<{ name: string; bookings: number; revenueInr: number }>;
  staffUtilization: Array<{ staffId: string; name: string; bookedMin: number; capacityMin: number; pct: number }>;
  campaignResults: {
    sentDemo: number;
    suppressedOptOut: number;
    suppressedMonthlyCap: number;
    estimatedReplies: number;
  };
}

export interface AuditLogEntry {
  id: string;
  businessId: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  timestamp: string;
}

export interface IdempotencyRecord {
  key: string;
  businessId: string;
  operation: string;
  resultId: string;
  createdAt: string;
}

export interface TenantDatabase {
  users: UserProfile[];
  businesses: Business[];
  members: Member[];
  services: ServiceItem[];
  staff: StaffMember[];
  customers: Customer[];
  appointments: Appointment[];
  waitlist: WaitlistEntry[];
  campaigns: Campaign[];
  calls: CallRecord[];
  conversations: ConversationMessage[];
  reviews: ReviewRecord[];
  notifications: AppNotification[];
  automationLogs: AutomationLog[];
  events: OutboxEvent[];
  settings: BusinessSettings[];
  reports: WeeklyReportSnapshot[];
  consentLogs: ConsentLog[];
  auditLogs: AuditLogEntry[];
  idempotencyKeys: IdempotencyRecord[];
}

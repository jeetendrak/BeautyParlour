# BeautyParlour — Architecture

## High-Level Layers
```
UI Components (src/components/*)
        │
AppContext (active tenant businessId, demo role, toasts)
        │
Repository Interface (src/repositories/interfaces.ts)
   ├── Active: MockSalonRepository (localStorage, demo-only)
   └── Inactive Stub: firebaseAdapters.stub.ts (throws NotConnectedError)
        │
Pure Domain Rules (src/domain/rules.ts) & Validation (src/domain/validation.ts)
```

## Multi-Tenant Isolation
- Every tenant entity carries an explicit `businessId`.
- The demo ships with two isolated tenants:
  - `biz_kaya_mumbai` — Kaya & Co. Atelier (Bandra West, Mumbai)
  - `biz_lotus_blr` — Lotus Bridal Studio (Indiranagar, Bengaluru)
- Switching tenants in the sidebar re-scopes all lists, KPIs, waitlist queues, audit logs, and reports strictly by `businessId`.

## Target Future Firebase Hierarchy (Not Provisioned)
Project ID context: `beautyparlour-007`

- `/users/{uid}`
- `/businesses/{businessId}/members/{memberId}`
- `/businesses/{businessId}/services/{serviceId}`
- `/businesses/{businessId}/staff/{staffId}`
- `/businesses/{businessId}/customers/{customerId}`
- `/businesses/{businessId}/appointments/{appointmentId}`
- `/businesses/{businessId}/waitlist/{waitlistId}`
- `/businesses/{businessId}/campaigns/{campaignId}`
- `/businesses/{businessId}/calls/{callId}`
- `/businesses/{businessId}/conversations/{messageId}`
- `/businesses/{businessId}/reviews/{reviewId}`
- `/businesses/{businessId}/notifications/{notificationId}`
- `/businesses/{businessId}/automationLogs/{logId}`
- `/businesses/{businessId}/events/{eventId}` (transactional outbox)
- `/businesses/{businessId}/settings/{settingsId}`
- `/businesses/{businessId}/reports/{reportId}`
- `/businesses/{businessId}/consentLogs/{logId}`
- `/businesses/{businessId}/auditLogs/{logId}`

## Transactional Outbox Pattern
Critical domain mutations (`booking.created`, `booking.completed`, `booking.no_show`, `waitlist.slot_opened`, `waitlist.accepted`, `review.low_rating_alert`, `consent.opted_out`) atomically write an event document into `/businesses/{businessId}/events` alongside the primary state change. Future n8n workers poll/claim via `POST /automation/events/claim`, acknowledge success via `/ack`, or record bounded retries/dead-letter via `/fail`.

# BeautyParlour — Security & Privacy Checklist

## Baseline Safeguards Implemented in Demo
- **No secrets in source or client code** — `.env.example` contains empty/placeholder documentation values only.
- **No card data** — Subscription screen is UI preview only; zero payment instruments stored.
- **Tenant isolation by `businessId`** — Every query, write, audit entry, and outbox event is scoped to `activeBusinessId`.
- **Restricted notes RBAC preview** — Clinical/allergy notes hidden from `receptionist` and `stylist` demo roles.
- **Consent & STOP suppression** — Immediate opt-out flagging, `consentLogs` audit trail, and hard cap of 2 marketing messages/month.
- **Formula-safe CSV export** — Leading `=`, `+`, `-`, `@`, `\t`, `\r` neutralized before CSV download.
- **Idempotency key tracking** — Duplicate `booking.create` calls replay the existing appointment instead of double-booking.

## Required Server-Side Controls Before Production
1. Firebase Security Rules enforcing `request.auth.uid` membership in `/businesses/{businessId}/members` and strict role checks.
2. Authoritative Firestore transactions for booking overlap locking and atomic waitlist first-winner acceptance.
3. Webhook HMAC-SHA256 signature verification & timestamp replay protection on telephony and WhatsApp inbound routes.
4. Per-tenant and per-IP rate limiting + App Check enforcement.
5. KMS/Secret Manager storage for all third-party credentials (never in client bundle or n8n JSON exports).
6. Bounded retries with exponential backoff and dead-letter queue alerting for failed outbox events.

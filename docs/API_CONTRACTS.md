# BeautyParlour — Future REST API Contracts (STUB ONLY)

> **DO NOT CALL.** No backend server or endpoint is deployed in this build. Contracts are mirrored in `src/repositories/interfaces.ts` (`FUTURE_API_CONTRACTS`).

## Standard Envelope
```json
{
  "ok": true,
  "data": {},
  "meta": {
    "requestId": "req_abc123",
    "timestamp": "2026-12-22T06:00:00.000Z",
    "mode": "production",
    "idempotencyKey": "idem_xyz",
    "replayed": false
  }
}
```

Errors return `{ ok: false, error: { code, message, details }, meta }`. All mutating endpoints require an `Idempotency-Key` header.

## Endpoints
- `POST /telephony/missed-call` — Webhook HMAC
- `POST /whatsapp/inbound` — Webhook HMAC
- `GET /services` — Bearer / API Key
- `GET /availability` — Bearer / API Key
- `POST /bookings` — Bearer / API Key + `Idempotency-Key`
- `GET /bookings/{id}` — Bearer / RBAC
- `POST /bookings/{id}/cancel` — Bearer / RBAC + `Idempotency-Key`
- `POST /bookings/{id}/reschedule` — Bearer / RBAC + `Idempotency-Key`
- `POST /waitlist` — Bearer / API Key + `Idempotency-Key`
- `POST /waitlist/{id}/accept` — Signed Offer Token / Atomic transaction
- `POST /appointments/{id}/complete` — Bearer / RBAC + `Idempotency-Key`
- `POST /appointments/{id}/no-show` — Bearer / RBAC + `Idempotency-Key`
- `POST /customers/{id}/consent` — Bearer / RBAC + `Idempotency-Key`
- `POST /customers/opt-out` — Webhook HMAC / Bearer + `Idempotency-Key`
- `GET /automation/due-reminders` — n8n Service JWT
- `POST /automation/messages` — n8n Service JWT (enforces consent + monthly cap)
- `POST /automation/events/claim` — n8n Service JWT
- `POST /automation/events/{id}/ack` — n8n Service JWT
- `POST /automation/events/{id}/fail` — n8n Service JWT
- `GET /reports/weekly` — Bearer / Service JWT

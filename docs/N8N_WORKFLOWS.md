# BeautyParlour — n8n Workflow Blueprints (BP-01 to BP-05)

> **Status:** All five workflows are **Not connected / Demo**. No JSON workflows are imported or active. n8n serves solely as an orchestrator calling secure backend REST APIs and **never** writes critical booking or consent records directly to Firestore.

| ID | Workflow | Trigger / Schedule | Core Guardrails |
|---|---|---|---|
| `BP-01` | Missed-Call WhatsApp Booking | `POST /telephony/missed-call` | Max 1 add-on; preserve price/duration snapshots; require `Idempotency-Key` |
| `BP-02` | Reminders & Waitlist Recovery | Every 15 min + `waitlist.slot_opened` | Top 3 matches; 30-min offer window; `< 60 min` alerts owner; atomic accept |
| `BP-03` | Due-Service & Winback | Daily `11:00 AM IST` | 60–90d inactivity; opt-in required; max 2 marketing msgs/mo; STOP suppresses |
| `BP-04` | Campaigns, Birthday & Reviews | Birthday `09:00 AM IST`; Reviews `+2h` post-visit | 1 review request / 90 days; 4–5★ Google URL; 1–3★ private owner alert |
| `BP-05` | Weekly Owner Report | Monday `10:00 AM IST` | Read-only KPI summary; excludes restricted notes & sensitive PII |

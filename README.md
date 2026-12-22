# BeautyParlour (Local Demo SaaS)

Responsive multi-tenant salon-management SaaS built with **React + TypeScript + Vite + Tailwind CSS**.

> **Change Control Status:**
> Target Firebase project context only: `beautyparlour-007`.
> **No** Firebase project, Auth, Firestore, Storage, Functions, Hosting, WhatsApp, telephony, Google Calendar, billing, or n8n integration is enabled, provisioned, or connected. Everything runs locally using `localStorage` mock repositories and typed future adapter interfaces.

## Local Run & Build Commands

```bash
# 1. Install dependencies
npm install

# 2. Start development server (port 3000)
npm run dev

# 3. Type-check
npm run lint

# 4. Run executable domain rule tests
npx tsx src/domain/__tests__/rules.test.ts

# 5. Production build
npm run build
```

## Included Modules
- **Auth & Onboarding Demo** — Sign-in, forgot password, invite acceptance, salon profile setup (`Asia/Kolkata`, INR, monthly plan preview).
- **Owner Dashboard** — Today's appointments, demo revenue (INR), new customers, cancels/no-shows, staff utilization, alerts, recent feedback.
- **Calendar & Bookings** — Day/week/month views, staff & service filters, overlap prevention with buffer rules, snapshot pricing/duration, complete/no-show/cancel/edit.
- **Services & Add-ons** — Categories, INR pricing, duration, staff eligibility, active toggles, add-ons (missed-call rule: max 1 add-on).
- **Staff** — Profiles, skills, shifts, breaks, leave approval workflow, computed daily utilization.
- **CRM & Consent** — Visit history, preferences, RBAC-gated restricted notes (Owner/Manager only), consent source/timestamp, instant STOP opt-out, consent audit logs.
- **Waitlist** — Simulate slot openings (<60 min alerts owner; otherwise offers top 3 matching guests for 30 min) and atomic first-winner acceptance.
- **Retention** — Birthday daily 9 AM, due-service/winback daily 11 AM, configurable 60–90 day threshold, festival drafts, consent/STOP suppression & 2 msgs/month cap.
- **Reviews** — 2h post-completion trigger check, 1 request / 90 days cooldown, 4–5★ Google review URL redirect vs 1–3★ private owner alert.
- **Reports** — Weekly Monday 10 AM KPI snapshot, top services & staff utilization bars, formula-safe CSV export.
- **Automation Centre** — Five n8n blueprint cards (`BP-01` through `BP-05`), all marked `Not connected / Demo`, dry-run logs, transactional outbox simulator, and 20 stubbed REST API contracts.
- **Settings & Audit Log** — Business profile, working hours, policies, disconnected integrations list, team invites (demo), subscription preview (no live billing), audit log, and Reset Demo Data.

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Schema & Future Firestore Hierarchy](docs/SCHEMA.md)
- [Future API Contracts (Stub Only)](docs/API_CONTRACTS.md)
- [Security Checklist](docs/SECURITY.md)
- [n8n Workflows (BP-01 – BP-05)](docs/N8N_WORKFLOWS.md)
- [Testing Guide](docs/TESTING.md)

## Known Limitations
- All data persists locally in browser `localStorage` under `beautyparlour_demo_db_v1`.
- Role switching (`Owner`, `Manager`, `Receptionist`, `Stylist`) is UI preview only; production RBAC must be verified server-side.
- Overlap locking, atomic waitlist acceptance, and idempotency are simulated synchronously in-memory/localStorage; production requires Firestore transactions / backend APIs.
- No real messages, calls, emails, calendar syncs, or payments are executed.

## Actions Requiring Separate Approval
1. Provisioning or modifying Firebase project `beautyparlour-007` (Auth, Firestore, Functions, Storage, Rules, Indexes, App Check, Hosting).
2. Creating backend REST API services & webhook secret configuration.
3. Connecting WhatsApp Business API, telephony missed-call webhooks, or Google Calendar OAuth.
4. Importing and activating n8n workflows (`BP-01`–`BP-05`).
5. Enabling live subscription billing.

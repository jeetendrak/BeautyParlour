# BeautyParlour — Verification & Testing Guide

## Automated Domain Rule Tests
Run locally with `tsx`:
```bash
npx tsx src/domain/__tests__/rules.test.ts
```

Coverage:
1. Overlap prevention blocks colliding staff slots within the same tenant.
2. Overlap prevention ignores cancelled/no-show slots and isolated tenants.
3. Missed-call booking enforces max 1 add-on and preserves immutable duration/price snapshots.
4. Waitlist alerts owner when slot is `< 60 min` away and caps offer batch at top 3.
5. Atomic waitlist acceptance lets the first valid guest win and expires sibling offers.
6. Consent suppression blocks `opted_out`, missing consent, and customers at the `2 msgs/month` cap.
7. Review frequency enforces 2h post-visit delay, 90-day cooldown, and 4–5★ vs 1–3★ routing.
8. Idempotency lookup replays existing record scoped by `businessId` + `operation`.

## Manual Demo Smoke Checklist
- Switch tenant in sidebar (`Kaya & Co. Atelier` ↔ `Lotus Bridal Studio`) and confirm complete data isolation.
- Switch demo role (`Owner` → `Stylist`) and verify restricted CRM notes hide and New Booking button disables cleanly.
- Try creating an overlapping booking on today's calendar and verify the overlap guard error message.
- Run Waitlist **Simulate slot opening** with `30` min (owner alert) vs `180` min (top 3 offer batch) and click **Simulate accept** on an offered guest.
- Run Retention dry-run and confirm Arjun Mehta (STOP opted out) and Riya Kapoor (2/2 cap) are suppressed.
- Trigger Reviews **Simulate rating** with `3` stars (private alert) vs `5` stars (Google URL route).
- Export the weekly owner report CSV from Reports.
- Click Reset Demo Data in Settings to restore the initial seed.

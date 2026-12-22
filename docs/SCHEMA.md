# BeautyParlour — Domain Schema Reference

All models are strongly typed in `src/types/domain.ts`. Timestamps use ISO-8601 UTC strings formatted in `Asia/Kolkata` (`IST`) at display time. Currency amounts are stored as integer INR values.

| Collection | Key Fields | Purpose |
|---|---|---|
| `users` | `uid`, `email`, `displayName`, `activeBusinessId` | Global user profile |
| `businesses` | `id`, `name`, `address`, `timezone: Asia/Kolkata`, `currency: INR`, `hours`, `googleReviewUrl`, `plan` | Tenant root record |
| `members` | `businessId`, `uid`, `role`, `status` | Tenant RBAC membership |
| `services` | `category`, `durationMin`, `priceInr`, `eligibleStaffIds`, `addOns[]`, `active`, `rebookIntervalDays` | Service catalogue |
| `staff` | `name`, `skills[]`, `workingDays[]`, `shiftStart`, `shiftEnd`, `breaks[]`, `leaves[]` | Staff roster & scheduling |
| `customers` | `phone`, `tags[]`, `preferences`, `restrictedNotes`, `marketingConsent`, `optedOutAt`, `marketingMessagesThisMonth`, `lastReviewRequestAt` | CRM & consent state |
| `appointments` | `servicePriceSnapshotInr`, `serviceDurationSnapshotMin`, `selectedAddOnSnapshots[]`, `staffId`, `date`, `startTime`, `endTime`, `status`, `source`, `idempotencyKey` | Authoritative bookings |
| `waitlist` | `serviceId`, `preferredDate`, `preferredWindowStart/End`, `priority`, `status`, `offeredSlot`, `offerHistory[]` | Waitlist queue & offers |
| `campaigns` | `type`, `scheduleLabel`, `inactivityDays`, `consentRequired`, `monthlyCapPerCustomer` | Retention campaigns |
| `calls` | `fromPhone`, `direction`, `outcome`, `followUpStatus` | Missed-call log |
| `conversations` | `customerId`, `channel`, `direction`, `body`, `templateKey` | WhatsApp/SMS transcript |
| `reviews` | `appointmentId`, `rating`, `feedback`, `route`, `scheduledFor`, `ownerAlerted` | Post-visit review routing |
| `notifications` | `severity`, `title`, `message`, `category`, `read` | Owner alerts |
| `automationLogs` | `workflowId`, `action`, `status`, `summary`, `attempts` | BP-01–BP-05 logs |
| `events` | `eventType`, `status`, `attempts`, `maxAttempts`, `idempotencyKey`, `lastError` | Transactional outbox |
| `settings` | `bookingLeadTimeMin`, `bufferBetweenAppointmentsMin`, `waitlistOfferWindowMin`, `waitlistMinSlotLeadMin`, `waitlistMaxBatchSize`, `missedCallMaxAddOns`, `marketingCapPerMonth`, `reviewCooldownDays` | Operational guardrails |
| `reports` | `periodLabel`, `totalAppointments`, `revenueInr`, `topServices[]`, `staffUtilization[]`, `campaignResults` | Weekly KPI snapshots |
| `consentLogs` | `customerId`, `action`, `source`, `note`, `actor`, `timestamp` | Immutable consent history |
| `auditLogs` | `actorName`, `actorRole`, `action`, `entityType`, `entityId`, `details` | Operational audit log |

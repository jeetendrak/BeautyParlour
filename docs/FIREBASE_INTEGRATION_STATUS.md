# Firebase integration status — local preparation only

## Included
- Firebase Web SDK dependency and lazy Auth/Firestore initialization.
- Authenticated backend HTTP client using Firebase ID tokens.
- Cloud Functions v2 TypeScript source scaffold and health endpoint.
- Firestore deny-by-default security rules and empty indexes manifest.
- `.env.example` with public web-app placeholders.
- Demo mode remains the default and existing demo repository/UI is unchanged.

## Not yet production-ready
The current application screens use a synchronous `SalonRepository` backed by mock/local data. Firestore and backend APIs are asynchronous. The UI has not yet been migrated to use authenticated backend reads and mutations. Therefore the production Firebase mode must remain disabled. The health function is only a scaffold; it does not implement booking, waitlist, customer, consent, campaign or reporting APIs.

## Next engineering milestone
Migrate repository operations to async backend calls, implement tenant membership and role claims, and add transactional booking overlap protection and waitlist acceptance. Then add emulator tests before any cloud deployment.

## Change-control
No Firebase project, cloud resources, Vercel settings/deployments, n8n workflows, WhatsApp or telephony integrations were created, changed, connected, activated or deployed as part of this local preparation.

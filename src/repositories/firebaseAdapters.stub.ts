/**
 * NON-ACTIVE Firebase & Backend REST API Adapter Stubs.
 *
 * CHANGE CONTROL NOTICE:
 * Target future Firebase project (architecture context only): beautyparlour-007
 * NO Firebase SDK is installed or initialized here. Nothing connects to the cloud.
 * Every method throws NotConnectedError until separate user approval & backend provisioning.
 */

export const FUTURE_FIRESTORE_COLLECTION_PATHS = {
  users: (uid: string) => `/users/${uid}`,
  business: (businessId: string) => `/businesses/${businessId}`,
  subcollection: (
    businessId: string,
    col:
      | 'members'
      | 'services'
      | 'staff'
      | 'customers'
      | 'appointments'
      | 'waitlist'
      | 'campaigns'
      | 'calls'
      | 'conversations'
      | 'reviews'
      | 'notifications'
      | 'automationLogs'
      | 'events'
      | 'settings'
      | 'reports'
      | 'consentLogs'
      | 'auditLogs'
  ) => `/businesses/${businessId}/${col}`,
} as const;

export class NotConnectedError extends Error {
  constructor(operation: string) {
    super(
      `[BeautyParlour Stub] "${operation}" is disabled in demo mode. Firebase (beautyparlour-007) and backend APIs require separate approval before provisioning.`
    );
    this.name = 'NotConnectedError';
  }
}

export async function callFutureApiStub<T>(
  method: string,
  path: string,
  _options?: { idempotencyKey?: string; body?: unknown }
): Promise<T> {
  throw new NotConnectedError(`${method} ${path}`);
}

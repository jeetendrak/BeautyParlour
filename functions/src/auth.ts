import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import type { Request } from 'firebase-functions/v2/https';
import type { DecodedIdToken } from 'firebase-admin/auth';

export type BusinessRole = 'owner' | 'manager' | 'receptionist' | 'stylist';

export interface AuthenticatedBusinessMember {
  uid: string;
  businessId: string;
  memberId: string;
  name: string;
  email: string;
  role: BusinessRole;
}

export class AuthenticationError extends Error {
  constructor(message = 'Authentication required.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

export class AuthorizationError extends Error {
  constructor(message = 'You do not have access to this business.') {
    super(message);
    this.name = 'AuthorizationError';
  }
}

/**
 * Verify Firebase Authentication ID tokens on trusted backend requests.
 * Never accept user ID or role supplied only in the request body.
 */
export async function verifyFirebaseUser(req: Request): Promise<DecodedIdToken> {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    throw new AuthenticationError();
  }

  const token = header.slice('Bearer '.length).trim();

  if (!token) {
    throw new AuthenticationError();
  }

  try {
    return await getAuth().verifyIdToken(token, true);
  } catch {
    throw new AuthenticationError('Invalid or expired authentication token.');
  }
}

/**
 * Verify active membership inside the requested business.
 * Role and member identity are always read from trusted Firestore data.
 */
export async function requireBusinessMember(
  uid: string,
  businessId: string
): Promise<AuthenticatedBusinessMember> {
  if (!businessId || businessId.trim().length === 0) {
    throw new AuthorizationError('A valid business ID is required.');
  }

  const snapshot = await getFirestore()
    .collection('businesses')
    .doc(businessId)
    .collection('members')
    .where('uid', '==', uid)
    .where('status', '==', 'active')
    .limit(2)
    .get();

  if (snapshot.empty) {
    throw new AuthorizationError('No active membership found for this business.');
  }

  if (snapshot.size !== 1) {
    throw new AuthorizationError('Membership records are ambiguous. Contact the business owner.');
  }

  const document = snapshot.docs[0];
  const data = document.data();

  const allowedRoles: BusinessRole[] = [
    'owner',
    'manager',
    'receptionist',
    'stylist',
  ];

  if (!allowedRoles.includes(data.role)) {
    throw new AuthorizationError('Membership role is invalid.');
  }

  return {
    uid,
    businessId,
    memberId: document.id,
    name: typeof data.name === 'string' ? data.name : '',
    email: typeof data.email === 'string' ? data.email : '',
    role: data.role as BusinessRole,
  };
}

/**
 * Convenience guard for future business-scoped HTTP endpoints.
 */
export async function authenticateBusinessRequest(
  req: Request,
  businessId: string
): Promise<AuthenticatedBusinessMember> {
  const user = await verifyFirebaseUser(req);
  return requireBusinessMember(user.uid, businessId);
}

/**
 * Enforce an explicit role allow-list for a business operation.
 * Call this after authenticateBusinessRequest().
 *
 * Example:
 * const member = await authenticateBusinessRequest(req, businessId);
 * requireBusinessRole(member, ['owner', 'manager']);
 */
export function requireBusinessRole(
  member: AuthenticatedBusinessMember,
  allowedRoles: readonly BusinessRole[]
): AuthenticatedBusinessMember {
  if (!allowedRoles.includes(member.role)) {
    throw new AuthorizationError(
      'Your business role does not permit this operation.'
    );
  }

  return member;
}

/**
 * Check whether a member has one of the explicitly allowed roles.
 * Useful for conditional UI-independent backend decisions.
 */
export function hasBusinessRole(
  member: AuthenticatedBusinessMember,
  allowedRoles: readonly BusinessRole[]
): boolean {
  return allowedRoles.includes(member.role);
}

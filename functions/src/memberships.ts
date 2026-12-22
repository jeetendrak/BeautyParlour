import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import {
  AuthenticationError,
  AuthorizationError,
  verifyFirebaseUser,
  type BusinessRole,
} from './auth';

const allowedRoles: BusinessRole[] = [
  'owner',
  'manager',
  'receptionist',
  'stylist',
];

/**
 * Return active memberships from businesses/{businessId}/members/{memberId}
 * belonging to the authenticated user. This endpoint is read-only.
 */
export const getMyMemberships = onRequest(
  {
    region: 'asia-south1',
    cors: [
      'https://beautyparlour-one.vercel.app',
      'https://beautyparlour-git-feature-live-services-pricing-jeet-ead7.vercel.app',
      'https://beautyparlour-re3varjpy-jeet-ead7.vercel.app',
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
    ],
  },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({
        ok: false,
        message: 'Method not allowed.',
      });
      return;
    }

    try {
      const user = await verifyFirebaseUser(req);

      const snapshot = await getFirestore()
        .collectionGroup('members')
        .where('uid', '==', user.uid)
        .where('status', '==', 'active')
        .get();

      const memberships = snapshot.docs.flatMap((document) => {
        const path = document.ref.path.split('/');
        const data = document.data();

        // Accept only businesses/{businessId}/members/{memberId}.
        if (
          path.length !== 4 ||
          path[0] !== 'businesses' ||
          path[2] !== 'members' ||
          !allowedRoles.includes(data.role)
        ) {
          return [];
        }

        return [{
          businessId: path[1],
          memberId: document.id,
          name: typeof data.name === 'string' ? data.name : '',
          email: typeof data.email === 'string' ? data.email : '',
          role: data.role as BusinessRole,
        }];
      });

      res.status(200).json({
        ok: true,
        memberships,
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({
          ok: false,
          message: error.message,
        });
        return;
      }

      if (error instanceof AuthorizationError) {
        res.status(403).json({
          ok: false,
          message: error.message,
        });
        return;
      }

      logger.error('Membership discovery failed', error);

      res.status(503).json({
        ok: false,
        message: 'Unable to retrieve business memberships.',
      });
    }
  }
);

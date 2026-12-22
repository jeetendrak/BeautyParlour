import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { AuthenticationError, verifyFirebaseUser } from './auth';

initializeApp();
const db = getFirestore();

/**
 * Authenticated backend health endpoint.
 * This verifies identity and backend connectivity only.
 * It does not grant tenant or business access.
 */
export const health = onRequest(
  { region: 'asia-south1', cors: [
      'https://beautyparlour-one.vercel.app',
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
    ] },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }

    try {
      const user = await verifyFirebaseUser(req);
      await db.collection('_system').doc('health').get();

      res.status(200).json({
        ok: true,
        service: 'beautyparlour-api',
        mode: 'authenticated-backend-scaffold',
        authenticated: true,
        userId: user.uid,
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({ ok: false, message: error.message });
        return;
      }

      logger.error('Health check failed', error);
      res.status(503).json({
        ok: false,
        message: 'Backend unavailable.',
      });
    }
  }
);

export { getBusinessProfile, updateBusinessProfile } from './business';
export { getMyMemberships } from './memberships';
export { getBusinessWorkspace } from './workspace';
export { getBusinessServices, saveBusinessService } from './services';

export { getBusinessStaff, saveBusinessStaff } from './staff';

export { getBusinessOperations, saveBusinessOperation } from './operations';

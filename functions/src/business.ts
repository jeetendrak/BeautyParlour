import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import {
  AuthenticationError,
  AuthorizationError,
  authenticateBusinessRequest,
  requireBusinessRole,
} from './auth';

const cors = [
  'https://beautyparlour-one.vercel.app',
      'https://beautyparlour-git-feature-live-services-pricing-jeet-ead7.vercel.app',
      'https://beautyparlour-re3varjpy-jeet-ead7.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
];

const editableFields = [
  'name',
  'legalName',
  'city',
  'address',
  'phone',
  'email',
  'googleReviewUrl',
] as const;

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export const getBusinessProfile = onRequest(
  { region: 'asia-south1', cors },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }

    const businessId =
      typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';

    if (!businessId) {
      res.status(400).json({ ok: false, message: 'A businessId query parameter is required.' });
      return;
    }

    try {
      const member = await authenticateBusinessRequest(req, businessId);
      const snapshot = await getFirestore().collection('businesses').doc(member.businessId).get();

      if (!snapshot.exists) {
        res.status(404).json({ ok: false, message: 'Business not found.' });
        return;
      }

      const data = snapshot.data() ?? {};
      const profile: Record<string, unknown> = { id: snapshot.id };

      const fieldsByRole = {
        owner: ['name', 'legalName', 'city', 'address', 'phone', 'email', 'timezone', 'currency', 'googleReviewUrl', 'hours', 'createdAt'],
        manager: ['name', 'city', 'address', 'phone', 'email', 'timezone', 'currency', 'googleReviewUrl', 'hours'],
        receptionist: ['name', 'address', 'phone', 'email', 'googleReviewUrl', 'hours'],
        stylist: ['name', 'hours'],
      } as const;

      for (const field of fieldsByRole[member.role]) {
        if (data[field] !== undefined) profile[field] = data[field];
      }

      res.status(200).json({ ok: true, business: profile });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({ ok: false, message: error.message });
        return;
      }
      if (error instanceof AuthorizationError) {
        res.status(403).json({ ok: false, message: error.message });
        return;
      }
      logger.error('Business profile read failed', error);
      res.status(503).json({ ok: false, message: 'Unable to read business profile.' });
    }
  },
);

export const updateBusinessProfile = onRequest(
  { region: 'asia-south1', cors },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }

    const body = req.body ?? {};
    const businessId =
      typeof body.businessId === 'string' ? body.businessId.trim() : '';

    if (!businessId) {
      res.status(400).json({ ok: false, message: 'A businessId is required.' });
      return;
    }

    try {
      const member = await authenticateBusinessRequest(req, businessId);
      requireBusinessRole(member, ['owner']);

      const name = cleanText(body.name, 160);
      const legalName = cleanText(body.legalName, 160);
      const city = cleanText(body.city, 120);
      const address = cleanText(body.address, 500);
      const phone = cleanText(body.phone, 30);
      const email = cleanText(body.email, 254).toLowerCase();
      const googleReviewUrl = cleanText(body.googleReviewUrl, 2048);

      if (!name) {
        res.status(400).json({ ok: false, message: 'Salon name is required.' });
        return;
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ ok: false, message: 'Enter a valid business email.' });
        return;
      }

      if (googleReviewUrl) {
        try {
          const parsed = new URL(googleReviewUrl);
          if (parsed.protocol !== 'https:') throw new Error('Invalid protocol');
        } catch {
          res.status(400).json({ ok: false, message: 'Google review link must be a valid HTTPS URL.' });
          return;
        }
      }

      const businessRef = getFirestore().collection('businesses').doc(member.businessId);
      const snapshot = await businessRef.get();

      if (!snapshot.exists) {
        res.status(404).json({ ok: false, message: 'Business not found.' });
        return;
      }

      await businessRef.update({
        name,
        legalName,
        city,
        address,
        phone,
        email,
        googleReviewUrl,
        updatedAt: FieldValue.serverTimestamp(),
        updatedByUid: member.uid,
      });

      res.status(200).json({
        ok: true,
        business: {
          id: member.businessId,
          name,
          legalName,
          city,
          address,
          phone,
          email,
          googleReviewUrl,
          timezone: snapshot.data()?.timezone || 'Asia/Kolkata',
          currency: snapshot.data()?.currency || 'INR',
        },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({ ok: false, message: error.message });
        return;
      }
      if (error instanceof AuthorizationError) {
        res.status(403).json({ ok: false, message: error.message });
        return;
      }
      logger.error('Business profile update failed', error);
      res.status(503).json({ ok: false, message: 'Unable to save business profile.' });
    }
  },
);

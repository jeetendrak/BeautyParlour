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

const categories = ['Hair', 'Skin', 'Nails', 'Bridal', 'Spa', 'Grooming'] as const;
type Category = typeof categories[number];

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function validNumber(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) &&
    value >= min && value <= max;
}

function cleanAddOns(value: unknown): Array<{
  id: string; name: string; durationMin: number; priceInr: number; active: boolean;
}> | null {
  if (!Array.isArray(value) || value.length > 30) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const addOn = item as Record<string, unknown>;
    const name = cleanText(addOn.name, 100);
    if (!name || !validNumber(addOn.durationMin, 1, 600) ||
        !validNumber(addOn.priceInr, 0, 1000000)) return null;
    result.push({
      id: cleanText(addOn.id, 80) || getFirestore().collection('_ids').doc().id,
      name,
      durationMin: addOn.durationMin,
      priceInr: addOn.priceInr,
      active: addOn.active !== false,
    });
  }
  return result;
}

export const getBusinessServices = onRequest(
  { region: 'asia-south1', cors },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }
    const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, message: 'A businessId query parameter is required.' });
      return;
    }
    try {
      const member = await authenticateBusinessRequest(req, businessId);
      const snapshot = await getFirestore().collection('businesses')
        .doc(member.businessId).collection('services').get();
      const services = snapshot.docs.map(doc => ({ id: doc.id, businessId: member.businessId, ...doc.data() }));
      res.status(200).json({ ok: true, services });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({ ok: false, message: error.message }); return;
      }
      if (error instanceof AuthorizationError) {
        res.status(403).json({ ok: false, message: error.message }); return;
      }
      logger.error('Business services read failed', error);
      res.status(503).json({ ok: false, message: 'Unable to load salon services.' });
    }
  },
);

export const saveBusinessService = onRequest(
  { region: 'asia-south1', cors },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }
    const body = req.body ?? {};
    const businessId = typeof body.businessId === 'string' ? body.businessId.trim() : '';
    if (!businessId) {
      res.status(400).json({ ok: false, message: 'A businessId is required.' }); return;
    }
    try {
      const member = await authenticateBusinessRequest(req, businessId);
      requireBusinessRole(member, ['owner', 'manager']);
      const name = cleanText(body.name, 120);
      const category = body.category as Category;
      const description = cleanText(body.description, 1000);
      const durationMin = body.durationMin;
      const priceInr = body.priceInr;
      const rebookIntervalDays = body.rebookIntervalDays;
      const eligibleStaffIds = Array.isArray(body.eligibleStaffIds) && body.eligibleStaffIds.length <= 100
        ? [...new Set(body.eligibleStaffIds
            .filter((id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(id.trim()))
            .map((id: string) => id.trim()))]
        : [];
      const addOns = cleanAddOns(body.addOns);
      if (!name || !categories.includes(category) ||
          !validNumber(durationMin, 1, 1440) ||
          !validNumber(priceInr, 0, 10000000) ||
          !validNumber(rebookIntervalDays, 1, 3650) || !addOns ||
          typeof body.active !== 'boolean') {
        res.status(400).json({ ok: false, message: 'Check the service name, category, duration, price, rebooking interval and add-ons.' });
        return;
      }

      const businessRef = getFirestore().collection('businesses').doc(member.businessId);
      const servicesRef = businessRef.collection('services');
      const serviceId = cleanText(body.id, 120);
      if (serviceId && !/^[A-Za-z0-9_-]{1,120}$/.test(serviceId)) {
        res.status(400).json({ ok: false, message: 'Invalid service ID.' }); return;
      }
      const serviceRef = serviceId ? servicesRef.doc(serviceId) : servicesRef.doc();
      const existing = serviceId ? await serviceRef.get() : null;
      if (serviceId && !existing?.exists) {
        res.status(404).json({ ok: false, message: 'Service not found.' }); return;
      }
      const service = {
        name, category, description, durationMin, priceInr,
        rebookIntervalDays, eligibleStaffIds, addOns,
        active: body.active,
        updatedAt: FieldValue.serverTimestamp(),
        updatedByUid: member.uid,
        ...(existing?.exists ? {} : { createdAt: new Date().toISOString(), createdByUid: member.uid }),
      };
      await serviceRef.set(service, { merge: true });
      res.status(200).json({
        ok: true,
        service: { id: serviceRef.id, businessId: member.businessId, ...service,
          updatedAt: new Date().toISOString(),
          createdAt: existing?.data()?.createdAt || service.createdAt || new Date().toISOString() },
      });
    } catch (error) {
      if (error instanceof AuthenticationError) {
        res.status(401).json({ ok: false, message: error.message }); return;
      }
      if (error instanceof AuthorizationError) {
        res.status(403).json({ ok: false, message: error.message }); return;
      }
      logger.error('Business service save failed', error);
      res.status(503).json({ ok: false, message: 'Unable to save salon service.' });
    }
  },
);

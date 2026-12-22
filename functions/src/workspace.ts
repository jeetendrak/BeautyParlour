import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import {
  AuthenticationError,
  AuthorizationError,
  authenticateBusinessRequest,
  type BusinessRole,
} from './auth';

const cors = [
  'https://beautyparlour-one.vercel.app',
      'https://beautyparlour-git-feature-live-services-pricing-jeet-ead7.vercel.app',
      'https://beautyparlour-re3varjpy-jeet-ead7.vercel.app',
  'http://localhost:5173',
      'http://localhost:3000',
  'http://127.0.0.1:5173',
];

function todayInIndia(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function safeDate(value: unknown): unknown {
  if (value && typeof value === 'object' &&
      'toDate' in value &&
      typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return value;
}

function project(
  source: Record<string, unknown>,
  fields: readonly string[],
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const field of fields) {
    if (source[field] !== undefined) {
      result[field] = safeDate(source[field]);
    }
  }

  return result;
}

const businessFields: Record<BusinessRole, readonly string[]> = {
  owner: [
    'name', 'legalName', 'city', 'address', 'phone', 'email',
    'timezone', 'currency', 'googleReviewUrl', 'hours', 'plan',
  ],
  manager: [
    'name', 'city', 'address', 'phone', 'email',
    'timezone', 'currency', 'googleReviewUrl', 'hours',
  ],
  receptionist: [
    'name', 'address', 'phone', 'email', 'googleReviewUrl', 'hours',
  ],
  stylist: ['name', 'hours'],
};

const appointmentFields: Record<BusinessRole, readonly string[]> = {
  owner: [
    'customerName', 'customerPhone', 'serviceNameSnapshot',
    'staffNameSnapshot', 'date', 'startTime', 'endTime',
    'totalDurationMin', 'totalPriceInr', 'status', 'source',
  ],
  manager: [
    'customerName', 'customerPhone', 'serviceNameSnapshot',
    'staffNameSnapshot', 'date', 'startTime', 'endTime',
    'totalDurationMin', 'totalPriceInr', 'status', 'source',
  ],
  receptionist: [
    'customerName', 'customerPhone', 'serviceNameSnapshot',
    'staffNameSnapshot', 'date', 'startTime', 'endTime',
    'totalDurationMin', 'totalPriceInr', 'status', 'source',
  ],
  stylist: [
    'serviceNameSnapshot', 'date', 'startTime', 'endTime',
    'totalDurationMin', 'status',
  ],
};

const staffFields: Record<BusinessRole, readonly string[]> = {
  owner: ['name', 'title', 'initials', 'active', 'shiftStart', 'shiftEnd', 'breaks'],
  manager: ['name', 'title', 'initials', 'active', 'shiftStart', 'shiftEnd', 'breaks'],
  receptionist: ['name', 'title', 'initials', 'active'],
  stylist: ['name', 'title', 'initials', 'active'],
};

export const getBusinessWorkspace = onRequest(
  { region: 'asia-south1', cors },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).json({ ok: false, message: 'Method not allowed.' });
      return;
    }

    const businessId =
      typeof req.query.businessId === 'string'
        ? req.query.businessId.trim()
        : '';

    if (!businessId) {
      res.status(400).json({
        ok: false,
        message: 'A businessId query parameter is required.',
      });
      return;
    }

    try {
      const member = await authenticateBusinessRequest(req, businessId);
      const db = getFirestore();
      const businessRef = db.collection('businesses').doc(member.businessId);
      const businessSnapshot = await businessRef.get();

      if (!businessSnapshot.exists) {
        res.status(404).json({ ok: false, message: 'Business not found.' });
        return;
      }

      const today = todayInIndia();

      const [appointmentSnapshot, staffSnapshot, notificationSnapshot, reviewSnapshot] =
        await Promise.all([
          businessRef.collection('appointments')
            .where('date', '==', today)
            .get(),

          businessRef.collection('staff')
            .get(),

          member.role === 'owner' || member.role === 'manager' ||
          member.role === 'receptionist'
            ? businessRef.collection('notifications').limit(20).get()
            : Promise.resolve(null),

          member.role === 'owner' || member.role === 'manager'
            ? businessRef.collection('reviews').limit(20).get()
            : Promise.resolve(null),
        ]);

      const appointments = appointmentSnapshot.docs
        .map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            ...project(data, appointmentFields[member.role]),
            startTime: typeof data.startTime === 'string' ? data.startTime : '',
          };
        })
        .sort((a, b) => a.startTime.localeCompare(b.startTime));

      const completedAppointments = appointmentSnapshot.docs.filter(
        doc => doc.data().status === 'completed'
      );

      const completedRevenue = completedAppointments.reduce(
        (sum, doc) => {
          const amount = doc.data().totalPriceInr;
          return sum + (typeof amount === 'number' && Number.isFinite(amount) ? amount : 0);
        },
        0
      );

      const staff = staffSnapshot.docs.map(doc => ({
        id: doc.id,
        ...project(doc.data(), staffFields[member.role]),
      }));

      const notifications = notificationSnapshot?.docs.map(doc => ({
        id: doc.id,
        ...project(doc.data(), ['title', 'message', 'severity', 'createdAt', 'read']),
      })) ?? [];

      const reviews = reviewSnapshot?.docs.map(doc => ({
        id: doc.id,
        ...project(doc.data(), ['customerName', 'rating', 'feedback', 'route', 'createdAt']),
      })) ?? [];

      const business = {
        id: businessSnapshot.id,
        ...project(
          businessSnapshot.data() ?? {},
          businessFields[member.role],
        ),
      };

      res.status(200).json({
        ok: true,
        date: today,
        timezone: 'Asia/Kolkata',
        business,
        member: {
          uid: member.uid,
          memberId: member.memberId,
          name: member.name,
          email: member.email,
          role: member.role,
        },
        dashboard: {
          appointmentCount: appointments.length,
          completedAppointmentCount: completedAppointments.length,
          completedRevenueInr: completedRevenue,
          appointments,
          staff,
          notifications,
          reviews,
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

      logger.error('Business dashboard read failed', error);
      res.status(503).json({
        ok: false,
        message: 'Unable to load the business dashboard.',
      });
    }
  }
);

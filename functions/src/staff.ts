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
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
];

const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const timePattern = /^(?:[01]\\d|2[0-3]):[0-5]\\d$/;

function text(value: unknown, max = 160): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function listOfText(value: unknown, maxItems = 30, maxLength = 80): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === 'string')
    .map(item => item.trim().slice(0, maxLength)).filter(Boolean))].slice(0, maxItems);
}
function cleanBreaks(value: unknown) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 30) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    const day = text(row.day, 3);
    const start = text(row.start, 5);
    const end = text(row.end, 5);
    const label = text(row.label, 80);
    if (!days.includes(day as typeof days[number]) || !timePattern.test(start) ||
        !timePattern.test(end) || start >= end || !label) return null;
    result.push({ id: text(row.id, 80) || getFirestore().collection('_ids').doc().id, day, start, end, label });
  }
  return result;
}
function cleanLeaves(value: unknown) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 100) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const row = item as Record<string, unknown>;
    const date = text(row.date, 10);
    const reason = text(row.reason, 200);
    const status = row.status;
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date) || !reason ||
        (status !== 'pending' && status !== 'approved')) return null;
    result.push({ id: text(row.id, 80) || getFirestore().collection('_ids').doc().id, date, reason, status });
  }
  return result;
}

export const getBusinessStaff = onRequest({ region: 'asia-south1', cors }, async (req, res) => {
  if (req.method !== 'GET') { res.status(405).json({ ok: false, message: 'Method not allowed.' }); return; }
  const businessId = typeof req.query.businessId === 'string' ? req.query.businessId.trim() : '';
  if (!businessId) { res.status(400).json({ ok: false, message: 'A businessId query parameter is required.' }); return; }
  try {
    const member = await authenticateBusinessRequest(req, businessId);
    const snapshot = await getFirestore().collection('businesses').doc(member.businessId).collection('staff').get();
    const staff = snapshot.docs.map(doc => ({ id: doc.id, businessId: member.businessId, ...doc.data() }));
    res.status(200).json({ ok: true, staff });
  } catch (error) {
    if (error instanceof AuthenticationError) { res.status(401).json({ ok: false, message: error.message }); return; }
    if (error instanceof AuthorizationError) { res.status(403).json({ ok: false, message: error.message }); return; }
    logger.error('Business staff read failed', error);
    res.status(503).json({ ok: false, message: 'Unable to load salon staff.' });
  }
});

export const saveBusinessStaff = onRequest({ region: 'asia-south1', cors }, async (req, res) => {
  if (req.method !== 'POST') { res.status(405).json({ ok: false, message: 'Method not allowed.' }); return; }
  const body = req.body ?? {};
  const businessId = text(body.businessId, 120);
  if (!businessId) { res.status(400).json({ ok: false, message: 'A businessId is required.' }); return; }
  try {
    const member = await authenticateBusinessRequest(req, businessId);
    requireBusinessRole(member, ['owner', 'manager']);
    const name = text(body.name, 120);
    const title = text(body.title, 100) || 'Stylist';
    const phone = text(body.phone, 30);
    const email = text(body.email, 160).toLowerCase();
    const initials = name.split(/\\s+/).slice(0, 2).map((part: string) => part[0]?.toUpperCase() || '').join('') || 'ST';
    const skills = listOfText(body.skills);
    const workingDays = listOfText(body.workingDays, 7, 3).filter(day => days.includes(day as typeof days[number]));
    const shiftStart = text(body.shiftStart, 5);
    const shiftEnd = text(body.shiftEnd, 5);
    const breaks = cleanBreaks(body.breaks);
    const leaves = cleanLeaves(body.leaves);
    if (!name || !timePattern.test(shiftStart) || !timePattern.test(shiftEnd) ||
        shiftStart >= shiftEnd || !workingDays.length || !breaks || !leaves ||
        typeof body.active !== 'boolean' ||
        (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))) {
      res.status(400).json({ ok: false, message: 'Check the staff name, contact details, working days, shift times, breaks and leave entries.' });
      return;
    }
    const db = getFirestore();
    const collection = db.collection('businesses').doc(member.businessId).collection('staff');
    const staffId = text(body.id, 120);
    if (staffId && !/^[A-Za-z0-9_-]{1,120}$/.test(staffId)) {
      res.status(400).json({ ok: false, message: 'Invalid staff ID.' }); return;
    }
    const ref = staffId ? collection.doc(staffId) : collection.doc();
    const payload = {
      businessId: member.businessId, name, title, phone, email, initials, skills,
      workingDays, shiftStart, shiftEnd, breaks, leaves, active: body.active,
      updatedAt: FieldValue.serverTimestamp(),
      ...(body.avatarUrl ? { avatarUrl: text(body.avatarUrl, 1000) } : {}),
    };
    if (staffId) {
      const existing = await ref.get();
      if (!existing.exists) { res.status(404).json({ ok: false, message: 'Staff member not found.' }); return; }
      await ref.set(payload, { merge: true });
    } else {
      await ref.set({ ...payload, createdAt: FieldValue.serverTimestamp() });
    }
    const saved = await ref.get();
    res.status(200).json({ ok: true, staff: { id: ref.id, businessId: member.businessId, ...saved.data(), createdAt: saved.data()?.createdAt?.toDate?.().toISOString?.() ?? new Date().toISOString(), updatedAt: new Date().toISOString() } });
  } catch (error) {
    if (error instanceof AuthenticationError) { res.status(401).json({ ok: false, message: error.message }); return; }
    if (error instanceof AuthorizationError) { res.status(403).json({ ok: false, message: error.message }); return; }
    logger.error('Business staff save failed', error);
    res.status(503).json({ ok: false, message: 'Unable to save staff member.' });
  }
});

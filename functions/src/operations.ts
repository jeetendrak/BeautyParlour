import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import { AuthenticationError, AuthorizationError, authenticateBusinessRequest, requireBusinessRole } from './auth';

const cors = ['https://beautyparlour-one.vercel.app', 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173'];
const collections = ['appointments', 'customers', 'waitlist', 'retention', 'loyalty', 'reviews', 'automations', 'settings'];
const writers = ['owner', 'manager', 'receptionist'] as const;
const managers = ['owner', 'manager'] as const;
type Payload = Record<string, unknown>;

function sendError(res: any, error: unknown) {
  if (error instanceof AuthenticationError) return res.status(401).json({ ok: false, message: error.message });
  if (error instanceof AuthorizationError) return res.status(403).json({ ok: false, message: error.message });
  logger.error('Salon operations request failed', error);
  return res.status(500).json({ ok: false, message: error instanceof Error ? error.message : 'Unable to complete request.' });
}
function businessId(req: any): string {
  return req.method === 'GET' ? String(req.query.businessId || '') : String(req.body?.businessId || '');
}
function cleanText(value: unknown, max = 180): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function normalizeDate(value: string): string {
  const input = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
  const local = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(input);
  return local ? `${local[3]}-${local[2]}-${local[1]}` : '';
}
function validDate(value: string): boolean {
  const normalized = normalizeDate(value);
  if (!normalized) return false;
  const [year, month, day] = normalized.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;
}
function validTime(value: string): boolean { return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value); }
function minutes(value: string): number { const [h, m] = value.split(':').map(Number); return h * 60 + m; }

export const getBusinessOperations = onRequest({ region: 'asia-south1', cors }, async (req, res) => {
  if (req.method !== 'GET') return res.status(405).json({ ok: false, message: 'Method not allowed.' });
  try {
    const id = businessId(req);
    const member = await authenticateBusinessRequest(req, id);
    const db = getFirestore();
    const ref = db.collection('businesses').doc(member.businessId);
    const allowed = member.role === 'stylist' ? ['appointments'] : collections;
    const snapshots = await Promise.all(allowed.map(name => ref.collection(name).orderBy('updatedAt', 'desc').limit(100).get().catch(async () => ref.collection(name).limit(100).get())));
    const [serviceSnapshot, customerSnapshot] = await Promise.all([
      ref.collection('services').where('active', '==', true).limit(200).get(),
      ref.collection('customers').limit(300).get(),
    ]);
    const data: Record<string, unknown[]> = {};
    allowed.forEach((name, i) => {
      data[name] = snapshots[i].docs.map(doc => ({ id: doc.id, ...doc.data() }));
    });
    const staffSnapshot = await ref.collection('staff').where('active', '==', true).limit(200).get();
    data.staff = staffSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name || 'Unnamed staff member' }));
    if (data.loyalty?.length) {
      data.loyalty = await Promise.all((data.loyalty as any[]).map(async row => {
        const history = await ref.collection('loyalty').doc(String(row.id)).collection('pointsHistory').orderBy('updatedAt', 'desc').limit(50).get().catch(() => null);
        return { ...row, pointsHistory: history ? history.docs.map(doc => ({ id: doc.id, ...doc.data() })) : [] };
      }));
    }
    data.services = serviceSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name || '', priceInr: Number(doc.data().priceInr) || 0, durationMin: Number(doc.data().durationMin) || 60 }));
    data.customers = customerSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const appts = data.appointments || [];
    // Reconcile legacy appointments that were created before customer profiles
    // were automatically created. Persist a matching profile and link the
    // appointment so the Customers tab and dashboard stay consistent.
    const customerRows = (data.customers || []) as any[];
    const normalizePhone = (value: unknown) => cleanText(value, 30).replace(/\D/g, '');
    const normalizeName = (value: unknown) => cleanText(value, 180).toLocaleLowerCase('en-IN').replace(/\\s+/g, ' ');
    const customerByPhone = new Map<string, any>();
    const customerByName = new Map<string, any>();
    const customerById = new Map<string, any>();
    for (const customer of customerRows) {
      const phone = normalizePhone(customer.phone || customer.customerPhone);
      const name = normalizeName(customer.name || customer.customerName);
      if (phone) customerByPhone.set(phone, customer);
      if (name && !customerByName.has(name)) customerByName.set(name, customer);
      if (customer.id) customerById.set(String(customer.id), customer);
    }
    const repairBatch = db.batch();
    let repaired = false;
    for (const appointment of appts as any[]) {
      const name = cleanText(appointment.customerName, 180);
      if (!name) continue;
      const phone = normalizePhone(appointment.customerPhone);
      const current = appointment.customerId ? customerById.get(String(appointment.customerId)) : undefined;
      const currentName = normalizeName(current?.name || current?.customerName);
      const currentPhone = normalizePhone(current?.phone || current?.customerPhone);
      const currentMatches = Boolean(current) &&
        (phone ? currentPhone === phone : currentName === normalizeName(name));
      // A customerId is trusted only when its profile identity matches.
      // Prefer a phone match; use name matching only when no phone is available.
      let matched = currentMatches ? current : undefined;
      if (!matched && phone) matched = customerByPhone.get(phone);
      if (!matched && !phone) matched = customerByName.get(normalizeName(name));
      if (!matched) {
        const identity = phone || normalizeName(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
        const customerId = `legacy-${identity || cleanText(appointment.id, 80)}`;
        const customerRef = ref.collection('customers').doc(customerId);
        matched = { id: customerId, name, phone: cleanText(appointment.customerPhone, 30), email: '', notes: '', source: 'legacy-appointment' };
        repairBatch.set(customerRef, { name, phone: matched.phone, email: '', notes: '', source: 'legacy-appointment', createdAt: Timestamp.now(), updatedAt: Timestamp.now(), updatedBy: member.uid }, { merge: true });
        customerRows.push(matched);
        customerById.set(customerId, matched);
        if (phone) customerByPhone.set(phone, matched);
        customerByName.set(normalizeName(name), matched);
        repaired = true;
      }
      if (String(appointment.customerId || '') !== String(matched.id)) {
        repairBatch.update(ref.collection('appointments').doc(String(appointment.id)), { customerId: matched.id, customerName: name, customerPhone: cleanText(appointment.customerPhone, 30) || cleanText(matched.phone, 30), updatedAt: Timestamp.now() });
        appointment.customerId = matched.id;
        repaired = true;
      }
    }
    if (repaired) {
      await repairBatch.commit();
      data.customers = customerRows;
    }
    const completed = appts.filter((x: any) => x.status === 'completed');
    const now = new Date();
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const todayItems = appts.filter((x: any) => x.date === today);
    const revenue = completed.reduce((sum: number, x: any) => sum + (Number(x.totalPriceInr) || 0), 0);
    const customerKeys = new Set<string>();
    const customerIdentityById = new Map<string, string>();
    for (const customer of data.customers || []) {
      const row = customer as any;
      const phone = cleanText(row.phone || row.customerPhone, 30).replace(/\D/g, '');
      const name = cleanText(row.name || row.customerName).toLowerCase();
      const key = phone ? `phone:${phone}` : name ? `name:${name}` : `record:${cleanText(row.id, 140)}`;
      customerKeys.add(key);
      if (row.id) customerIdentityById.set(String(row.id), key);
    }
    for (const appointment of appts as any[]) {
      const customerId = cleanText(appointment.customerId, 140);
      const phone = cleanText(appointment.customerPhone, 30).replace(/\D/g, '');
      const name = cleanText(appointment.customerName).toLowerCase();
      const key = customerId
        ? (customerIdentityById.get(customerId) || `customer-id:${customerId}`)
        : phone ? `phone:${phone}` : name ? `name:${name}` : '';
      if (key) customerKeys.add(key);
    }
    return res.json({ ok: true, data, analytics: { appointments: appts.length, todayAppointments: todayItems.length, completed: completed.length, completedRevenueInr: revenue, customers: customerKeys.size, waitlist: (data.waitlist || []).filter((x: any) => x.status === 'waiting').length } });
  } catch (error) { return sendError(res, error); }
});

export const saveBusinessOperation = onRequest({ region: 'asia-south1', cors }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed.' });
  try {
    const body = (req.body || {}) as Payload;
    const id = cleanText(body.businessId, 120);
    const moduleName = cleanText(body.module, 40);
    const member = await authenticateBusinessRequest(req, id);
    if (!collections.includes(moduleName)) return res.status(400).json({ ok: false, message: 'Unsupported module.' });
    if (moduleName === 'settings' || moduleName === 'automations' || moduleName === 'loyalty' || moduleName === 'reviews' || moduleName === 'retention') requireBusinessRole(member, managers);
    else requireBusinessRole(member, writers);
    const input = (body.record && typeof body.record === 'object' ? body.record : {}) as Payload;
    const db = getFirestore();
    const collection = db.collection('businesses').doc(member.businessId).collection(moduleName);
    const now = Timestamp.now();
    const record: Payload = { ...input, updatedAt: now, updatedBy: member.uid };
    delete record.id;
    delete record.businessId;
    delete record.createdAt;
    if (moduleName === 'appointments') {
      const statusOnlyId = cleanText(input.id, 140);
      if (statusOnlyId && input.status !== undefined && input.date === undefined) {
        const status = cleanText(input.status, 30);
        const validStatuses = ['booked', 'confirmed', 'checked-in', 'in-progress', 'completed', 'cancelled', 'no-show'];
        if (!validStatuses.includes(status)) return res.status(400).json({ ok: false, message: 'Invalid appointment status.' });
        const target = collection.doc(statusOnlyId);
        const snapshot = await target.get();
        if (!snapshot.exists) return res.status(404).json({ ok: false, message: 'Appointment not found.' });
        const currentStatus = cleanText(snapshot.data()?.status, 30) || 'booked';
        const allowedTransitions: Record<string, string[]> = {
          booked: ['confirmed', 'cancelled', 'no-show'],
          confirmed: ['checked-in', 'cancelled', 'no-show'],
          'checked-in': ['in-progress', 'cancelled', 'no-show'],
          'in-progress': ['completed'],
          completed: [],
          cancelled: [],
          'no-show': [],
        };
        if (!(allowedTransitions[currentStatus] || []).includes(status)) {
          return res.status(409).json({ ok: false, message: `Appointment status cannot change from "${currentStatus}" to "${status}".` });
        }
        await target.update({ status, updatedAt: now, updatedBy: member.uid });
        return res.json({ ok: true, id: target.id });
      }
      const rawDate = cleanText(input.date, 20), date = normalizeDate(rawDate), start = cleanText(input.startTime, 5), end = cleanText(input.endTime, 5);
      const customerName = cleanText(input.customerName), service = cleanText(input.serviceNameSnapshot);
      const staffId = cleanText(input.staffId, 120);
      if (!validDate(date)) return res.status(400).json({ ok: false, message: `Invalid appointment date "${rawDate}". Please select a date using the date picker.` });
      if (!validTime(start) || !validTime(end)) return res.status(400).json({ ok: false, message: `Invalid appointment time: start="${start}", end="${end}".` });
      if (minutes(end) <= minutes(start)) return res.status(400).json({ ok: false, message: 'End time must be later than start time.' });
      if (!customerName) return res.status(400).json({ ok: false, message: 'Please enter or select a customer.' });
      if (!service) return res.status(400).json({ ok: false, message: 'Please enter or select a service.' });
      if (!staffId) return res.status(400).json({ ok: false, message: 'Please select an active staff member.' });
      const duration = minutes(end) - minutes(start);
      record.date = date; record.startTime = start; record.endTime = end; record.totalDurationMin = duration;
      record.status = cleanText(input.status, 30) || 'booked';
      if (!['booked', 'confirmed', 'checked-in', 'in-progress', 'completed', 'cancelled', 'no-show'].includes(String(record.status))) return res.status(400).json({ ok: false, message: 'Invalid appointment status.' });
      const staffSnap = await db.collection('businesses').doc(member.businessId).collection('staff').doc(staffId).get();
      if (!staffSnap.exists || staffSnap.data()?.active !== true) return res.status(400).json({ ok: false, message: 'Select an active staff member.' });
      const staffName = cleanText(staffSnap.data()?.name);
      record.staffId = staffId; record.staffNameSnapshot = staffName;
      record.customerName = customerName; record.serviceNameSnapshot = service;
      record.customerPhone = cleanText(input.customerPhone, 30);
      const customersCollection = db.collection('businesses').doc(member.businessId).collection('customers');
      const customerId = cleanText(input.customerId, 140);
      if (customerId) {
        const customerSnap = await customersCollection.doc(customerId).get();
        if (!customerSnap.exists) return res.status(400).json({ ok: false, message: 'Selected customer no longer exists. Please choose again.' });
        record.customerId = customerId;
        record.customerName = cleanText(customerSnap.data()?.name) || customerName;
        record.customerPhone = cleanText(customerSnap.data()?.phone, 30) || record.customerPhone;
      }
      const serviceId = cleanText(input.serviceId, 140);
      if (serviceId) {
        const serviceSnap = await db.collection('businesses').doc(member.businessId).collection('services').doc(serviceId).get();
        if (!serviceSnap.exists || serviceSnap.data()?.active !== true) return res.status(400).json({ ok: false, message: 'Selected service is unavailable. Please choose an active service.' });
        record.serviceId = serviceId;
        record.serviceNameSnapshot = cleanText(serviceSnap.data()?.name) || service;
        record.totalPriceInr = Number(serviceSnap.data()?.priceInr) || record.totalPriceInr;
      }
      record.totalPriceInr = Math.max(0, Number(input.totalPriceInr) || 0);
      record.source = 'dashboard';
      const requestedId = cleanText(input.id, 140);
      const ref = requestedId ? collection.doc(requestedId) : collection.doc();
      await db.runTransaction(async tx => {
        const existing = await tx.get(ref);
        const query = collection.where('date', '==', date).where('staffId', '==', staffId);
        const matches = await tx.get(query);
        const conflict = matches.docs.some(doc => doc.id !== ref.id && !['cancelled', 'no-show'].includes(String(doc.data().status)) && minutes(String(doc.data().startTime || '00:00')) < minutes(end) && minutes(String(doc.data().endTime || '00:00')) > minutes(start));
        if (conflict) throw new Error('This staff member already has an appointment during the selected time.');
        if (requestedId && !existing.exists) throw new Error('Appointment not found.');
        if (!customerId) {
          const phone = cleanText(record.customerPhone, 30);
          const normalizedPhone = phone.replace(/\D/g, '');
          let matchedCustomer: any;
          if (normalizedPhone) {
            const customerMatches = await tx.get(customersCollection.limit(300));
            matchedCustomer = customerMatches.docs.find(doc => cleanText(doc.data().phone, 30).replace(/\D/g, '') === normalizedPhone);
          }
          if (matchedCustomer) {
            record.customerId = matchedCustomer.id;
            record.customerName = cleanText(matchedCustomer.data().name) || customerName;
            record.customerPhone = cleanText(matchedCustomer.data().phone, 30) || phone;
          } else {
            const newCustomerRef = customersCollection.doc();
            tx.set(newCustomerRef, { name: customerName, phone, email: '', notes: '', createdAt: now, updatedAt: now, updatedBy: member.uid, source: 'appointment' });
            record.customerId = newCustomerRef.id;
          }
        }
        tx.set(ref, { ...record, createdAt: existing.exists ? existing.data()?.createdAt || now : now }, { merge: true });
      });
      return res.json({ ok: true, id: ref.id });
    }
    if (['waitlist', 'retention', 'loyalty'].includes(moduleName)) {
      const customerId = cleanText(input.customerId, 140);
      if (customerId) {
        const customerSnap = await db.collection('businesses').doc(member.businessId).collection('customers').doc(customerId).get();
        if (!customerSnap.exists) return res.status(400).json({ ok: false, message: 'Selected customer no longer exists. Please choose a saved customer.' });
        record.customerId = customerId;
        record.customerName = cleanText(customerSnap.data()?.name) || cleanText(input.customerName);
        record.customerPhone = cleanText(customerSnap.data()?.phone, 30) || cleanText(input.customerPhone, 30);
      }
    }
    if (moduleName === 'customers') {
      const name = cleanText(input.name), phone = cleanText(input.phone, 30);
      if (!name || !phone) return res.status(400).json({ ok: false, message: 'Customer name and phone are required.' });
      record.name = name; record.phone = phone; record.email = cleanText(input.email, 160); record.notes = cleanText(input.notes, 1000);
    } else if (moduleName === 'waitlist') {
      if (!cleanText(input.customerName) || !validDate(cleanText(input.date, 10))) return res.status(400).json({ ok: false, message: 'Waitlist customer and preferred date are required.' });
      record.customerName = cleanText(record.customerName || input.customerName); record.customerPhone = cleanText(record.customerPhone || input.customerPhone, 30); record.date = normalizeDate(cleanText(input.date)); record.status = cleanText(input.status) || 'waiting';
      if (!['waiting', 'contacted', 'booked', 'removed'].includes(String(record.status))) return res.status(400).json({ ok: false, message: 'Invalid waitlist status.' });
    } else if (moduleName === 'retention') {
      if (!cleanText(input.customerName) || !cleanText(input.customerPhone, 30)) return res.status(400).json({ ok: false, message: 'Retention record requires customer name and phone.' });
      record.customerName = cleanText(record.customerName || input.customerName); record.customerPhone = cleanText(record.customerPhone || input.customerPhone, 30); record.lastVisitDate = normalizeDate(cleanText(input.lastVisitDate, 10)); record.nextFollowUpDate = normalizeDate(cleanText(input.nextFollowUpDate, 10)); record.status = cleanText(input.status) || 'follow-up-due'; record.notes = cleanText(input.notes, 1000);
      if (!['follow-up-due', 'contacted', 'rebooked', 'inactive'].includes(String(record.status))) return res.status(400).json({ ok: false, message: 'Invalid retention status.' });
    } else if (moduleName === 'reviews') {
      const rating = Number(input.rating);
      if (!cleanText(input.customerName) || !Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ ok: false, message: 'Review requires a customer name and rating from 1 to 5.' });
      record.customerName = cleanText(input.customerName); record.rating = rating; record.feedback = cleanText(input.feedback, 2000); record.status = cleanText(input.status) || 'new';
    } else if (moduleName === 'loyalty') {
      if (!cleanText(input.customerName) || !cleanText(input.customerPhone, 30)) return res.status(400).json({ ok: false, message: 'Loyalty record requires customer name and phone.' });
      const customerId = cleanText(input.customerId, 140);
      if (!customerId) return res.status(400).json({ ok: false, message: 'Select a saved customer profile for the loyalty account.' });
      record.customerId = customerId;
      record.customerName = cleanText(record.customerName || input.customerName); record.customerPhone = cleanText(record.customerPhone || input.customerPhone, 30);
      const nextPoints = Math.max(0, Math.floor(Number(input.points) || 0));
      record.points = nextPoints; record.tier = cleanText(input.tier) || 'Member'; record.status = cleanText(input.status, 30).toLowerCase() || 'active';
      if (!['Member', 'Silver', 'Gold', 'Platinum'].includes(String(record.tier))) return res.status(400).json({ ok: false, message: 'Invalid membership tier.' });
      if (!['active', 'inactive', 'suspended'].includes(String(record.status))) return res.status(400).json({ ok: false, message: 'Invalid loyalty membership status.' });
      const customerRef = db.collection('businesses').doc(member.businessId).collection('customers').doc(customerId);
      const customerSnap = await customerRef.get();
      if (!customerSnap.exists) return res.status(400).json({ ok: false, message: 'Selected customer no longer exists. Please choose again.' });
      const duplicateQuery = await collection.where('customerId', '==', customerId).limit(10).get();
      const duplicates = duplicateQuery.docs.filter(doc => doc.id !== cleanText(input.id, 140));
      if (!cleanText(input.id, 140) && duplicates.some(doc => String(doc.data().status || 'active') === 'active')) {
        return res.status(409).json({ ok: false, message: 'This customer already has an active loyalty account. Edit the existing account instead.' });
      }
      const oldPoints = cleanText(input.id, 140) ? Number((await collection.doc(cleanText(input.id, 140)).get()).data()?.points) || 0 : 0;
      if (oldPoints !== nextPoints) {
        const reason = cleanText(input.pointsReason, 240);
        if (!reason) return res.status(400).json({ ok: false, message: 'Enter a reason for changing the points balance.' });
        record.pointsUpdatedAt = now;
        record.pointsUpdatedBy = member.uid;
        record.lastPointsChangeReason = reason;
        record.pointsHistoryEntry = { previousBalance: oldPoints, newBalance: nextPoints, change: nextPoints - oldPoints, reason, updatedAt: now, updatedBy: member.uid };
      }
      delete record.pointsReason;
    } else if (moduleName === 'automations') {
      if (!cleanText(input.name) || !cleanText(input.trigger)) return res.status(400).json({ ok: false, message: 'Automation name and trigger are required.' });
      record.name = cleanText(input.name); record.trigger = cleanText(input.trigger); record.channel = cleanText(input.channel) || 'in-app'; record.enabled = input.enabled === true; record.deliveryStatus = 'not-configured';
    } else if (moduleName === 'settings') {
      const key = cleanText(input.key, 80), value = input.value;
      if (!key || value === undefined) return res.status(400).json({ ok: false, message: 'Setting key and value are required.' });
      record.key = key; record.value = value;
    }
    const requestedId = cleanText(input.id, 140);
    const ref = requestedId ? collection.doc(requestedId) : collection.doc();
    const existing = requestedId ? await ref.get() : null;
    if (requestedId && !existing?.exists) return res.status(404).json({ ok: false, message: 'Record not found.' });
    await ref.set({ ...record, createdAt: existing?.data()?.createdAt || now }, { merge: true });
    if (moduleName === 'loyalty' && record.pointsHistoryEntry) {
      await ref.collection('pointsHistory').add(record.pointsHistoryEntry as Payload);
      await ref.update({ pointsHistoryEntry: FieldValue.delete() });
    } else if (moduleName === 'loyalty' && !existing?.exists) {
      await ref.collection('pointsHistory').add({ previousBalance: 0, newBalance: Number(record.points) || 0, change: Number(record.points) || 0, reason: cleanText(input.pointsReason, 240) || 'Opening balance', updatedAt: now, updatedBy: member.uid });
    }
    return res.json({ ok: true, id: ref.id });
  } catch (error) { return sendError(res, error); }
});

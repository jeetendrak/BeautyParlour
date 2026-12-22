/**
 * Client-side validation helpers mirroring future server-side schema checks.
 */

export interface ValidationErrors {
  [field: string]: string;
}

const PHONE_REGEX = /^(\+91[\s-]?)?[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidIndianPhone(value: string): boolean {
  const compact = value.replace(/[\s-]/g, '');
  return PHONE_REGEX.test(compact);
}

export function validateBookingInput(input: {
  customerName: string;
  customerPhone: string;
  serviceId: string;
  staffId: string;
  date: string;
  startTime: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.customerName.trim() || input.customerName.trim().length < 2) {
    errors.customerName = 'Enter customer full name (min 2 characters).';
  }
  if (!isValidIndianPhone(input.customerPhone)) {
    errors.customerPhone = 'Enter a valid 10-digit Indian mobile number.';
  }
  if (!input.serviceId) errors.serviceId = 'Select a service.';
  if (!input.staffId) errors.staffId = 'Assign an eligible staff member.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) errors.date = 'Choose a valid date.';
  if (!/^\d{2}:\d{2}$/.test(input.startTime)) errors.startTime = 'Choose a valid slot time.';
  return errors;
}

export function validateCustomerInput(input: {
  name: string;
  phone: string;
  email: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.name.trim()) errors.name = 'Customer name is required.';
  if (!isValidIndianPhone(input.phone)) errors.phone = 'Enter a valid Indian mobile number.';
  if (input.email.trim() && !EMAIL_REGEX.test(input.email.trim())) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export function validateServiceInput(input: {
  name: string;
  durationMin: number;
  priceInr: number;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.name.trim()) errors.name = 'Service name is required.';
  if (!Number.isFinite(input.durationMin) || input.durationMin < 10 || input.durationMin > 480) {
    errors.durationMin = 'Duration must be between 10 and 480 minutes.';
  }
  if (!Number.isFinite(input.priceInr) || input.priceInr < 0) {
    errors.priceInr = 'Price must be ₹0 or higher.';
  }
  return errors;
}

import { HttpError } from '../middleware/security';

export function validateOptionalEmail(email: string | null): string | null {
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Please enter a valid email address');
  }
  return email;
}

export function validateOptionalPhone(phone: string | null): string | null {
  if (!phone) return null;
  if (!/^[0-9+\-()\s]{6,25}$/.test(phone) || phone.replace(/\D/g, '').length < 6) {
    throw new HttpError(400, 'Please enter a valid phone number (at least 6 digits)');
  }
  return phone;
}

export function validateOptionalGstin(gstin: string | null): string | null {
  if (!gstin) return null;
  const upper = gstin.toUpperCase();
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(upper)) {
    throw new HttpError(400, 'Invalid GSTIN format (expected 15-character GSTIN)');
  }
  return upper;
}

export function validateOptionalStateCode(stateCode: string | null): string | null {
  if (!stateCode) return null;
  const clean = stateCode.trim();
  if (!/^[0-9]{2}$/.test(clean)) {
    throw new HttpError(400, 'State code must be a 2-digit numeric code (e.g. 29 or 33)');
  }
  return clean;
}

export function validateOptionalPincode(pincode: string | null): string | null {
  if (!pincode) return null;
  const clean = pincode.trim();
  if (!/^[0-9]{6}$/.test(clean)) {
    throw new HttpError(400, 'Pincode must be a 6-digit number');
  }
  return clean;
}

export function resolveEffectiveStateCode(stateCode: string | null, gstin: string | null): string | null {
  if (stateCode && stateCode.trim().length > 0) {
    return stateCode.trim();
  }
  if (gstin && /^[0-9]{2}/.test(gstin.trim())) {
    return gstin.trim().slice(0, 2);
  }
  return null;
}

export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

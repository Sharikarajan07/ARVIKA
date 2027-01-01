import { formatINR } from '../api';

export function formatCurrencyFromPaise(paise: number): string {
  return formatINR(paise);
}

/** Returns local system calendar date in YYYY-MM-DD (avoids UTC day drift in IST). */
export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns the first day of the local month in YYYY-MM-01. */
export function getLocalMonthStartString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}-01`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  return dateStr;
}

/**
 * Neutralizes spreadsheet formula injection (DDE / CSV injection) for cells starting
 * with =, +, -, @, \t, or \r while leaving negative numbers like -123.45 intact.
 */
export function csvCell(val: string | number | boolean | null | undefined): string {
  if (val === null || val === undefined) return '""';
  if (typeof val === 'number') {
    return `"${Number.isFinite(val) ? String(val) : ''}"`;
  }
  const s = String(val);
  const isNegativeNumeric = /^-\d+(\.\d+)?$/.test(s.trim());
  const safe = !isNegativeNumeric && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

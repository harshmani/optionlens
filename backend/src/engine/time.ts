const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;
const TZ_DATETIME_REGEX = /(Z|[+-]\d{2}:\d{2})$/i;
const MS_PER_DAY = 86_400_000;
const DAYS_PER_YEAR = 365;

/**
 * Validates that a YYYY-MM-DD string represents a real calendar date without rollover.
 */
export function assertValidDateString(dateStr: string, label = 'date'): void {
  if (!DATE_ONLY_REGEX.test(dateStr)) {
    throw new Error(`${label} must be in YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    throw new Error(`${label} "${dateStr}" is not a valid calendar date.`);
  }
}

/**
 * Parses a snapshot timestamp. Bare date-time strings (YYYY-MM-DDTHH:mm) are interpreted in IST (+05:30).
 */
export function parseSnapshotTimeIst(snapshotTime: string): Date {
  const trimmed = snapshotTime.trim();
  if (!trimmed) {
    throw new Error('Snapshot time is required.');
  }

  let normalized = trimmed;
  if (LOCAL_DATETIME_REGEX.test(trimmed)) {
    const datePart = trimmed.slice(0, 10);
    assertValidDateString(datePart, 'Snapshot date');
    normalized = trimmed.length === 16 ? `${trimmed}:00+05:30` : `${trimmed}+05:30`;
  } else if (!TZ_DATETIME_REGEX.test(trimmed)) {
    throw new Error('Snapshot time must be YYYY-MM-DDTHH:mm in IST or an ISO-8601 timestamp with timezone.');
  }

  const date = new Date(normalized);
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Snapshot time is invalid.');
  }
  return date;
}

/**
 * Parses an expiry date into 15:30:00 IST (+05:30).
 */
export function parseExpiryIst(expiryDate: string): Date {
  const trimmed = expiryDate.trim();
  assertValidDateString(trimmed, 'Expiry date');
  const date = new Date(`${trimmed}T15:30:00+05:30`);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Expiry date "${trimmed}" is invalid.`);
  }
  return date;
}

/**
 * Computes time to expiry in calendar years: (expiry 15:30 IST - snapshot time) / (86400s * 365).
 * Throws if the snapshot is at or after expiry.
 */
export function timeToExpiryYears(snapshotTime: string, expiryDate: string): number {
  const snap = parseSnapshotTimeIst(snapshotTime);
  const expiry = parseExpiryIst(expiryDate);
  const calendarDays = (expiry.getTime() - snap.getTime()) / MS_PER_DAY;
  if (calendarDays <= 0) {
    throw new Error(`Snapshot time is at or after expiry (${expiryDate} 15:30 IST).`);
  }
  return calendarDays / DAYS_PER_YEAR;
}

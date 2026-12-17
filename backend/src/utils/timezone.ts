/**
 * Strictly generates attendance timestamps and date keys in Asia/Kolkata (IST, UTC+05:30).
 * All attendance timestamps are generated exclusively by the backend.
 */
export const ATTENDANCE_TIMEZONE = 'Asia/Kolkata';

const istDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: ATTENDANCE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const istPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: ATTENDANCE_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export interface IstTimestamp {
  /** UTC Date object persisted in MongoDB for indexing and duration math */
  utcDate: Date;
  /** Canonical calendar date in Asia/Kolkata: YYYY-MM-DD */
  dateKey: string;
  /** ISO-8601 timestamp with explicit +05:30 offset: YYYY-MM-DDTHH:mm:ss.SSS+05:30 */
  isoIst: string;
  /** Human-readable time in IST: HH:mm:ss */
  timeIst: string;
  /** Hour (0-23) in Asia/Kolkata */
  hourIst: number;
}

/**
 * Converts a Date (default: current server instant) to canonical Asia/Kolkata representation.
 */
export function getIstTimestamp(date: Date = new Date()): IstTimestamp {
  const parts = istPartsFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  // Handle Intl quirk where midnight hour can be formatted as "24"
  const rawHour = map.hour === '24' ? '00' : map.hour;
  const ms = String(date.getMilliseconds()).padStart(3, '0');
  const dateKey = `${map.year}-${map.month}-${map.day}`;
  const timeIst = `${rawHour}:${map.minute}:${map.second}`;
  const isoIst = `${dateKey}T${timeIst}.${ms}+05:30`;

  return {
    utcDate: date,
    dateKey,
    isoIst,
    timeIst,
    hourIst: parseInt(rawHour, 10),
  };
}

/**
 * Returns today's YYYY-MM-DD date string strictly in Asia/Kolkata.
 */
export function getTodayIstDateKey(date: Date = new Date()): string {
  return istDateFormatter.format(date);
}

/**
 * Returns a YYYY-MM-DD date string offset by `daysOffset` days relative to today in Asia/Kolkata.
 */
export function getRelativeIstDateKey(daysOffset: number, baseDate: Date = new Date()): string {
  const shifted = new Date(baseDate.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  return getTodayIstDateKey(shifted);
}

/**
 * Validates YYYY-MM-DD string and returns an array of date keys inclusive between start and end.
 */
export function enumerateDateKeys(startDate: string, endDate: string): string[] {
  const keys: string[] = [];
  const start = new Date(`${startDate}T00:00:00+05:30`);
  const end = new Date(`${endDate}T00:00:00+05:30`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return keys;
  }

  let cursor = start;
  while (cursor <= end && keys.length <= 366) {
    keys.push(getTodayIstDateKey(cursor));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return keys;
}

/**
 * Calculates whole minutes between two Dates (non-negative).
 */
export function computeDurationMinutes(start: Date, end: Date): number {
  const diffMs = end.getTime() - start.getTime();
  return Math.max(0, Math.round(diffMs / 60000));
}

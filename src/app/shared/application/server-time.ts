const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_ZONE  = /(Z|[+-]\d{2}:?\d{2})$/i;

/**
 * Parses a timestamp sent by the backend.
 *
 * - A date without time ("2026-12-23") is a calendar day: it maps to local midnight, so it never
 *   shows as the previous day west of UTC.
 * - A timestamp with an offset is an exact instant.
 * - A timestamp without an offset comes from the server clock, which runs in UTC.
 */
export function parseServerDateTime(value: string | Date | number | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') return new Date(value);
  const text = value.trim();
  let date: Date;
  if (DATE_ONLY.test(text)) {
    const [y, m, d] = text.split('-').map(Number);
    date = new Date(y, m - 1, d);
  } else if (text.includes('T') && !HAS_ZONE.test(text)) {
    date = new Date(text + 'Z');
  } else {
    date = new Date(text);
  }
  return isNaN(date.getTime()) ? null : date;
}

/**
 * Parses a value for display without guessing its time zone: a bare calendar day maps to local
 * midnight and anything else is read as the browser would.
 */
export function parseCalendarValue(value: string | Date | number | null | undefined): Date | null {
  if (typeof value === 'string' && DATE_ONLY.test(value.trim())) return parseServerDateTime(value);
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return isNaN(date.getTime()) ? null : date;
}

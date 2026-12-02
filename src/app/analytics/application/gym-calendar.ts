/**
 * Calendar of the gym. The backend reasons about opening hours, peaks and "today" on the gym's time zone
 * (spottrack.time-zone, America/Lima by default), so date windows are built on that same calendar instead of
 * the browser's, which may sit in another zone.
 */
export const GYM_TIME_ZONE = 'America/Lima';

/** Longest window the analytics endpoints accept, both ends included. */
export const MAX_RANGE_DAYS = 366;

export interface DateRange { from: string; to: string; }

/** Local calendar date of a Date picked in the browser, as yyyy-MM-dd (toISOString would shift it to UTC). */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Today on the gym's calendar, as yyyy-MM-dd. */
export function gymToday(now: Date = new Date()): string {
  // en-CA formats dates as yyyy-MM-dd.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: GYM_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

/** Shifts a yyyy-MM-dd date by whole days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1, d + days));
  return shifted.toISOString().slice(0, 10);
}

/** Days covered by an inclusive range. */
export function spanDays(range: DateRange): number {
  const start = Date.parse(`${range.from}T00:00:00Z`);
  const end   = Date.parse(`${range.to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000) + 1;
}

/** Whether the backend accepts the range: from on or before to, at most MAX_RANGE_DAYS days. */
export function isValidRange(range: DateRange): boolean {
  const days = spanDays(range);
  return days >= 1 && days <= MAX_RANGE_DAYS;
}

/** Inclusive range ending today on the gym's calendar that spans the given number of days. */
export function lastDays(days: number, now: Date = new Date()): DateRange {
  const to = gymToday(now);
  return { from: addDays(to, -(days - 1)), to };
}

/** Time of day on the gym's clock, as HH:mm. */
export function gymTime(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: GYM_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(date);
}

export type CustomRangeProblem = 'reversed' | 'future';

/**
 * Why a range typed by the user cannot be used, or null when it can: the end may not be before the
 * start, and the range may not start after today (there is no usage to show yet).
 */
export function customRangeProblem(range: DateRange, today: string = gymToday()): CustomRangeProblem | null {
  if (range.to < range.from) return 'reversed';
  if (range.from > today) return 'future';
  return null;
}

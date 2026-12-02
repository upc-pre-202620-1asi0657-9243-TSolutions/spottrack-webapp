import { parseServerDateTime } from './server-time';

describe('parseServerDateTime', () => {
  it('reads a timestamp without offset as UTC (the server clock)', () => {
    expect(parseServerDateTime('2026-12-02T03:48:50.164332')?.toISOString()).toBe('2026-12-02T03:48:50.164Z');
  });

  it('keeps timestamps that already carry an offset', () => {
    expect(parseServerDateTime('2026-12-02T03:48:50Z')?.toISOString()).toBe('2026-12-02T03:48:50.000Z');
    expect(parseServerDateTime('2026-12-01T22:48:50-05:00')?.toISOString()).toBe('2026-12-02T03:48:50.000Z');
  });

  it('reads a calendar day as local midnight', () => {
    const day = parseServerDateTime('2026-12-23')!;
    expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2026, 11, 23, 0]);
  });

  it('returns null for empty or invalid values', () => {
    expect(parseServerDateTime(null)).toBeNull();
    expect(parseServerDateTime('')).toBeNull();
    expect(parseServerDateTime('not a date')).toBeNull();
  });
});

import { addDays, customRangeProblem, gymTime, gymToday, isValidRange, lastDays, spanDays } from './gym-calendar';

describe('gym calendar', () => {
  it('reads today on the gym calendar, not on UTC', () => {
    // 03:00 UTC on Dec 1st is still Nov 30th in Lima.
    expect(gymToday(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11-30');
    expect(gymToday(new Date('2026-12-01T06:00:00Z'))).toBe('2026-12-01');
  });

  it('builds an inclusive range ending on the gym day', () => {
    expect(lastDays(7, new Date('2026-12-01T03:00:00Z'))).toEqual({ from: '2026-11-24', to: '2026-11-30' });
    expect(lastDays(1, new Date('2026-03-01T12:00:00Z'))).toEqual({ from: '2026-03-01', to: '2026-03-01' });
  });

  it('shifts dates across month and year boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
  });

  it('accepts up to 366 days, both ends included, like the backend', () => {
    expect(spanDays({ from: '2026-01-01', to: '2026-01-01' })).toBe(1);
    expect(isValidRange({ from: '2025-01-01', to: '2026-01-01' })).toBe(true);
    expect(isValidRange({ from: '2024-12-31', to: '2026-01-01' })).toBe(false);
    expect(isValidRange({ from: '2026-01-02', to: '2026-01-01' })).toBe(false);
  });

  it('reads the time of day on the gym clock', () => {
    // 03:05 UTC is 22:05 of the day before in Lima.
    expect(gymTime(new Date('2026-12-01T03:05:00Z'))).toBe('22:05');
    expect(gymTime(new Date('2026-12-01T17:00:00Z'))).toBe('12:00');
  });
});

describe('customRangeProblem', () => {
  it('rejects an end date before the start date', () => {
    expect(customRangeProblem({ from: '2026-12-31', to: '2026-01-01' }, '2026-12-01')).toBe('reversed');
  });

  it('rejects a range that starts in the future', () => {
    expect(customRangeProblem({ from: '2030-01-01', to: '2030-01-31' }, '2026-12-01')).toBe('future');
  });

  it('accepts a range up to today, including one that reaches into the future', () => {
    expect(customRangeProblem({ from: '2026-11-01', to: '2026-12-01' }, '2026-12-01')).toBeNull();
    expect(customRangeProblem({ from: '2026-11-15', to: '2026-12-15' }, '2026-12-01')).toBeNull();
  });
});

import { sanitizeDni } from './gym-whitelist';

describe('sanitizeDni', () => {
  it('drops letters and symbols', () => {
    expect(sanitizeDni('abcdefgh')).toBe('');
    expect(sanitizeDni('12a34-56b78')).toBe('12345678');
  });

  it('keeps at most 8 digits', () => {
    expect(sanitizeDni('1234567890')).toBe('12345678');
  });
});

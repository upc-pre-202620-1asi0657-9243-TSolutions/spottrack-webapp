import { greetingName } from './client-home.component';

describe('greetingName', () => {
  it('greets by first name when the profile has one', () => {
    expect(greetingName('Ana', 'e2e.client@example.com')).toBe('Ana');
  });

  it('falls back to the email name, never the whole address', () => {
    expect(greetingName(null, 'e2e.client.1796183219080@example.com')).toBe('e2e.client.1796183219080');
    expect(greetingName('  ', undefined)).toBe('');
  });
});

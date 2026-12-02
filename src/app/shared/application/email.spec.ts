import { isValidEmail } from './email';

describe('isValidEmail', () => {
  it.each(['carla.benites@andesfitness.pe', 'a+b@mail.co', 'x_y@sub.domain.com'])('accepts %s', email => {
    expect(isValidEmail(email)).toBe(true);
  });

  it.each(['not-an-email', 'a@b', 'a@b.', '@mail.com', 'a b@mail.com', '', null])('rejects %s', email => {
    expect(isValidEmail(email)).toBe(false);
  });
});

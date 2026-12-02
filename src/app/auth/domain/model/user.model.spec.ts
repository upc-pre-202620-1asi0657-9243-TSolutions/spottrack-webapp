import { homeRouteFor, UserRole } from './user.model';

describe('homeRouteFor', () => {
  it('sends each role to its own landing page', () => {
    expect(homeRouteFor(UserRole.ADMIN)).toBe('/dashboard');
    expect(homeRouteFor(UserRole.TECHNICIAN)).toBe('/technician/tickets');
    expect(homeRouteFor(UserRole.CLIENT)).toBe('/map');
  });

  it('sends anyone without a role to the login page', () => {
    expect(homeRouteFor(undefined)).toBe('/login');
    expect(homeRouteFor(null)).toBe('/login');
  });
});

export enum UserRole {
  ADMIN      = 'ROLE_ADMIN',
  CLIENT     = 'ROLE_CLIENT',
  TECHNICIAN = 'ROLE_TECHNICIAN',
}

/** Landing page of each role; anyone else goes to the login page. */
export function homeRouteFor(role: UserRole | null | undefined): string {
  switch (role) {
    case UserRole.ADMIN:      return '/dashboard';
    case UserRole.TECHNICIAN: return '/technician/tickets';
    case UserRole.CLIENT:     return '/map';
    default:                  return '/login';
  }
}

export interface User {
  id:    number;
  email: string;
  name:  string;
  role:  UserRole;
}

export enum UserRole {
  ADMIN      = 'ROLE_ADMIN',
  CLIENT     = 'ROLE_CLIENT',
  TECHNICIAN = 'ROLE_TECHNICIAN',
}

export interface User {
  id:    number;
  email: string;
  name:  string;
  role:  UserRole;
}

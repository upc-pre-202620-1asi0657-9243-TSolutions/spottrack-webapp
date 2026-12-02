/** Same rule as registration and the backend: 8 to 72 characters. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

/**
 * Checks a change-password form before it reaches the backend.
 * Returns the i18n key of the first problem, or null when the form can be sent.
 */
export function changePasswordError(current: string, next: string, confirm: string): string | null {
  if (!current) return 'auth.changePassword.error.currentRequired';
  if (next.length < PASSWORD_MIN_LENGTH) return 'auth.changePassword.error.tooShort';
  if (next.length > PASSWORD_MAX_LENGTH) return 'auth.changePassword.error.tooLong';
  if (next !== confirm) return 'auth.changePassword.error.noMatch';
  if (next === current) return 'auth.changePassword.error.sameAsCurrent';
  return null;
}

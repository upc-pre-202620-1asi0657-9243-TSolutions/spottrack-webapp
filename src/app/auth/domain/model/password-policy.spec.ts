import { changePasswordError } from './password-policy';
import { changePasswordFailureKey } from '../../application/password.store';

describe('changePasswordError', () => {
  it('requires the current password', () => {
    expect(changePasswordError('', 'abcd1234', 'abcd1234')).toBe('auth.changePassword.error.currentRequired');
  });

  it('rejects new passwords shorter than 8 characters', () => {
    expect(changePasswordError('old-secret', 'abc12', 'abc12')).toBe('auth.changePassword.error.tooShort');
    expect(changePasswordError('old-secret', '12', '12')).toBe('auth.changePassword.error.tooShort');
  });

  it('rejects new passwords longer than 72 characters', () => {
    const long = 'x'.repeat(73);
    expect(changePasswordError('old-secret', long, long)).toBe('auth.changePassword.error.tooLong');
  });

  it('rejects a confirmation that does not match', () => {
    expect(changePasswordError('old-secret', 'abcd1234', 'abcd12345')).toBe('auth.changePassword.error.noMatch');
  });

  it('rejects reusing the current password', () => {
    expect(changePasswordError('abcd1234', 'abcd1234', 'abcd1234')).toBe('auth.changePassword.error.sameAsCurrent');
  });

  it('accepts a valid change', () => {
    expect(changePasswordError('old-secret', 'abcd1234', 'abcd1234')).toBeNull();
  });
});

describe('changePasswordFailureKey', () => {
  it('reports a wrong current password from the backend validation error', () => {
    expect(changePasswordFailureKey({
      status: 400,
      error: { code: 'VALIDATION_ERROR', message: 'Validation failed: password', details: 'Current password is incorrect.' },
    })).toBe('auth.changePassword.error.wrongCurrent');
  });

  it('reports a new password the backend rejected for its length', () => {
    expect(changePasswordFailureKey({
      status: 400,
      error: { code: 'VALIDATION_ERROR', message: 'Validation failed: request-body', details: 'Field newPassword: must be between 8 and 72 characters' },
    })).toBe('auth.changePassword.error.tooShort');
  });

  it('falls back to the generic message', () => {
    expect(changePasswordFailureKey({ status: 500 })).toBe('auth.changePassword.error.failed');
  });
});

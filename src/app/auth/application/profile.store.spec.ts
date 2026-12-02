import { profileFromTechnician } from './profile.store';

describe('profileFromTechnician', () => {
  it('splits the roster name and keeps the account email', () => {
    expect(profileFromTechnician({ id: 't-1', name: 'Jorge Huamán Quispe' }, 'jorge@gym.pe')).toEqual({
      id: 0, fullName: 'Jorge Huamán Quispe', email: 'jorge@gym.pe', phoneNumber: null,
      firstName: 'Jorge', lastName: 'Huamán Quispe', dni: null,
    });
  });

  it('copes with an empty name', () => {
    const profile = profileFromTechnician({ id: 't-1', name: '' }, 'jorge@gym.pe');
    expect(profile.fullName).toBe('');
    expect(profile.firstName).toBeNull();
    expect(profile.lastName).toBeNull();
  });
});

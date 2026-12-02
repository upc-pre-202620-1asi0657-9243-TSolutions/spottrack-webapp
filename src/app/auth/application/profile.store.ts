import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProfileApiService, ProfileSummary } from '../infrastructure/profile-api.service';
import { TechnicianApi } from '../../settings/infrastructure/technician-api';
import { TechnicianResource } from '../../settings/infrastructure/technician-response';

/** A technician has no profile in the profiles context: the roster entry gives the name. */
export function profileFromTechnician(technician: TechnicianResource, email: string): ProfileSummary {
  const name  = (technician.name ?? '').trim();
  const parts = name.split(/\s+/).filter(Boolean);
  return {
    id:          0,
    fullName:    name,
    email,
    phoneNumber: null,
    firstName:   parts[0] ?? null,
    lastName:    parts.slice(1).join(' ') || null,
    dni:         null,
  };
}

@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private readonly api        = inject(ProfileApiService);
  private readonly technicianApi = inject(TechnicianApi);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _profile = signal<ProfileSummary | null>(null);
  private readonly _loading = signal(false);
  private readonly _error   = signal<string | null>(null);

  private readonly _saving      = signal(false);
  private readonly _saveError   = signal<string | null>(null);
  private readonly _saveSuccess = signal(false);

  readonly profile = this._profile.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error   = this._error.asReadonly();

  readonly saving      = this._saving.asReadonly();
  readonly saveError   = this._saveError.asReadonly();
  readonly saveSuccess = this._saveSuccess.asReadonly();

  loadClientProfile(): void {
    this._loading.set(true);
    this._error.set(null);
    this.api.getMyClientProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: profile => { this._profile.set(profile); this._loading.set(false); },
        error: (err: unknown) => {
          this._error.set(err instanceof Error ? err.message : 'Error al cargar el perfil');
          this._loading.set(false);
        },
      });
  }

  loadAdminProfile(): void {
    this._loading.set(true);
    this._error.set(null);
    this.api.getMyAdminProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: profile => { this._profile.set(profile); this._loading.set(false); },
        error: (err: unknown) => {
          this._error.set(err instanceof Error ? err.message : 'Error al cargar el perfil');
          this._loading.set(false);
        },
      });
  }

  loadTechnicianProfile(email: string): void {
    this._loading.set(true);
    this._error.set(null);
    this.technicianApi.getMyTechnician()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: technician => { this._profile.set(profileFromTechnician(technician, email)); this._loading.set(false); },
        error: () => {
          // Older backends have no /maintenance/technicians/me: the page falls back to the email.
          this._profile.set(null);
          this._loading.set(false);
        },
      });
  }

  updateClientProfile(firstName: string, lastName: string, phoneNumber: string, dni: string): void {
    this.save(this.api.updateClientProfile({ firstName, lastName, phoneNumber, dni }));
  }

  updateAdminProfile(firstName: string, lastName: string, phoneNumber: string, dni: string): void {
    this.save(this.api.updateAdminProfile({ firstName, lastName, phoneNumber, dni }));
  }

  private save(request: ReturnType<ProfileApiService['updateClientProfile']>): void {
    this._saving.set(true);
    this._saveError.set(null);
    this._saveSuccess.set(false);
    request
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: updated => {
          this._profile.set(updated);
          this._saving.set(false);
          this._saveSuccess.set(true);
        },
        error: (err: unknown) => {
          this._saveError.set(err instanceof Error ? err.message : 'No se pudo guardar el perfil');
          this._saving.set(false);
        },
      });
  }

  clearSaveStatus(): void {
    this._saveError.set(null);
    this._saveSuccess.set(false);
  }
}

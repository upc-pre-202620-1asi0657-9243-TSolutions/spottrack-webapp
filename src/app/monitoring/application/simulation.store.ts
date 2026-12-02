import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { GymSimulationResource, SimulationApi } from '../infrastructure/simulation-api';

/** Simulated traffic toggle of the admin's gym (IoT page). */
@Injectable({ providedIn: 'root' })
export class SimulationStore {
  private readonly api = inject(SimulationApi);

  private readonly statusSignal  = signal<GymSimulationResource | null>(null);
  private readonly loadingSignal = signal(false);
  private readonly savingSignal  = signal(false);
  private readonly errorSignal   = signal<string | null>(null);

  readonly status  = this.statusSignal.asReadonly();
  readonly loading = this.loadingSignal.asReadonly();
  readonly saving  = this.savingSignal.asReadonly();
  /** Backend message, or null; the view falls back to its own text when it is empty. */
  readonly error   = this.errorSignal.asReadonly();

  readonly enabled     = computed(() => this.statusSignal()?.enabled ?? false);
  readonly sensorCount = computed(() => this.statusSignal()?.sensorCount ?? 0);

  load(gymId: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.api.getGymSimulation(gymId).subscribe({
      next: status => { this.statusSignal.set(status); this.loadingSignal.set(false); },
      error: err => { this.errorSignal.set(this.formatError(err)); this.loadingSignal.set(false); },
    });
  }

  /**
   * Turns simulated traffic on/off. On failure the last known state is kept and
   * `failed` lets the view put a toggle the user already flipped back in place.
   */
  setEnabled(gymId: string, enabled: boolean, failed?: () => void): void {
    this.savingSignal.set(true);
    this.errorSignal.set(null);
    this.api.setGymSimulation(gymId, enabled).subscribe({
      next: status => { this.statusSignal.set(status); this.savingSignal.set(false); },
      error: err => {
        this.errorSignal.set(this.formatError(err));
        this.savingSignal.set(false);
        failed?.();
      },
    });
  }

  private formatError(error: unknown): string {
    if (error instanceof HttpErrorResponse) return error.error?.message ?? '';
    if (error instanceof Error) return error.message;
    return '';
  }
}

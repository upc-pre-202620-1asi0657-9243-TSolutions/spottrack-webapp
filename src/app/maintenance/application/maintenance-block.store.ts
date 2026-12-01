import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { MaintenanceBlockApi, PEAK_HOURS_ERROR_CODE, PeakHoursBlockedResource, toPeakHoursRejection } from '../infrastructure/maintenance-block-api';
import { BlockInterval, MaintenanceBlock, OPEN_BLOCK_STATUSES, PeakHoursRejection } from '../domain/model/maintenance-block.entity';

interface PendingRequest {
  equipmentId: string;
  reason:      string;
}

/**
 * Preventive maintenance blocks (US24). Peak hours come from the backend policy, never from the
 * fixed notice of the ticket form: a 422 carries the peak slots and valley alternatives to apply.
 */
@Injectable({ providedIn: 'root' })
export class MaintenanceBlockStore {
  private readonly api = inject(MaintenanceBlockApi);

  private readonly blocksSignal    = signal<MaintenanceBlock[]>([]);
  private readonly loadingSignal   = signal(false);
  private readonly savingSignal    = signal(false);
  private readonly errorSignal     = signal<string | null>(null);
  private readonly rejectionSignal = signal<PeakHoursRejection | null>(null);
  private readonly createdSignal   = signal<MaintenanceBlock | null>(null);
  private pending: PendingRequest | null = null;

  readonly blocks    = this.blocksSignal.asReadonly();
  readonly loading   = this.loadingSignal.asReadonly();
  readonly saving    = this.savingSignal.asReadonly();
  readonly error     = this.errorSignal.asReadonly();
  readonly rejection = this.rejectionSignal.asReadonly();
  readonly created   = this.createdSignal.asReadonly();

  /** Open blocks first (soonest first), then the closed ones, newest first. */
  readonly sortedBlocks = computed(() => {
    const open = this.blocks().filter(b => OPEN_BLOCK_STATUSES.includes(b.status));
    const closed = this.blocks().filter(b => !OPEN_BLOCK_STATUSES.includes(b.status));
    return [
      ...open.sort((a, b) => a.start.localeCompare(b.start)),
      ...closed.sort((a, b) => b.start.localeCompare(a.start)),
    ];
  });

  load(equipmentId: string): void {
    this.loadingSignal.set(true);
    this.api.list(equipmentId).subscribe({
      next: list => { this.blocksSignal.set(list); this.loadingSignal.set(false); },
      error: err => { this.blocksSignal.set([]); this.errorSignal.set(this.formatError(err)); this.loadingSignal.set(false); },
    });
  }

  clearList(): void { this.blocksSignal.set([]); }

  schedule(equipmentId: string, interval: BlockInterval, reason: string): void {
    this.pending = { equipmentId, reason };
    this.savingSignal.set(true);
    this.errorSignal.set(null);
    this.rejectionSignal.set(null);
    this.createdSignal.set(null);
    this.api.schedule(equipmentId, interval, reason).subscribe({
      next: block => {
        this.createdSignal.set(block);
        this.blocksSignal.update(list => [block, ...list.filter(b => b.id !== block.id)]);
        this.savingSignal.set(false);
      },
      error: err => {
        if (err instanceof HttpErrorResponse && err.status === 422 && err.error?.code === PEAK_HOURS_ERROR_CODE) {
          this.rejectionSignal.set(toPeakHoursRejection(err.error as PeakHoursBlockedResource));
        } else {
          this.errorSignal.set(this.formatError(err));
        }
        this.savingSignal.set(false);
      },
    });
  }

  /** Schedules one of the valley intervals the backend suggested, for the same machine and reason. */
  applyAlternative(alternative: BlockInterval): void {
    if (!this.pending) return;
    this.schedule(this.pending.equipmentId, alternative, this.pending.reason);
  }

  cancel(block: MaintenanceBlock): void {
    this.errorSignal.set(null);
    this.api.cancel(block.id).subscribe({
      next: updated => this.blocksSignal.update(list => list.map(b => b.id === updated.id ? updated : b)),
      error: err => {
        this.errorSignal.set(this.formatError(err));
        this.load(block.equipmentId);
      },
    });
  }

  clearFeedback(): void {
    this.errorSignal.set(null);
    this.rejectionSignal.set(null);
    this.createdSignal.set(null);
  }

  private formatError(error: unknown): string {
    if (error instanceof HttpErrorResponse) return error.error?.message ?? error.message;
    if (error instanceof Error) return error.message;
    return 'Error';
  }
}

import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { SparePartApi } from '../infrastructure/spare-part-api';
import { SparePart, SparePartMovement } from '../domain/model/spare-part.entity';

/**
 * Branch inventory of spare parts (US27). Low stock comes from the backend (`lowStock`), so the list keeps
 * flagging a part even when the administrator muted the restock alert.
 */
@Injectable({ providedIn: 'root' })
export class SparePartStore {
  private readonly api = inject(SparePartApi);

  private readonly partsSignal     = signal<SparePart[]>([]);
  private readonly loadingSignal   = signal(false);
  private readonly savingSignal    = signal(false);
  private readonly errorSignal     = signal<string | null>(null);
  private readonly movementsSignal = signal<SparePartMovement[]>([]);
  private readonly historyForSignal = signal<string | null>(null);

  readonly parts      = this.partsSignal.asReadonly();
  readonly loading    = this.loadingSignal.asReadonly();
  readonly saving     = this.savingSignal.asReadonly();
  readonly error      = this.errorSignal.asReadonly();
  readonly movements  = this.movementsSignal.asReadonly();
  readonly historyFor = this.historyForSignal.asReadonly();

  /** Low-stock parts first (emptiest first), then the rest by name. */
  readonly sortedParts = computed(() => [...this.parts()].sort((a, b) => {
    if (a.lowStock !== b.lowStock) return a.lowStock ? -1 : 1;
    if (a.lowStock) return a.quantityOnHand - b.quantityOnHand || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  }));

  readonly lowStockCount = computed(() => this.parts().filter(p => p.lowStock).length);

  load(branchId: string): void {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    this.closeHistory();
    this.api.listByBranch(branchId).subscribe({
      next: list => { this.partsSignal.set(list); this.loadingSignal.set(false); },
      error: err => { this.partsSignal.set([]); this.errorSignal.set(this.formatError(err)); this.loadingSignal.set(false); },
    });
  }

  clear(): void {
    this.partsSignal.set([]);
    this.closeHistory();
  }

  create(branchId: string, name: string, initialQuantity: number, minimumLevel: number, done?: () => void): void {
    this.mutate(this.api.create(branchId, name, initialQuantity, minimumLevel), part =>
      this.partsSignal.update(list => [...list.filter(p => p.id !== part.id), part]), done);
  }

  restock(part: SparePart, quantity: number, done?: () => void): void {
    this.mutate(this.api.restock(part.id, quantity), updated => this.replace(updated), done);
  }

  adjust(part: SparePart, delta: number, reason: string, done?: () => void): void {
    this.mutate(this.api.adjust(part.id, delta, reason), updated => this.replace(updated), done);
  }

  changeMinimumLevel(part: SparePart, minimumLevel: number, done?: () => void): void {
    this.mutate(this.api.changeMinimumLevel(part.id, minimumLevel), updated => this.replace(updated), done);
  }

  openHistory(part: SparePart): void {
    this.historyForSignal.set(part.id);
    this.movementsSignal.set([]);
    this.api.movements(part.id).subscribe({
      next: list => {
        if (this.historyFor() === part.id) this.movementsSignal.set(list);
      },
      error: err => this.errorSignal.set(this.formatError(err)),
    });
  }

  closeHistory(): void {
    this.historyForSignal.set(null);
    this.movementsSignal.set([]);
  }

  clearError(): void { this.errorSignal.set(null); }

  private mutate(call: Observable<SparePart>, apply: (part: SparePart) => void, done?: () => void): void {
    this.savingSignal.set(true);
    this.errorSignal.set(null);
    call.subscribe({
      next: part => {
        apply(part);
        this.savingSignal.set(false);
        if (this.historyFor() === part.id) this.openHistory(part);
        done?.();
      },
      error: err => { this.errorSignal.set(this.formatError(err)); this.savingSignal.set(false); },
    });
  }

  private replace(updated: SparePart): void {
    this.partsSignal.update(list => list.map(p => p.id === updated.id ? updated : p));
  }

  private formatError(error: unknown): string {
    if (error instanceof HttpErrorResponse) return error.error?.message ?? error.message;
    if (error instanceof Error) return error.message;
    return 'Error';
  }
}

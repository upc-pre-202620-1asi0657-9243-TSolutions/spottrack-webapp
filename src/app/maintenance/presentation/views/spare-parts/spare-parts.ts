import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { SparePartStore } from '../../../application/spare-part.store';
import { BranchStore } from '../../../../gym/application/branch.store';
import { AdminGymStore } from '../../../../gym/application/admin-gym.store';
import { MovementType, SPARE_PART_NAME_MAX, SparePart } from '../../../domain/model/spare-part.entity';

export type PartAction = 'restock' | 'adjust' | 'minimum';

@Component({
  selector: 'app-spare-parts',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslateModule, MatIconModule],
  templateUrl: './spare-parts.html',
  styleUrl:    './spare-parts.scss',
})
export class SparePartsComponent {
  readonly store       = inject(SparePartStore);
  readonly branchStore = inject(BranchStore);
  private readonly adminGymStore = inject(AdminGymStore);

  readonly nameMax = SPARE_PART_NAME_MAX;
  readonly MovementType = MovementType;

  readonly branchId = signal<string | null>(null);

  // New part form
  readonly newName    = signal('');
  readonly newStock   = signal(0);
  readonly newMinimum = signal(0);
  readonly createTouched = signal(false);

  // Action panel on one part
  readonly target = signal<{ part: SparePart; action: PartAction } | null>(null);
  readonly amount = signal<number | null>(null);
  readonly reason = signal('');
  readonly actionTouched = signal(false);

  readonly branches = this.branchStore.branches;
  readonly selectedBranch = computed(() => this.branches().find(b => b.branchId === this.branchId()) ?? null);

  readonly createValid = computed(() =>
    this.newName().trim().length > 0 && this.newName().trim().length <= SPARE_PART_NAME_MAX
    && this.isWhole(this.newStock()) && this.newStock() >= 0
    && this.isWhole(this.newMinimum()) && this.newMinimum() >= 0
  );

  /** First problem of the new-part form, shown under it so a blocked submit is never silent. */
  readonly createErrorKey = computed<string | null>(() => {
    const name = this.newName().trim();
    if (!name) return 'maintenance.spareParts.errors.nameRequired';
    if (name.length > SPARE_PART_NAME_MAX) return 'maintenance.spareParts.errors.nameTooLong';
    if (!this.isWhole(this.newStock()) || this.newStock() < 0) return 'maintenance.spareParts.errors.stockInvalid';
    if (!this.isWhole(this.newMinimum()) || this.newMinimum() < 0) return 'maintenance.spareParts.errors.minimumInvalid';
    return null;
  });

  /** Same for the restock / adjust / minimum panel. */
  readonly actionErrorKey = computed<string | null>(() => {
    const t = this.target();
    if (!t || this.actionValid()) return null;
    if (t.action === 'adjust' && this.isWhole(this.amount()) && this.amount() !== 0
        && t.part.quantityOnHand + (this.amount() ?? 0) >= 0 && !this.reason().trim()) {
      return 'maintenance.spareParts.errors.reasonRequired';
    }
    return `maintenance.spareParts.errors.amount_${t.action}`;
  });

  readonly actionValid = computed(() => {
    const t = this.target();
    const n = this.amount();
    if (!t || n === null || !this.isWhole(n)) return false;
    switch (t.action) {
      case 'restock': return n >= 1;
      case 'minimum': return n >= 0;
      case 'adjust':  return n !== 0 && t.part.quantityOnHand + n >= 0 && this.reason().trim().length > 0;
    }
  });

  constructor() {
    this.store.clear();
    const gymId = this.adminGymStore.primaryGym()?.gymId;
    if (gymId && !this.branchStore.branches().length) this.branchStore.load(gymId);

    effect(() => {
      const list = this.branches();
      if (list.length && !list.some(b => b.branchId === this.branchId())) this.branchId.set(list[0].branchId);
    });
    effect(() => {
      const id = this.branchId();
      if (id) this.store.load(id); else this.store.clear();
    });
  }

  selectBranch(id: string): void {
    this.cancelAction();
    this.branchId.set(id || null);
  }

  create(): void {
    this.createTouched.set(true);
    const branchId = this.branchId();
    if (!branchId || !this.createValid()) return;
    this.store.create(branchId, this.newName().trim(), this.newStock(), this.newMinimum(), () => {
      this.newName.set('');
      this.newStock.set(0);
      this.newMinimum.set(0);
      this.createTouched.set(false);
    });
  }

  openAction(part: SparePart, action: PartAction): void {
    this.store.clearError();
    this.target.set({ part, action });
    this.amount.set(action === 'minimum' ? part.minimumLevel : null);
    this.reason.set('');
    this.actionTouched.set(false);
  }

  cancelAction(): void { this.target.set(null); }

  confirmAction(): void {
    this.actionTouched.set(true);
    const t = this.target();
    const n = this.amount();
    if (!t || n === null || !this.actionValid()) return;
    const done = () => this.target.set(null);
    switch (t.action) {
      case 'restock': this.store.restock(t.part, n, done); break;
      case 'adjust':  this.store.adjust(t.part, n, this.reason().trim(), done); break;
      case 'minimum': this.store.changeMinimumLevel(t.part, n, done); break;
    }
  }

  toggleHistory(part: SparePart): void {
    if (this.store.historyFor() === part.id) this.store.closeHistory(); else this.store.openHistory(part);
  }

  partName(id: string | null): string {
    return this.store.parts().find(p => p.id === id)?.name ?? '';
  }

  private isWhole(n: number | null): boolean { return typeof n === 'number' && Number.isInteger(n); }
}

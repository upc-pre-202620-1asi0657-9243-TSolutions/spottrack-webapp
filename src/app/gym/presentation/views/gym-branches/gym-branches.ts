import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { AdminGymStore } from '../../../application/admin-gym.store';
import { BranchStore } from '../../../application/branch.store';
import { ZoneStore } from '../../../application/zone.store';

@Component({
  selector: 'app-gym-branches',
  standalone: true,
  imports: [FormsModule, TranslateModule, MatIconModule, RouterLink],
  templateUrl: './gym-branches.html',
  styleUrl:    './gym-branches.scss',
})
export class GymBranchesComponent {
  readonly adminGymStore = inject(AdminGymStore);
  readonly branchStore   = inject(BranchStore);
  readonly zoneStore     = inject(ZoneStore);

  nameInput    = '';
  addressInput = '';

  zoneNameInput      = '';
  zoneOccupancyInput: number | null = null;

  /** Why the last add attempt was blocked, so the button never does nothing silently. */
  readonly branchFormError = signal<string | null>(null);
  readonly zoneFormError   = signal<string | null>(null);

  readonly gymId            = computed(() => this.adminGymStore.primaryGym()?.gymId ?? null);
  readonly expandedBranchId = signal<string | null>(null);

  constructor() {
    this.adminGymStore.load();

    effect(() => {
      const id = this.gymId();
      if (id) {
        this.branchStore.load(id);
        this.zoneStore.load(id);
      }
    });
  }

  addBranch(): void {
    const id      = this.gymId();
    const name    = this.nameInput.trim();
    const address = this.addressInput.trim();
    if (!name || !address) {
      this.branchFormError.set(!name ? 'branches.error.nameRequired' : 'branches.error.addressRequired');
      return;
    }
    if (!id) return;
    this.branchFormError.set(null);

    this.branchStore.create(id, name, address);
    this.nameInput    = '';
    this.addressInput = '';
  }

  onInputChange(): void {
    this.branchFormError.set(null);
    this.branchStore.clearCreateError();
  }

  toggleBranch(branchId: string): void {
    this.expandedBranchId.update(cur => cur === branchId ? null : branchId);
    this.zoneNameInput      = '';
    this.zoneOccupancyInput = null;
    this.zoneFormError.set(null);
    this.zoneStore.clearCreateError();
  }

  zonesFor(branchId: string) {
    return this.zoneStore.zones().filter(z => z.branchId === branchId);
  }

  addZone(branchId: string): void {
    const gymId = this.gymId();
    const name  = this.zoneNameInput.trim();
    const occ   = this.zoneOccupancyInput;
    if (!name) {
      this.zoneFormError.set('branches.zones.error.nameRequired');
      return;
    }
    if (occ == null || !Number.isInteger(occ) || occ < 1) {
      this.zoneFormError.set('branches.zones.error.occupancyInvalid');
      return;
    }
    if (!gymId) return;
    this.zoneFormError.set(null);

    this.zoneStore.create(gymId, branchId, name, occ);
    this.zoneNameInput      = '';
    this.zoneOccupancyInput = null;
  }

  onZoneInputChange(): void {
    this.zoneFormError.set(null);
    this.zoneStore.clearCreateError();
  }
}

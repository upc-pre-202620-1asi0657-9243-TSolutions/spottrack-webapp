import { Component, computed, effect, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { MaintenanceBlockStore } from '../../../application/maintenance-block.store';
import { EquipmentStore } from '../../../../gym/application/equipment.store';
import { EquipmentStatus } from '../../../../gym/domain/model/equipment.entity';
import { BlockInterval, BlockStatus, MaintenanceBlock, OPEN_BLOCK_STATUSES } from '../../../domain/model/maintenance-block.entity';

export const REASON_MAX = 500;

/** yyyy-MM-ddTHH:mm:ss, the gym wall-clock format the backend expects (no zone suffix). */
export function toWallClock(date: string, time: string): string {
  return `${date}T${time.length === 5 ? `${time}:00` : time}`;
}

@Component({
  selector: 'app-maintenance-blocks',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslateModule, MatIconModule],
  templateUrl: './maintenance-blocks.html',
  styleUrl:    './maintenance-blocks.scss',
})
export class MaintenanceBlocksComponent {
  readonly store          = inject(MaintenanceBlockStore);
  readonly equipmentStore = inject(EquipmentStore);

  readonly reasonMax = REASON_MAX;
  readonly today     = new Date().toISOString().split('T')[0];

  readonly equipmentId = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('equipment'));
  readonly date        = signal(this.today);
  readonly startTime   = signal('');
  readonly endTime     = signal('');
  readonly reason      = signal('');
  readonly touched     = signal(false);

  /** Decommissioned machines are retired, so they cannot be blocked. */
  readonly machines = computed(() =>
    this.equipmentStore.equipment().filter(e => e.status !== EquipmentStatus.DECOMMISSIONED)
  );

  readonly selected = computed(() => this.machines().find(m => m.uuid === this.equipmentId()) ?? null);

  readonly timesInvalid = computed(() => !!this.startTime() && !!this.endTime() && this.endTime() <= this.startTime());
  readonly isValid = computed(() =>
    !!this.selected() && !!this.date() && !!this.startTime() && !!this.endTime() && !this.timesInvalid()
  );

  constructor() {
    this.store.clearFeedback();
    effect(() => {
      const id = this.equipmentId();
      if (id) this.store.load(id); else this.store.clearList();
    });
  }

  selectMachine(uuid: string): void {
    this.equipmentId.set(uuid || null);
    this.store.clearFeedback();
  }

  submit(): void {
    this.touched.set(true);
    const machine = this.selected();
    if (!this.isValid() || !machine) return;
    this.store.schedule(machine.uuid, {
      start: toWallClock(this.date(), this.startTime()),
      end:   toWallClock(this.date(), this.endTime()),
    }, this.reason().trim());
  }

  apply(alternative: BlockInterval): void { this.store.applyAlternative(alternative); }

  cancel(block: MaintenanceBlock): void { this.store.cancel(block); }

  canCancel(block: MaintenanceBlock): boolean { return OPEN_BLOCK_STATUSES.includes(block.status); }

  statusKey(status: BlockStatus): string { return `maintenance.blocks.status.${status}`; }

  /** Local-time Date for display only; the string carries no zone, so no shift is applied. */
  at(wallClock: string): Date { return new Date(wallClock); }

  peakHourLabel(hour: number): string { return `${String(hour).padStart(2, '0')}:00`; }
}

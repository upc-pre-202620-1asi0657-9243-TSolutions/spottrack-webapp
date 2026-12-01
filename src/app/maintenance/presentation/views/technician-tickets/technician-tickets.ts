import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { switchMap } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MaintenanceApi } from '../../../infrastructure/maintenance-api';
import { SparePartApi } from '../../../infrastructure/spare-part-api';
import { MaintenanceTicket, TicketStatus } from '../../../domain/model/maintenance-ticket.entity';
import { SparePart, SparePartMovement } from '../../../domain/model/spare-part.entity';

type TicketTab = 'ALL' | TicketStatus;

@Component({
  selector: 'app-technician-tickets',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MatIconModule, MatSnackBarModule],
  templateUrl: './technician-tickets.html',
  styleUrl: './technician-tickets.scss',
})
export class TechnicianTicketsComponent implements OnInit {
  private readonly api       = inject(MaintenanceApi);
  private readonly partsApi  = inject(SparePartApi);
  private readonly snackBar  = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  readonly TicketStatus = TicketStatus;
  readonly tabs: TicketTab[] = ['ALL', TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED];

  readonly tickets     = signal<MaintenanceTicket[]>([]);
  readonly loading     = signal(false);
  readonly error       = signal<string | null>(null);
  readonly activeTab   = signal<TicketTab>('ALL');
  readonly busyId      = signal<string | null>(null);

  // Completion modal state
  readonly completeTarget = signal<MaintenanceTicket | null>(null);
  readonly notesInput     = signal('');
  readonly costInput      = signal(0);
  readonly modalError     = signal<string | null>(null);

  // Spare parts used in the ticket being completed (US27)
  readonly availableParts = signal<SparePart[]>([]);
  readonly usedParts      = signal<SparePartMovement[]>([]);
  readonly partChoice     = signal('');
  readonly partQuantity   = signal(1);
  readonly partBusy       = signal(false);
  readonly partError      = signal<string | null>(null);
  readonly partsLoadFailed = signal(false);

  readonly counts = computed(() => {
    const list = this.tickets();
    return {
      ALL:                       list.length,
      [TicketStatus.OPEN]:       list.filter(t => t.status === TicketStatus.OPEN).length,
      [TicketStatus.IN_PROGRESS]: list.filter(t => t.status === TicketStatus.IN_PROGRESS).length,
      [TicketStatus.RESOLVED]:   list.filter(t => t.status === TicketStatus.RESOLVED).length,
    };
  });

  readonly visibleTickets = computed(() => {
    const tab = this.activeTab();
    const list = this.tickets();
    return tab === 'ALL' ? list : list.filter(t => t.status === tab);
  });

  ngOnInit(): void {
    this.loadAssigned();
  }

  loadAssigned(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getAssignedTickets().subscribe({
      next: list => {
        this.tickets.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('technicianPortal.errors.loadFailed');
        this.loading.set(false);
      },
    });
  }

  startWork(ticket: MaintenanceTicket): void {
    if (this.busyId()) return;
    this.busyId.set(ticket.id);
    this.api.modifyTicketStatus(ticket.id, TicketStatus.IN_PROGRESS).subscribe({
      next: updated => {
        this.upsertTicket(updated);
        this.busyId.set(null);
        this.snackBar.open(this.translate.instant('technicianPortal.messages.started'), 'OK', { duration: 3000 });
      },
      error: () => {
        this.busyId.set(null);
        this.snackBar.open(this.translate.instant('technicianPortal.errors.actionFailed'), 'OK', { duration: 4000 });
      },
    });
  }

  openCompleteDialog(ticket: MaintenanceTicket): void {
    this.completeTarget.set(ticket);
    this.notesInput.set('');
    this.costInput.set(0);
    this.modalError.set(null);
    this.resetParts();
    if (ticket.status === TicketStatus.IN_PROGRESS) this.loadParts(ticket);
  }

  closeCompleteDialog(): void {
    this.completeTarget.set(null);
    this.modalError.set(null);
    this.resetParts();
  }

  /** Units go out of the branch stock as soon as the usage is registered; the ticket must be in progress. */
  registerPart(): void {
    const target   = this.completeTarget();
    const partId   = this.partChoice();
    const quantity = Number(this.partQuantity());
    if (!target || this.partBusy()) return;
    if (!partId) { this.partError.set('technicianPortal.parts.errors.pickPart'); return; }
    if (!Number.isInteger(quantity) || quantity < 1) { this.partError.set('technicianPortal.parts.errors.invalidQuantity'); return; }

    this.partBusy.set(true);
    this.partError.set(null);
    this.partsApi.registerUsage(target.id, partId, quantity).subscribe({
      next: () => {
        this.partBusy.set(false);
        this.partChoice.set('');
        this.partQuantity.set(1);
        this.loadParts(target);
      },
      error: (err: unknown) => {
        this.partBusy.set(false);
        this.partError.set(this.usageErrorKey(err));
        this.loadParts(target);
      },
    });
  }

  partNameOf(sparePartId: string): string {
    return this.availableParts().find(p => p.id === sparePartId)?.name ?? '';
  }

  private loadParts(ticket: MaintenanceTicket): void {
    this.partsLoadFailed.set(false);
    this.partsApi.availableForTicket(ticket.id).subscribe({
      next: list => this.availableParts.set(list),
      error: () => this.partsLoadFailed.set(true),
    });
    this.partsApi.usagesOfTicket(ticket.id).subscribe({
      next: list => this.usedParts.set(list),
      error: () => this.partsLoadFailed.set(true),
    });
  }

  private resetParts(): void {
    this.availableParts.set([]);
    this.usedParts.set([]);
    this.partChoice.set('');
    this.partQuantity.set(1);
    this.partError.set(null);
    this.partsLoadFailed.set(false);
  }

  private usageErrorKey(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      if (err.status === 409) return 'technicianPortal.parts.errors.noStock';
      if (err.status === 422) return 'technicianPortal.parts.errors.notAllowed';
    }
    return 'technicianPortal.parts.errors.failed';
  }

  submitCompletion(): void {
    const target = this.completeTarget();
    const notes  = this.notesInput().trim();
    const cost   = Number(this.costInput());

    if (!target) return;
    if (!notes) {
      this.modalError.set('technicianPortal.errors.notesRequired');
      return;
    }
    if (Number.isNaN(cost) || cost < 0) {
      this.modalError.set('technicianPortal.errors.invalidCost');
      return;
    }

    this.busyId.set(target.id);
    this.api.registerCompletionLog(target.id, target.maintenanceId, notes, cost).pipe(
      switchMap(() => this.api.completeTicket(target.id))
    ).subscribe({
      next: updated => {
        this.upsertTicket(updated);
        this.busyId.set(null);
        this.closeCompleteDialog();
        this.snackBar.open(this.translate.instant('technicianPortal.messages.completed'), 'OK', { duration: 3500 });
      },
      error: () => {
        this.busyId.set(null);
        this.modalError.set('technicianPortal.errors.actionFailed');
      },
    });
  }

  private upsertTicket(updated: MaintenanceTicket): void {
    this.tickets.update(list => list.map(t => t.id === updated.id ? updated : t));
  }
}

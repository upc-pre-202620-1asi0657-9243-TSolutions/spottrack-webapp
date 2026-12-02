import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { DASHBOARD_WINDOW_DAYS, DashboardStore } from '../../application/dashboard.store';
import { AdminGymStore } from '../../../gym/application/admin-gym.store';
import { TicketType } from '../../../maintenance/domain/model/maintenance-ticket.entity';
import { ContextMenuDirective } from '../../../shared/presentation/directives/context-menu.directive';
import { ContextMenuItem } from '../../../shared/application/context-menu.service';
import { PaginatorComponent, paginate } from '../../../shared/presentation/components/paginator/paginator';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [DecimalPipe, MatIconModule, TranslatePipe, ContextMenuDirective, PaginatorComponent],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css'],
})
export class DashboardComponent {
  readonly store                 = inject(DashboardStore);
  private readonly adminGymStore = inject(AdminGymStore);
  private readonly router        = inject(Router);
  private readonly translate     = inject(TranslateService);

  readonly windowDays = DASHBOARD_WINDOW_DAYS;

  constructor() {
    // Loads once on entry and again only if the admin's gym changes.
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      if (gymId) untracked(() => this.store.load(gymId));
    });
  }

  retry(): void {
    const gymId = this.adminGymStore.primaryGym()?.gymId;
    if (gymId) this.store.load(gymId);
  }

  // ── SVG dimensions (must match store) ─────────────────────────────────
  readonly SVG_W = 680;
  readonly SVG_H = 160;

  // ── Y-axis ticks for the occupancy chart (%) ──────────────────────────
  readonly yTicks = [0, 25, 50, 75, 100].map((v) => ({
    label: String(v),
    y: this.SVG_H - (v / 100) * this.SVG_H,
  }));

  // ── Underused equipment table pagination ──────────────────────────────
  readonly tablePage     = signal(0);
  readonly tablePageSize = signal(5);
  readonly pagedUnderutilized = computed(() =>
    paginate(this.store.underutilizedEquipment(), this.tablePage(), this.tablePageSize())
  );

  /** "Cinta de Correr 01 · Sede X" → "Cinta de Correr 01"; the bar's tooltip keeps the full name. */
  barShortName(name: string): string {
    return name.split(' · ')[0];
  }

  ticketDesc(type: TicketType): string {
    return this.t(type === TicketType.PREVENTIVE
      ? 'dashboardAdmin.maintenanceCenter.preventive'
      : 'dashboardAdmin.maintenanceCenter.corrective');
  }

  private t(key: string): string {
    return this.translate.instant(key);
  }

  get kpiMenu(): ContextMenuItem[] {
    return [
      { label: this.t('dashboardAdmin.menu.equipment'),   icon: 'fitness_center', action: () => this.router.navigate(['/equipments']) },
      { label: this.t('dashboardAdmin.menu.maintenance'), icon: 'build',          action: () => this.router.navigate(['/maintenance']) },
      { label: this.t('dashboardAdmin.menu.analytics'),   icon: 'bar_chart',      action: () => this.router.navigate(['/analytics']) },
    ];
  }

  get tableMenu(): ContextMenuItem[] {
    return [
      { label: this.t('dashboardAdmin.menu.equipment'),   icon: 'fitness_center', action: () => this.router.navigate(['/equipments']) },
      { label: this.t('dashboardAdmin.menu.analytics'),   icon: 'bar_chart',      action: () => this.router.navigate(['/analytics']) },
    ];
  }

  get kanbanMenu(): ContextMenuItem[] {
    return [
      { label: this.t('dashboardAdmin.menu.maintenance'), icon: 'build',     action: () => this.router.navigate(['/maintenance']) },
      { label: this.t('dashboardAdmin.menu.analytics'),   icon: 'bar_chart', action: () => this.router.navigate(['/analytics']) },
    ];
  }
}

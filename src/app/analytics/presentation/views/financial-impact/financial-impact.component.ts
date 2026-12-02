import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { FinancialImpactStore, FinancialPeriod } from '../../../application/financial-impact.store';
import { Amount, EquipmentPerformance } from '../../../domain/model/equipment-performance.entity';
import { AdminGymStore } from '../../../../gym/application/admin-gym.store';
import { ContextMenuDirective } from '../../../../shared/presentation/directives/context-menu.directive';
import { ContextMenuItem } from '../../../../shared/application/context-menu.service';
import { PaginatorComponent, paginate } from '../../../../shared/presentation/components/paginator/paginator';
import { CsvCell, downloadCsv } from '../../../application/csv';
import { gymToday } from '../../../application/gym-calendar';
import { ClipboardService } from '../../../../shared/application/clipboard.service';

@Component({
  selector: 'app-financial-impact',
  standalone: true,
  imports: [
    DecimalPipe,
    TranslateModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    ContextMenuDirective,
    PaginatorComponent,
  ],
  templateUrl: './financial-impact.component.html',
  styleUrl:    './financial-impact.component.scss',
})
export class FinancialImpactComponent {

  private readonly clipboard = inject(ClipboardService);

  private readonly store         = inject(FinancialImpactStore);
  private readonly adminGymStore = inject(AdminGymStore);
  private readonly translate     = inject(TranslateService);

  constructor() {
    // Runs on entry and whenever the gym or the period changes; never twice for the same request.
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      this.store.activeRange();
      if (gymId) untracked(() => this.store.load(gymId));
    });
  }

  readonly selectedPeriod = this.store.selectedPeriod;
  readonly range          = this.store.activeRange;
  readonly loading        = this.store.loading;
  readonly error          = this.store.error;
  readonly report         = this.store.report;
  readonly totals         = this.store.totals;
  readonly costSlices     = this.store.costSlices;
  readonly saturated      = this.store.saturatedMachines;
  readonly underused      = this.store.underusedMachines;
  readonly underusedInvestment = this.store.underusedInvestment;

  onPeriodChange(period: FinancialPeriod): void { this.store.setPeriod(period); }

  retry(): void {
    const gymId = this.adminGymStore.primaryGym()?.gymId;
    if (gymId) this.store.load(gymId);
  }

  // ── Tables ──────────────────────────────────────────────────────────────
  readonly maintenancePage     = signal(0);
  readonly maintenancePageSize = signal(5);
  readonly maintenanceRows     = this.store.maintenanceByMachine;
  readonly pagedMaintenance    = computed(() =>
    paginate(this.maintenanceRows(), this.maintenancePage(), this.maintenancePageSize()));

  readonly investmentPage     = signal(0);
  readonly investmentPageSize = signal(5);
  readonly investmentRows     = this.store.investmentRows;
  readonly pagedInvestment    = computed(() =>
    paginate(this.investmentRows(), this.investmentPage(), this.investmentPageSize()));

  costPieGradient(): string {
    const slices = this.costSlices();
    if (!slices.length) return 'var(--surface-3) 0% 100%';
    let cursor = 0;
    return slices.map((s, i) => {
      // Rounded percentages can sum to 99 or 101; the last slice always closes the circle.
      const from = cursor;
      cursor = i === slices.length - 1 ? 100 : cursor + s.pct;
      return `${s.color} ${from}% ${cursor}%`;
    }).join(', ');
  }

  // ── Formatting ─────────────────────────────────────────────────────────
  /** Maintenance amounts carry no currency: they are shown as plain figures with two decimals. */
  number(value: number, decimals = 2): string {
    const lang = this.translate.currentLang || this.translate.getDefaultLang() || 'es';
    return value.toLocaleString(lang, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  amounts(values: Amount[]): string {
    return values.length ? values.map(a => this.amount(a)).join(' + ') : '—';
  }

  amount(value: Amount | null): string {
    return value ? `${value.currency} ${this.number(value.amount)}` : '—';
  }

  location(row: EquipmentPerformance): string {
    return row.location ?? this.t('financialImpact.noLocation');
  }

  saturatedNames(): string {
    return this.saturated().map(e => `${e.name} (${e.utilizationRate}%)`).join(', ');
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params);
  }

  // ── Export ─────────────────────────────────────────────────────────────
  exportCsv(): void {
    const totals = this.totals();
    const { from, to } = this.range();
    const rows: CsvCell[][] = [
      [this.t('financialImpact.csv.title'), `${from} – ${to}`],
      [],
      [this.t('financialImpact.csv.summary')],
      [this.t('financialImpact.stats.maintenanceCost'), totals?.maintenanceCost ?? 0],
      [this.t('financialImpact.costLabels.corrective'), totals?.correctiveCost ?? 0],
      [this.t('financialImpact.costLabels.preventive'), totals?.preventiveCost ?? 0],
      [this.t('financialImpact.stats.sparePartUnits'), totals?.sparePartUnits ?? 0],
      [this.t('financialImpact.stats.costPerHour'), totals?.maintenanceCostPerUsageHour ?? ''],
      [this.t('financialImpact.stats.purchaseValue'), this.amounts(totals?.purchaseValue ?? [])],
      [this.t('financialImpact.stats.underusedInvestment'), this.amounts(this.underusedInvestment())],
      [],
      [this.t('financialImpact.maintenanceTable.title')],
      [this.t('financialImpact.table.machine'), this.t('financialImpact.table.location'),
        this.t('financialImpact.table.usageHours'), this.t('financialImpact.table.maintenanceCost'),
        this.t('financialImpact.table.correctiveCost'), this.t('financialImpact.table.preventiveCost'),
        this.t('financialImpact.table.costPerHour'), this.t('financialImpact.table.spareParts'),
        this.t('financialImpact.table.openTickets')],
      ...this.maintenanceRows().map(r => [
        r.name, this.location(r), r.usageHours, r.maintenanceCost, r.correctiveCost, r.preventiveCost,
        r.maintenanceCostPerUsageHour ?? '', r.sparePartUnits, r.openTickets,
      ]),
      [],
      [this.t('financialImpact.investmentTable.title')],
      [this.t('financialImpact.table.machine'), this.t('financialImpact.table.location'),
        this.t('financialImpact.table.currency'), this.t('financialImpact.table.purchasePrice'),
        this.t('financialImpact.table.usageHours'), this.t('financialImpact.table.utilization'),
        this.t('financialImpact.table.classification')],
      ...this.investmentRows().map(r => [
        r.name, this.location(r), r.purchasePrice?.currency ?? '', r.purchasePrice?.amount ?? '',
        r.usageHours, r.utilizationRate, this.t(`financialImpact.classification.${r.classification}`),
      ]),
    ];
    downloadCsv(`spottrack-financial-impact-${gymToday()}.csv`, rows);
  }

  generatePdf(): void { window.print(); }

  get pageMenu(): ContextMenuItem[] {
    return [
      { label: this.t('financialImpact.exportCsv'),   icon: 'download',       action: () => this.exportCsv() },
      { label: this.t('financialImpact.generatePdf'), icon: 'picture_as_pdf', action: () => this.generatePdf() },
    ];
  }

  rowMenu(machine: string): ContextMenuItem[] {
    return [
      { label: this.t('financialImpact.menu.copyMachine'), icon: 'content_copy', action: () => this.clipboard.copyWithFeedback(machine) },
      { label: '', icon: '', separator: true, action: () => {} },
      { label: this.t('financialImpact.exportCsv'),        icon: 'download',     action: () => this.exportCsv() },
    ];
  }
}

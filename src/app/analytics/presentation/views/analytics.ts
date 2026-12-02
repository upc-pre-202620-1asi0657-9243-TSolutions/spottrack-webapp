import { Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe, DOCUMENT } from '@angular/common';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AnalyticsStore, RelocationRec } from '../../application/analytics.store';
import { AdminGymStore } from '../../../gym/application/admin-gym.store';
import { ZoneStore } from '../../../gym/application/zone.store';
import { ContextMenuDirective } from '../../../shared/presentation/directives/context-menu.directive';
import { ContextMenuItem } from '../../../shared/application/context-menu.service';
import { PaginatorComponent, paginate } from '../../../shared/presentation/components/paginator/paginator';
import { CsvCell, downloadCsv } from '../../application/csv';
import { customRangeProblem, CustomRangeProblem, gymTime, gymToday, isoDate, MAX_RANGE_DAYS } from '../../application/gym-calendar';
import { autoRefresh } from '../../application/auto-refresh';
import { ClipboardService } from '../../../shared/application/clipboard.service';

@Component({
  selector: 'app-analytics',
  standalone: true,
  imports: [
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    TranslateModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatButtonModule,
    MatSnackBarModule,
    ContextMenuDirective,
    PaginatorComponent,
  ],
  templateUrl: './analytics.html',
  styleUrl:    './analytics.scss',
})
export class AnalyticsComponent implements OnInit {
  private readonly clipboard = inject(ClipboardService);
  private readonly store         = inject(AnalyticsStore);
  private readonly adminGymStore = inject(AdminGymStore);
  readonly zoneStore             = inject(ZoneStore);
  private readonly snackBar      = inject(MatSnackBar);
  private readonly translate     = inject(TranslateService);
  private readonly destroyRef    = inject(DestroyRef);
  private readonly document      = inject(DOCUMENT);

  constructor() {
    // Each effect runs once on entry and again only when what it reads changes, so nothing loads twice.
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      if (gymId) untracked(() => this.zoneStore.load(gymId));
    });
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      this.store.activeRange();
      this.store.selectedBranch();
      if (gymId) untracked(() => this.store.loadUsage(gymId));
    });
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      this.store.activeRange();
      if (gymId) untracked(() => this.store.loadInsights(gymId));
    });
    // Sessions keep being measured while the page is open: a running period is fetched again in the background.
    autoRefresh(this.document, () => this.store.updatedAt())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const gymId = this.adminGymStore.primaryGym()?.gymId;
        if (gymId) this.store.refresh(gymId);
      });
  }

  ngOnInit(): void {
    this.dateRange.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ start, end }) => {
        this.rangeProblem.set(null);
        if (!start || !end) return;
        // A reversed or future range is reported instead of being swapped or answered with zeros.
        const problem = customRangeProblem({ from: isoDate(start), to: isoDate(end) });
        if (problem) {
          this.rangeProblem.set(problem);
          return;
        }
        this.store.setCustomRange(start, end);
      });
  }

  // ── Filters ──────────────────────────────────────────────────────────────
  readonly selectedPeriod = this.store.selectedPeriod;
  readonly selectedBranch = this.store.selectedBranch;
  readonly branches       = this.store.branches;
  readonly exportingPdf   = this.store.exportingPdf;
  readonly hasCustomRange = computed(() => this.store.customRange() !== null);
  readonly loading        = this.store.loading;
  readonly error          = this.store.error;
  readonly hasData        = this.store.hasData;
  readonly rangeTooLong   = this.store.rangeTooLong;
  readonly maxRangeDays   = MAX_RANGE_DAYS;
  /** Problem with the custom range the user typed; the previous figures stay on screen. */
  readonly rangeProblem   = signal<CustomRangeProblem | null>(null);
  /** Latest day the date picker offers: usage cannot be measured in the future. */
  readonly maxPickableDate = new Date();
  /** HH:mm on the gym clock of the figures on screen; null until the first ones arrive. */
  readonly updatedAt      = computed(() => {
    const at = this.store.updatedAt();
    return at ? gymTime(at) : null;
  });

  retry(): void {
    const gymId = this.adminGymStore.primaryGym()?.gymId;
    if (!gymId) return;
    this.store.loadUsage(gymId);
    this.store.loadInsights(gymId);
  }
  readonly showComparison = signal(false);

  readonly dateRange = new FormGroup({
    start: new FormControl<Date | null>(null),
    end:   new FormControl<Date | null>(null),
  });

  onPeriodChange(period: 'month' | 'quarter' | 'year'): void {
    this.dateRange.reset({}, { emitEvent: false });
    this.store.setPeriod(period);
  }

  clearCustomRange(): void {
    this.dateRange.reset({}, { emitEvent: false });
    this.rangeProblem.set(null);
    this.store.clearCustomRange();
  }

  // ── Stats (computed signal — called as stats() in template) ──────────────
  readonly stats = this.store.stats;

  // ── Bar chart ─────────────────────────────────────────────────────────────
  get weeklyData() { return this.store.weeklyData(); }

  readonly barTicks = this.store.barTicks;

  barPct(value: number): string { return `${(value / this.store.maxCapacity()) * 100}%`; }

  // ── Pie chart: hours of use per zone ─────────────────────────────────────
  readonly zoneShares = this.store.zoneShares;

  pieGradient(): string { return this.store.pieGradient(); }

  // ── Line chart (SVG) ──────────────────────────────────────────────────────
  get hourlyData()     { return this.store.hourlyData(); }
  get threshold90Y()   { return this.store.threshold90Y; }

  readonly svgWidth       = this.store.SVG_W;
  readonly svgHeight      = this.store.SVG_H;
  readonly hasHourlyUsage = this.store.hasHourlyUsage;
  readonly peakSlots      = this.store.peakSlots;
  readonly linePoints     = this.store.linePoints;
  readonly polylinePoints = this.store.polylinePoints;
  readonly areaPath       = this.store.areaPath;

  // ── Occupancy by day and hour (heat map) ─────────────────────────────────
  readonly gridHours    = this.store.gridHours;
  readonly dayHourGrid  = this.store.dayHourGrid;
  readonly dayHourPeaks = this.store.dayHourPeaks;

  /** Cell colour: from the empty surface to full accent as occupancy grows. */
  cellBackground(occupancy: number | null): string | null {
    if (occupancy === null || occupancy <= 0) return null;
    return `color-mix(in srgb, var(--accent) ${Math.max(12, Math.round(occupancy))}%, var(--surface-3))`;
  }

  // ── Relocation recommendations ────────────────────────────────────────────
  readonly branchDemand         = this.store.branchDemand;
  readonly relocatingId         = this.store.relocatingId;
  readonly relocateTarget       = signal<RelocationRec | null>(null);
  readonly selectedTargetZoneId = signal<string>('');
  readonly targetZones          = computed(() => {
    const target = this.relocateTarget();
    if (!target) return [];
    return this.zoneStore.zones().filter(z => z.branchId === target.toBranchId);
  });

  get relocationData() { return this.store.relocationData(); }

  openRelocateDialog(rec: RelocationRec): void {
    this.relocateTarget.set(rec);
    const zones = this.zoneStore.zones().filter(z => z.branchId === rec.toBranchId);
    this.selectedTargetZoneId.set(zones[0]?.zoneId ?? '');
  }

  closeRelocateDialog(): void {
    this.relocateTarget.set(null);
    this.selectedTargetZoneId.set('');
  }

  confirmRelocate(): void {
    const target = this.relocateTarget();
    const zoneId = this.selectedTargetZoneId();
    if (!target || !zoneId) return;

    this.store.relocateEquipment(
      target.equipmentId,
      zoneId,
      () => {
        this.closeRelocateDialog();
        this.snackBar.open(this.translate.instant('analytics.relocation.success'), 'OK', { duration: 3500 });
      },
      () => {
        this.snackBar.open(this.translate.instant('analytics.relocation.error'), 'OK', { duration: 4000 });
      },
    );
  }

  // ── Executive summary ─────────────────────────────────────────────────────
  readonly executive = this.store.executiveSummary;

  /** '+12' / '-3' / '0' for change figures. */
  signed(value: number): string { return value > 0 ? `+${value}` : `${value}`; }

  /** Why the backend suggests moving a machine, in the user's language and with the same figures. */
  relocationReason(r: RelocationRec): string {
    return this.translate.instant('analytics.relocation.reason', {
      machine: r.machine, machineUse: r.machineUtilization,
      from: r.fromBranch, fromRate: r.fromOccupancy, to: r.toBranch, toRate: r.toOccupancy,
    });
  }

  private t(key: string, params?: Record<string, unknown>): string {
    return this.translate.instant(key, params);
  }

  private weekday(day: string): string {
    return this.t(`analytics.weekdays.${day}`);
  }

  readonly relocationPage     = signal(0);
  readonly relocationPageSize = signal(5);
  readonly pagedRelocations = computed(() =>
    paginate(this.store.relocationData(), this.relocationPage(), this.relocationPageSize())
  );

  // ── Actions ───────────────────────────────────────────────────────────────
  exportCsv(): void {
    const s = this.stats();
    const { from, to } = this.store.activeRange();
    const vsPrevious = this.t('analytics.stats.vsLastMonth');
    const rows: CsvCell[][] = [
      [this.t('analytics.csv.title'), `${from} – ${to}`],
      [],
      [this.t('analytics.csv.generalStats')],
      [this.t('analytics.stats.totalHours'), s.totalHours,
        s.hoursChange === null ? this.t('analytics.stats.noPreviousData') : `${this.signed(s.hoursChange)}% ${vsPrevious}`],
      [this.t('analytics.stats.occupancyRate'), `${s.occupancy}%`, `${this.signed(s.occupancyChange)} pp ${vsPrevious}`],
      [this.t('analytics.stats.peakUsage'), `${s.peak}%`, s.peakTime],
      [this.t('analytics.stats.inactiveEquipment'), s.inactive, `${this.signed(s.inactiveChange)} ${vsPrevious}`],
      [],
      [this.t('analytics.charts.weeklyUsage')],
      [this.t('analytics.csv.day'), this.t('analytics.csv.usageHours'), this.t('analytics.csv.previousHours')],
      ...this.weeklyData.map(d => [this.weekday(d.day), d.usage, d.prevUsage]),
      [],
      [this.t('analytics.charts.zoneUsage')],
      [this.t('analytics.csv.zone'), this.t('analytics.csv.usageHours'), '%'],
      ...this.zoneShares().map(z => [this.zoneLabel(z.name, z.other), z.hours, z.pct]),
      [],
      [this.t('analytics.charts.hourlyOccupancy')],
      [this.t('analytics.csv.hour'), this.t('analytics.csv.occupancyPct')],
      ...this.hourlyData.map(d => [d.hour, d.occupancy]),
      [],
      [this.t('analytics.charts.dayHour')],
      [this.t('analytics.csv.day'), ...this.gridHours()],
      ...this.dayHourGrid().map(r => [this.weekday(r.day), ...r.cells.map(c => c.occupancy)]),
      [],
      [this.t('analytics.relocation.title')],
      [this.t('analytics.csv.machine'), this.t('analytics.csv.machineUsePct'), this.t('analytics.csv.fromBranch'),
        this.t('analytics.csv.fromOccupancyPct'), this.t('analytics.csv.toBranch'), this.t('analytics.csv.toOccupancyPct'),
        this.t('analytics.csv.reason')],
      ...this.relocationData.map(r => [
        r.machine, r.machineUtilization, r.fromBranch, r.fromOccupancy, r.toBranch, r.toOccupancy, this.relocationReason(r),
      ]),
    ];
    downloadCsv(`spottrack-analytics-${gymToday()}.csv`, rows);
  }

  zoneLabel(name: string | null, other: boolean): string {
    if (other) return this.t('analytics.charts.otherZones');
    return name ?? this.t('analytics.charts.noZone');
  }

  generatePdf(): void {
    this.store.downloadPdfReport(
      () => this.snackBar.open(this.translate.instant('analytics.pdfReady'), 'OK', { duration: 3000 }),
      () => this.snackBar.open(this.translate.instant('analytics.pdfError'), 'OK', { duration: 4000 }),
    );
  }

  get chartMenu(): ContextMenuItem[] {
    return [
      { label: this.t('analytics.exportCsv'),   icon: 'download',       action: () => this.exportCsv() },
      { label: this.t('analytics.generatePdf'), icon: 'picture_as_pdf', action: () => this.generatePdf() },
    ];
  }

  relocationMenu(machine: string): ContextMenuItem[] {
    return [
      { label: this.t('analytics.menu.copyMachine'), icon: 'content_copy', action: () => this.clipboard.copyWithFeedback(machine) },
      { label: '', icon: '', separator: true, action: () => {} },
      { label: this.t('analytics.exportCsv'),        icon: 'download',     action: () => this.exportCsv() },
    ];
  }
}
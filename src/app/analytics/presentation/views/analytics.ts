import { Component, computed, DestroyRef, effect, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DecimalPipe } from '@angular/common';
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
  private readonly store         = inject(AnalyticsStore);
  private readonly adminGymStore = inject(AdminGymStore);
  readonly zoneStore             = inject(ZoneStore);
  private readonly snackBar      = inject(MatSnackBar);
  private readonly translate     = inject(TranslateService);
  private readonly destroyRef    = inject(DestroyRef);

  constructor() {
    effect(() => {
      const gymId = this.adminGymStore.primaryGym()?.gymId;
      if (gymId) this.zoneStore.load(gymId);
    });
  }

  ngOnInit(): void {
    this.store.load();
    this.dateRange.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ start, end }) => {
        if (start && end) this.store.setCustomRange(start, end);
      });
  }

  // ── Filters ──────────────────────────────────────────────────────────────
  readonly selectedPeriod = this.store.selectedPeriod;
  readonly selectedBranch = this.store.selectedBranch;
  readonly branches       = this.store.branches;
  readonly exportingPdf   = this.store.exportingPdf;
  readonly hasCustomRange = computed(() => this.store.customRange() !== null);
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
    this.store.clearCustomRange();
  }

  // ── Stats (computed signal — called as stats() in template) ──────────────
  readonly stats = this.store.stats;

  // ── Bar chart ─────────────────────────────────────────────────────────────
  get weeklyData() { return this.store.weeklyData(); }

  readonly barTicks = this.store.barTicks;

  barPct(value: number): string { return `${(value / this.store.maxCapacity()) * 100}%`; }

  // ── Pie chart ─────────────────────────────────────────────────────────────
  get machineTypes() { return this.store.machineTypes(); }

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

  readonly relocationPage     = signal(0);
  readonly relocationPageSize = signal(5);
  readonly pagedRelocations = computed(() =>
    paginate(this.store.relocationData(), this.relocationPage(), this.relocationPageSize())
  );

  // ── Actions ───────────────────────────────────────────────────────────────
  exportCsv(): void {
    const s = this.stats();
    const rows: string[][] = [
      ['SpotTrack Analytics Export', new Date().toLocaleDateString('es-PE')],
      [],
      ['ESTADÍSTICAS GENERALES'],
      ['Horas Totales de Uso', `${s.totalHours}h`, s.hoursChange === null ? 'sin datos del periodo anterior' : `${this.signed(s.hoursChange)}% vs periodo anterior`],
      ['Tasa de Ocupación',    `${s.occupancy}%`,  `${this.signed(s.occupancyChange)} pp vs periodo anterior`],
      ['Pico Máximo',          `${s.peak}%`,        s.peakTime],
      ['Equipos sin uso',      `${s.inactive}`,    `${this.signed(s.inactiveChange)} vs periodo anterior`],
      [],
      ['USO POR DÍA DE LA SEMANA'],
      ['Día', 'Uso (h)', 'Periodo Anterior (h)'],
      ...this.weeklyData.map(d => [d.day, String(d.usage), String(d.prevUsage)]),
      [],
      ['PICOS DE OCUPACIÓN POR HORA'],
      ['Hora', 'Ocupación (%)'],
      ...this.hourlyData.map(d => [d.hour, String(d.occupancy)]),
      [],
      ['OCUPACIÓN POR DÍA Y HORA (%)'],
      ['Día', ...this.gridHours()],
      ...this.dayHourGrid().map(r => [r.day, ...r.cells.map(c => c.occupancy === null ? '' : String(c.occupancy))]),
      [],
      ['RECOMENDACIONES DE REUBICACIÓN'],
      ['Máquina', 'Uso de la Máquina (%)', 'Sede Origen', 'Ocupación Origen (%)', 'Sede Destino', 'Ocupación Destino (%)', 'Motivo'],
      ...this.relocationData.map(r => [
        r.machine, String(r.machineUtilization), r.fromBranch, String(r.fromOccupancy),
        r.toBranch, String(r.toOccupancy), r.reason,
      ]),
    ];

    const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `spottrack-analytics-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  generatePdf(): void {
    this.store.downloadPdfReport(
      () => this.snackBar.open(this.translate.instant('analytics.pdfReady'), 'OK', { duration: 3000 }),
      () => this.snackBar.open(this.translate.instant('analytics.pdfError'), 'OK', { duration: 4000 }),
    );
  }

  readonly chartMenu: ContextMenuItem[] = [
    { label: 'Export CSV',    icon: 'download',         action: () => this.exportCsv() },
    { label: 'Generate PDF',  icon: 'picture_as_pdf',   action: () => this.generatePdf() },
  ];

  relocationMenu(machine: string): ContextMenuItem[] {
    return [
      { label: 'Copy machine name', icon: 'content_copy', action: () => navigator.clipboard.writeText(machine) },
      { label: '', icon: '', separator: true, action: () => {} },
      { label: 'Export CSV',        icon: 'download',     action: () => this.exportCsv() },
    ];
  }
}
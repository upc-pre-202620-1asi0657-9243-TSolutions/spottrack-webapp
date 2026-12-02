import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, Subject, switchMap } from 'rxjs';
import { UsageHeatmapApi } from '../infrastructure/usage-heatmap-api';
import {
  Amount, EquipmentPerformance, EquipmentPerformanceReport,
} from '../domain/model/equipment-performance.entity';
import { DateRange, lastDays } from './gym-calendar';

export type FinancialPeriod = 'month' | 'quarter' | 'year';

const PERIOD_DAYS: Record<FinancialPeriod, number> = { month: 30, quarter: 90, year: 365 };

/** One slice of the maintenance spend: what completion logs of corrective or preventive tickets registered. */
export interface CostSlice {
  key:    'corrective' | 'preventive';
  amount: number;
  pct:    number;
  color:  string;
}

type Outcome = { report: EquipmentPerformanceReport } | { error: true };

/** Adds amounts up per currency; amounts of different currencies are never mixed. */
export function sumPerCurrency(amounts: (Amount | null)[]): Amount[] {
  const totals = new Map<string, number>();
  for (const a of amounts) {
    if (a) totals.set(a.currency, (totals.get(a.currency) ?? 0) + a.amount);
  }
  return [...totals.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }));
}

/**
 * Money side of the gym, from recorded data only: maintenance cost registered on completion logs, spare parts
 * taken from stock (as units: they have no price), purchase prices, and how much the machines were used.
 * The platform records no revenue nor a cost of downtime, so there is no ROI or loss figure here.
 */
@Injectable({ providedIn: 'root' })
export class FinancialImpactStore {
  private readonly api        = inject(UsageHeatmapApi);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _report  = signal<EquipmentPerformanceReport | null>(null);
  private readonly _loading = signal(false);
  private readonly _error   = signal(false);
  private readonly requests = new Subject<{ gymId: string; range: DateRange }>();
  private gymId: string | null = null;

  readonly selectedPeriod = signal<FinancialPeriod>('month');
  readonly activeRange    = computed(() => lastDays(PERIOD_DAYS[this.selectedPeriod()]));

  readonly report  = this._report.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error   = this._error.asReadonly();
  readonly totals  = computed(() => this._report()?.totals ?? null);

  /** Machines with maintenance activity in the period, the most expensive first. */
  readonly maintenanceByMachine = computed<EquipmentPerformance[]>(() =>
    (this._report()?.equipment ?? [])
      .filter(e => e.maintenanceCost > 0 || e.sparePartUnits > 0 || e.ticketsOpened > 0 || e.openTickets > 0)
      .sort((a, b) => b.maintenanceCost - a.maintenanceCost || b.sparePartUnits - a.sparePartUnits
        || a.name.localeCompare(b.name))
  );

  readonly costSlices = computed<CostSlice[]>(() => {
    const totals = this.totals();
    if (!totals || totals.maintenanceCost <= 0) return [];
    const pct = (value: number) => Math.round((value / totals.maintenanceCost) * 100);
    return [
      { key: 'corrective', amount: totals.correctiveCost, pct: pct(totals.correctiveCost), color: 'var(--danger)' },
      { key: 'preventive', amount: totals.preventiveCost, pct: pct(totals.preventiveCost), color: 'var(--success)' },
    ];
  });

  /** Every machine with what it cost and how much it was used, the least used first. */
  readonly investmentRows = computed<EquipmentPerformance[]>(() => this._report()?.equipment ?? []);

  readonly underusedMachines = computed(() =>
    (this._report()?.equipment ?? []).filter(e => e.classification === 'UNDERUSED')
  );

  /** Purchase value of the underused machines: capital that is barely being used. */
  readonly underusedInvestment = computed(() => sumPerCurrency(this.underusedMachines().map(e => e.purchasePrice)));

  /** Machines at or above the saturated rate, the busiest first: candidates for an extra unit. */
  readonly saturatedMachines = computed(() =>
    (this._report()?.equipment ?? [])
      .filter(e => e.classification === 'SATURATED')
      .sort((a, b) => b.utilizationRate - a.utilizationRate)
  );

  constructor() {
    this.requests.pipe(
      switchMap(({ gymId, range }) => this.api.getEquipmentPerformance(gymId, range.from, range.to).pipe(
        map((report): Outcome => ({ report })),
        catchError(() => of<Outcome>({ error: true })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(outcome => {
      if ('report' in outcome) this._report.set(outcome.report);
      else { this._report.set(null); this._error.set(true); }
      this._loading.set(false);
    });
  }

  load(gymId: string): void {
    if (this.gymId !== gymId) this._report.set(null);
    this.gymId = gymId;
    this._loading.set(true);
    this._error.set(false);
    this.requests.next({ gymId, range: this.activeRange() });
  }

  setPeriod(period: FinancialPeriod): void {
    this.selectedPeriod.set(period);
  }

  /** Called on logout so the next session never sees this gym's figures. */
  reset(): void {
    this.gymId = null;
    this._report.set(null);
    this._loading.set(false);
    this._error.set(false);
    this.selectedPeriod.set('month');
  }
}

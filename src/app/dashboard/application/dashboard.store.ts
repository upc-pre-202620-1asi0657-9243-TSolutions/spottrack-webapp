import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, forkJoin, map, of, Subject, switchMap } from 'rxjs';
import { UsageHeatmapApi } from '../../analytics/infrastructure/usage-heatmap-api';
import { UsageHeatmapResource } from '../../analytics/infrastructure/usage-heatmap-response';
import {
  EquipmentPerformance, EquipmentPerformanceReport,
} from '../../analytics/domain/model/equipment-performance.entity';
import { DateRange, lastDays } from '../../analytics/application/gym-calendar';
import { EquipmentStore } from '../../gym/application/equipment.store';
import { MaintenanceStore } from '../../maintenance/application/maintenance.store';

export interface HourlyOccupancyPoint {
  hour:      string;
  /** % of the gym's machines in use during that hour of the day, averaged over the window. */
  occupancy: number;
}

/** Days the dashboard looks back on; the same window feeds every usage figure on it. */
export const DASHBOARD_WINDOW_DAYS = 30;

type Outcome = { usage: UsageHeatmapResource; performance: EquipmentPerformanceReport } | { error: true };

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

/**
 * Admin home. Equipment counts and tickets come from their own stores; usage comes from the backend's
 * analytics of real sensor sessions for the admin's gym over the last {@link DASHBOARD_WINDOW_DAYS} days.
 */
@Injectable({ providedIn: 'root' })
export class DashboardStore {
  private readonly usageApi         = inject(UsageHeatmapApi);
  private readonly destroyRef       = inject(DestroyRef);
  private readonly equipmentStore   = inject(EquipmentStore);
  private readonly maintenanceStore = inject(MaintenanceStore);

  private readonly usageSignal       = signal<UsageHeatmapResource | null>(null);
  private readonly performanceSignal = signal<EquipmentPerformanceReport | null>(null);
  private readonly loadingSignal     = signal(false);
  private readonly errorSignal       = signal(false);
  private readonly rangeSignal       = signal<DateRange | null>(null);
  private readonly requests          = new Subject<{ gymId: string; range: DateRange }>();
  private gymId: string | null = null;

  readonly loading = this.loadingSignal.asReadonly();
  readonly error   = this.errorSignal.asReadonly();
  readonly range   = this.rangeSignal.asReadonly();

  // ── Occupancy by hour of the day (real sensor sessions, capacity = machines × opening minutes) ──
  /** One point per opening hour, so the x axis is linear. */
  readonly hourlyOccupancy = computed<HourlyOccupancyPoint[]>(() =>
    (this.usageSignal()?.hourly ?? []).map(h => ({ hour: hourLabel(h.hour), occupancy: h.occupancyRate }))
  );

  readonly hasOccupancy = computed(() => this.hourlyOccupancy().some(p => p.occupancy > 0));

  readonly peakHour = computed(() => {
    const usage = this.usageSignal();
    return usage?.peakHour == null ? null : { hour: hourLabel(usage.peakHour), occupancy: usage.peakOccupancyRate };
  });

  private readonly SVG_W = 680;
  private readonly SVG_H = 160;

  readonly linePoints = computed(() => {
    const data = this.hourlyOccupancy();
    return data.map((d, i) => ({
      x: (i / Math.max(data.length - 1, 1)) * this.SVG_W,
      y: this.SVG_H - (Math.min(d.occupancy, 100) / 100) * this.SVG_H,
      ...d,
    }));
  });

  readonly polylinePoints = computed(() =>
    this.linePoints().map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  );

  readonly areaPath = computed(() => {
    const pts = this.linePoints();
    if (!pts.length) return '';
    return (
      `M${pts[0].x},${this.SVG_H} ` +
      pts.map(p => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
      ` L${pts[pts.length - 1].x},${this.SVG_H} Z`
    );
  });

  // ── KPI summary cards ─────────────────────────────────────────────────────
  readonly operationalCount = computed(() => this.equipmentStore.operationalCount());
  readonly maintenanceCount = computed(() => this.equipmentStore.maintenanceCount());
  readonly outOfOrderCount  = computed(() => this.equipmentStore.outOfServiceCount());
  readonly totalTickets     = computed(() => this.maintenanceStore.totalTickets());

  // ── Hours of use per machine (the busiest ones) ───────────────────────────
  static readonly MAX_USAGE_BARS = 10;

  readonly machineUsageBars = computed(() =>
    [...(this.performanceSignal()?.equipment ?? [])]
      .filter(e => e.usageHours > 0)
      .sort((a, b) => b.usageHours - a.usageHours)
      .slice(0, DashboardStore.MAX_USAGE_BARS)
      .map(e => ({ id: e.equipmentId, name: e.name, location: e.location, hours: e.usageHours }))
  );

  readonly maxBarHours = computed(() => Math.max(...this.machineUsageBars().map(b => b.hours), 1));

  // ── Underused equipment: below the backend's low-demand utilization rate ──
  readonly underusedRate = computed(() => this.performanceSignal()?.underusedRate ?? null);

  readonly underutilizedEquipment = computed<EquipmentPerformance[]>(() =>
    (this.performanceSignal()?.equipment ?? [])
      .filter(e => e.classification === 'UNDERUSED')
      .sort((a, b) => a.utilizationRate - b.utilizationRate || a.usageHours - b.usageHours
        || a.name.localeCompare(b.name))
  );

  // ── Maintenance kanban ────────────────────────────────────────────────────
  readonly pendingTickets    = computed(() => this.maintenanceStore.pendingTickets());
  readonly inProgressTickets = computed(() => this.maintenanceStore.inProgressTickets());
  readonly resolvedTickets   = computed(() => this.maintenanceStore.resolvedTickets());

  ticketLabel(id: string): string {
    return `T-${id.slice(0, 8)}`;
  }

  equipmentName(equipmentId: string): string {
    return this.equipmentStore.equipment().find(e => e.uuid === equipmentId)?.name
      ?? equipmentId;
  }

  constructor() {
    this.requests.pipe(
      switchMap(({ gymId, range }) => forkJoin({
        usage:       this.usageApi.getGymUsage(gymId, range.from, range.to),
        performance: this.usageApi.getEquipmentPerformance(gymId, range.from, range.to),
      }).pipe(
        map((value): Outcome => value),
        catchError(() => of<Outcome>({ error: true })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(outcome => {
      if ('error' in outcome) {
        this.errorSignal.set(true);
      } else {
        this.usageSignal.set(outcome.usage);
        this.performanceSignal.set(outcome.performance);
      }
      this.loadingSignal.set(false);
    });
  }

  /** Loads the usage of the gym; called by the dashboard view, never on construction. */
  load(gymId: string): void {
    if (this.gymId !== gymId) {
      this.usageSignal.set(null);
      this.performanceSignal.set(null);
    }
    this.gymId = gymId;
    const range = lastDays(DASHBOARD_WINDOW_DAYS);
    this.rangeSignal.set(range);
    this.loadingSignal.set(true);
    this.errorSignal.set(false);
    this.requests.next({ gymId, range });
  }

  /** Called on logout so the next session never sees this gym's figures. */
  reset(): void {
    this.gymId = null;
    this.usageSignal.set(null);
    this.performanceSignal.set(null);
    this.rangeSignal.set(null);
    this.loadingSignal.set(false);
    this.errorSignal.set(false);
  }
}

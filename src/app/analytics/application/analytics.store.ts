import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, Observable, of, Subject, switchMap } from 'rxjs';
import { UsageHeatmapApi } from '../infrastructure/usage-heatmap-api';
import { DailyUsageResource, UsageHeatmapResource } from '../infrastructure/usage-heatmap-response';
import { BranchDemandResource, RelocationInsightsResource } from '../infrastructure/relocation-insights-response';
import { DateRange, gymToday, isoDate, isValidRange, lastDays } from './gym-calendar';
import { AdminGymStore } from '../../gym/application/admin-gym.store';
import { ZoneStore } from '../../gym/application/zone.store';
import { EquipmentApi } from '../../gym/infrastructure/equipment-api';

// ── Hourly occupancy point ────────────────────────────────────────────────────
export interface HourlyPoint { hour: string; occupancy: number; /** Reached the stress threshold. */ peak: boolean; }

// ── Consecutive stress-peak hours, e.g. 18:00 - 20:00 at up to 94% ──────────
export interface PeakSlot { range: string; maxOccupancy: number; }

// ── Usage per weekday (hours), for the window and the one right before ───────
/** day is the backend's DayOfWeek (MONDAY…), translated by the view. */
export interface WeekDay { day: DailyUsageResource['dayOfWeek']; usage: number; prevUsage: number; }

// ── Occupancy grid: one row per weekday, one cell per opening hour ────────────
export interface DayHourCell {
  hour:      string;
  /** null when the window never reached this slot (e.g. a weekday outside it). */
  occupancy: number | null;
  peak:      boolean;
}
export interface DayHourRow { day: DailyUsageResource['dayOfWeek']; cells: DayHourCell[]; }

// ── Relocation recommendation (computed by the backend) ──────────────────────
export interface RelocationRec {
  equipmentId:          string;
  machine:              string;
  fromBranchId:         string;
  fromBranch:           string;
  fromOccupancy:        number;
  toBranchId:           string;
  toBranch:             string;
  toOccupancy:          number;
  /** % of opening hours the machine itself was in use. */
  machineUtilization:   number;
  /** Minutes the machine itself was in use. */
  machineMinutes:       number;
}

// ── Usage share per zone (pie) ────────────────────────────────────────────────
/** name is the zone's name from the gym structure; null for machines without a zone or the "other zones" slice. */
export interface ZoneShare { key: string; name: string | null; other: boolean; hours: number; pct: number; color: string; }

// ── KPI stat card ─────────────────────────────────────────────────────────────
export interface BranchStats {
  totalHours:      number;
  /** % change vs the previous window; null when the previous window had no use to compare with. */
  hoursChange:     number | null;
  occupancy:       number;
  occupancyChange: number;
  peak:            number;
  peakTime:        string;
  /** Equipment with no use at all in the window. */
  inactive:        number;
  /** Change in that count vs the previous window. */
  inactiveChange:  number;
}

// ── Executive summary, derived from the same measured data ───────────────────
export interface ExecutiveSummary {
  hoursChange:     number | null;
  /** Hours of the day whose occupancy reached the stress threshold, e.g. ['18:00', '19:00']. */
  stressHours:     string[];
  inactive:        number;
  equipmentCount:  number;
}

/** Hourly occupancy at or above this % counts as a stress peak (same line as the chart's 90% guide). */
export const STRESS_OCCUPANCY = 90;

const WEEKDAYS: DailyUsageResource['dayOfWeek'][] =
  ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

/** Zones shown on their own in the usage pie; the rest are added up as "other zones". */
const MAX_ZONE_SLICES = 5;
const ZONE_COLORS = ['var(--accent)', 'var(--teal)', 'var(--success)', 'var(--warning)', 'var(--info)'];
const OTHER_ZONES_COLOR = 'var(--text-faint)';

type Outcome<T> = { value: T } | { error: unknown };

/** silent: a background refresh, which neither shows the loading state nor drops the figures on screen if it fails. */
interface UsageRequest    { gymId: string; branch: string; range: DateRange; silent: boolean; }
interface InsightsRequest { gymId: string; range: DateRange; silent: boolean; }

function settle<T>(request: Observable<T>): Observable<Outcome<T>> {
  return request.pipe(
    map((value): Outcome<T> => ({ value })),
    catchError((error: unknown) => of<Outcome<T>>({ error })),
  );
}

function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function toHours(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}

/** Smallest 1/2/5×10ⁿ value at or above `value`, so the bar chart axis has round ticks. */
function niceCeiling(value: number): number {
  if (value <= 0) return 1;
  const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
  const step = [1, 2, 5, 10].find(f => f * magnitude >= value) ?? 10;
  return step * magnitude;
}

@Injectable({ providedIn: 'root' })
export class AnalyticsStore {

  private readonly usageApi      = inject(UsageHeatmapApi);
  private readonly adminGymStore = inject(AdminGymStore);
  private readonly zoneStore     = inject(ZoneStore);
  private readonly equipmentApi  = inject(EquipmentApi);
  private readonly destroyRef    = inject(DestroyRef);

  // ── Raw signals ───────────────────────────────────────────────────────────
  /** Usage measured by the backend from real sensor sessions for the selected period and branch. */
  private readonly _usage           = signal<UsageHeatmapResource | null>(null);
  /** Branch demand and relocation suggestions for the selected period. */
  private readonly _insights        = signal<RelocationInsightsResource | null>(null);
  private readonly _usageLoading    = signal(false);
  private readonly _insightsLoading = signal(false);
  private readonly _usageError      = signal(false);
  private readonly _insightsError   = signal(false);
  private readonly _exportingPdf    = signal(false);
  private readonly _relocatingId    = signal<string | null>(null);
  /** When the usage on screen was last received from the backend. */
  private readonly _updatedAt       = signal<Date | null>(null);
  /** Gym the data on screen belongs to, so a switch of gym never shows the previous one's figures. */
  private gymId: string | null = null;

  private readonly usageRequests    = new Subject<UsageRequest>();
  private readonly insightsRequests = new Subject<InsightsRequest>();

  readonly loading      = computed(() => this._usageLoading() || this._insightsLoading());
  /** A request failed; the view shows an error state instead of empty charts. */
  readonly error        = computed(() => this._usageError() || this._insightsError());
  readonly exportingPdf = this._exportingPdf.asReadonly();
  readonly relocatingId = this._relocatingId.asReadonly();
  readonly hasData      = computed(() => this._usage() !== null);
  readonly updatedAt    = this._updatedAt.asReadonly();

  // ── Filter signals (driven from UI) ──────────────────────────────────────
  /** 'all' or a branchId of the admin's gym. */
  readonly selectedBranch = signal<string>('all');
  readonly selectedPeriod = signal<'month' | 'quarter' | 'year'>('month');
  readonly customRange    = signal<{ from: string; to: string } | null>(null);

  private readonly periodDays = computed(() =>
    ({ month: 30, quarter: 90, year: 365 })[this.selectedPeriod()]
  );

  /** Effective inclusive date window (gym calendar) shared across analytics queries and PDF export. */
  readonly activeRange = computed(() => this.customRange() ?? lastDays(this.periodDays()));

  /** The custom range is longer than the backend accepts (366 days); nothing is requested. */
  readonly rangeTooLong = computed(() => !isValidRange(this.activeRange()));

  /** Real branches of the gym, for the branch filter. */
  readonly branches = computed(() =>
    (this._insights()?.branches ?? []).map(b => ({ branchId: b.branchId, name: b.name }))
  );

  // ── KPI stat cards ────────────────────────────────────────────────────────
  readonly stats = computed<BranchStats>(() => {
    const usage = this._usage();
    if (!usage) {
      return { totalHours: 0, hoursChange: null, occupancy: 0, occupancyChange: 0,
               peak: 0, peakTime: '—', inactive: 0, inactiveChange: 0 };
    }

    const minutes         = (usage.daily ?? []).reduce((s, d) => s + d.activeMinutes, 0);
    const previousMinutes = (usage.daily ?? []).reduce((s, d) => s + d.previousActiveMinutes, 0);
    const peakHour        = usage.peakHour;

    return {
      totalHours:      Math.round(minutes / 60),
      hoursChange:     previousMinutes > 0 ? Math.round(((minutes - previousMinutes) / previousMinutes) * 100) : null,
      occupancy:       usage.occupancyRate,
      occupancyChange: Math.round((usage.occupancyRate - usage.previousOccupancyRate) * 10) / 10,
      peak:            usage.peakOccupancyRate,
      peakTime:        peakHour === null ? '—' : `${hourLabel(peakHour)} - ${hourLabel(peakHour + 1)}`,
      inactive:        usage.inactiveEquipmentCount ?? 0,
      inactiveChange:  (usage.inactiveEquipmentCount ?? 0) - (usage.previousInactiveEquipmentCount ?? 0),
    };
  });

  // ── Bar chart: usage per weekday, measured from sensor sessions ──────────
  readonly weeklyData = computed<WeekDay[]>(() =>
    (this._usage()?.daily ?? []).map(d => ({
      day:       d.dayOfWeek,
      usage:     toHours(d.activeMinutes),
      prevUsage: toHours(d.previousActiveMinutes),
    }))
  );

  /** Top of the bar chart axis: the highest bar (current or previous), rounded up. */
  readonly maxCapacity = computed(() =>
    niceCeiling(Math.max(0, ...this.weeklyData().flatMap(b => [b.usage, b.prevUsage])))
  );

  /** Axis labels from top to bottom. */
  readonly barTicks = computed(() => {
    const max = this.maxCapacity();
    return [1, 0.75, 0.5, 0.25, 0].map(f => Math.round(max * f * 100) / 100);
  });

  // ── Line chart: hourly occupancy measured from sensor sessions ────────
  readonly hourlyData = computed<HourlyPoint[]>(() =>
    (this._usage()?.hourly ?? []).map(h => ({
      hour:      hourLabel(h.hour),
      occupancy: h.occupancyRate,
      peak:      h.occupancyRate >= STRESS_OCCUPANCY,
    }))
  );

  /** Opening hours of the grid's columns, e.g. ['06:00', ..., '21:00']. */
  readonly gridHours = computed<string[]>(() => {
    const usage = this._usage();
    if (!usage) return [];
    return Array.from({ length: usage.closingHour - usage.openingHour }, (_, i) => hourLabel(usage.openingHour + i));
  });

  /** Occupancy of every opening hour on every weekday, Monday first. */
  readonly dayHourGrid = computed<DayHourRow[]>(() => {
    const usage = this._usage();
    if (!usage) return [];
    const rates = new Map((usage.hourlyByDay ?? []).map(o => [`${o.dayOfWeek}-${o.hour}`, o.occupancyRate]));
    return WEEKDAYS.map(day => ({
      day,
      cells: Array.from({ length: usage.closingHour - usage.openingHour }, (_, i) => {
        const hour      = usage.openingHour + i;
        const occupancy = rates.get(`${day}-${hour}`) ?? null;
        return { hour: hourLabel(hour), occupancy, peak: occupancy !== null && occupancy >= STRESS_OCCUPANCY };
      }),
    }));
  });

  /** Weekday + hour slots that reached the stress threshold, busiest first. */
  readonly dayHourPeaks = computed(() =>
    this.dayHourGrid()
      .flatMap(r => r.cells.filter(c => c.peak).map(c => ({ day: r.day, hour: c.hour, occupancy: c.occupancy as number })))
      .sort((a, b) => b.occupancy - a.occupancy)
  );

  /** Whether any session fell inside opening hours in the selected window. */
  readonly hasHourlyUsage = computed(() => (this._usage()?.hourly ?? []).some(h => h.occupancyRate > 0));

  /** Stress-peak hours merged into consecutive time slots, in order of the day. */
  readonly peakSlots = computed<PeakSlot[]>(() => {
    const slots: PeakSlot[] = [];
    let start: number | null = null;
    let max = 0;
    const hourly = this._usage()?.hourly ?? [];
    hourly.forEach((h, i) => {
      if (h.occupancyRate >= STRESS_OCCUPANCY) {
        if (start === null) { start = h.hour; max = 0; }
        max = Math.max(max, h.occupancyRate);
      }
      const next = hourly[i + 1];
      const slotEnds = start !== null && (!next || next.occupancyRate < STRESS_OCCUPANCY || next.hour !== h.hour + 1);
      if (slotEnds && start !== null) {
        slots.push({ range: `${hourLabel(start)} - ${hourLabel(h.hour + 1)}`, maxOccupancy: max });
        start = null;
      }
    });
    return slots;
  });

  // ── Pie chart: share of the hours of use per zone ─────────────────────────
  /** Zone names come from the gym structure (ZoneStore); a heatmap only carries zone ids. */
  readonly zoneShares = computed<ZoneShare[]>(() => {
    const names = new Map(this.zoneStore.zones().map(z => [z.zoneId, z.zoneName]));
    const minutes = new Map<string, number>();
    for (const e of this._usage()?.equipment ?? []) {
      const key = e.zoneId ?? '';
      minutes.set(key, (minutes.get(key) ?? 0) + e.activeMinutes);
    }
    const total = [...minutes.values()].reduce((s, m) => s + m, 0);
    if (total <= 0) return [];

    const sorted = [...minutes.entries()].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]);
    const shown  = sorted.slice(0, MAX_ZONE_SLICES);
    const rest   = sorted.slice(MAX_ZONE_SLICES).reduce((s, [, m]) => s + m, 0);
    const slices: ZoneShare[] = shown.map(([key, m], i) => ({
      key, name: key ? names.get(key) ?? null : null, other: false,
      hours: toHours(m), pct: Math.round((m / total) * 100), color: ZONE_COLORS[i % ZONE_COLORS.length],
    }));
    if (rest > 0) {
      slices.push({ key: 'other', name: null, other: true, hours: toHours(rest),
                    pct: Math.round((rest / total) * 100), color: OTHER_ZONES_COLOR });
    }
    return slices;
  });

  pieGradient(): string {
    const slices = this.zoneShares();
    if (!slices.length) return 'var(--surface-3) 0% 100%';
    let cur = 0;
    return slices.map((t, i) => {
      // Rounded percentages can sum to 99 or 101; the last slice always closes the circle.
      const start = cur; cur = i === slices.length - 1 ? 100 : cur + t.pct;
      return `${t.color} ${start}% ${cur}%`;
    }).join(', ');
  }

  // ── Relocation recommendations (backend: idle branch → saturated branch) ──
  readonly branchDemand = computed<BranchDemandResource[]>(() => this._insights()?.branches ?? []);

  readonly relocationData = computed<RelocationRec[]>(() => {
    const branch      = this.selectedBranch();
    const suggestions = this._insights()?.suggestions ?? [];
    return suggestions
      .filter(s => branch === 'all' || s.fromBranchId === branch || s.toBranchId === branch)
      .map(s => ({
        equipmentId:        s.equipmentId,
        machine:            s.equipmentName,
        fromBranchId:       s.fromBranchId,
        fromBranch:         s.fromBranchName,
        fromOccupancy:      s.fromBranchUtilizationRate,
        toBranchId:         s.toBranchId,
        toBranch:           s.toBranchName,
        toOccupancy:        s.toBranchUtilizationRate,
        machineUtilization: s.equipmentUtilizationRate,
        machineMinutes:     s.equipmentUsageMinutes,
      }));
  });

  // ── Executive summary ─────────────────────────────────────────────────────
  readonly executiveSummary = computed<ExecutiveSummary>(() => ({
    hoursChange:    this.stats().hoursChange,
    stressHours:    this.hourlyData().filter(h => h.peak).map(h => h.hour),
    inactive:       this.stats().inactive,
    equipmentCount: this._usage()?.equipmentCount ?? 0,
  }));

  // ── SVG line chart geometry ───────────────────────────────────────────────
  readonly SVG_W = 1160;
  readonly SVG_H = 200;

  readonly linePoints = computed(() =>
    this.hourlyData().map((d, i) => ({
      x: (i / Math.max(this.hourlyData().length - 1, 1)) * this.SVG_W,
      y: this.SVG_H - (d.occupancy / 100) * this.SVG_H,
      ...d,
    }))
  );

  readonly polylinePoints = computed(() =>
    this.linePoints().map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  );

  readonly areaPath = computed(() => {
    const pts = this.linePoints();
    if (!pts.length) return '';
    return `M${pts[0].x},${this.SVG_H} ${pts.map(p => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} L${pts[pts.length - 1].x},${this.SVG_H} Z`;
  });

  readonly threshold90Y = this.SVG_H - (STRESS_OCCUPANCY / 100) * this.SVG_H;

  // ── Loading: nothing is requested until a view asks for it ───────────────
  constructor() {
    // switchMap drops the answer of a request a newer one replaced (fast filter changes).
    // A silent refresh keeps the current figures until the new ones arrive, and keeps them if it fails.
    this.usageRequests.pipe(
      switchMap(({ gymId, branch, range, silent }) => settle(branch === 'all'
        ? this.usageApi.getGymUsage(gymId, range.from, range.to)
        : this.usageApi.getBranchUsage(branch, range.from, range.to)).pipe(map(outcome => ({ outcome, silent })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ outcome, silent }) => {
      if ('value' in outcome) {
        this._usage.set(outcome.value);
        this._usageError.set(false);
        this._updatedAt.set(new Date());
      } else if (!silent) {
        this._usage.set(null);
        this._usageError.set(true);
      }
      this._usageLoading.set(false);
    });

    this.insightsRequests.pipe(
      switchMap(({ gymId, range, silent }) => settle(this.usageApi.getRelocationInsights(gymId, range.from, range.to))
        .pipe(map(outcome => ({ outcome, silent })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ outcome, silent }) => {
      if ('value' in outcome) {
        this._insights.set(outcome.value);
        this._insightsError.set(false);
      } else if (!silent) {
        this._insights.set(null);
        this._insightsError.set(true);
      }
      this._insightsLoading.set(false);
    });
  }

  /** Measures the usage of the selected branch and period. */
  loadUsage(gymId: string): void {
    this.switchGym(gymId);
    if (this.rangeTooLong()) return;
    this._usageLoading.set(true);
    this._usageError.set(false);
    this.usageRequests.next({ gymId, branch: this.selectedBranch(), range: this.activeRange(), silent: false });
  }

  /** Compares the branches of the gym over the selected period. */
  loadInsights(gymId: string): void {
    this.switchGym(gymId);
    if (this.rangeTooLong()) return;
    this._insightsLoading.set(true);
    this._insightsError.set(false);
    this.insightsRequests.next({ gymId, range: this.activeRange(), silent: false });
  }

  /**
   * Whether the selected period is still running: a preset period always ends today, a custom range only when it
   * reaches today on the gym calendar. Only then can a refresh bring new figures.
   */
  isLive(now: Date = new Date()): boolean {
    const custom = this.customRange();
    return custom === null || custom.to >= gymToday(now);
  }

  /**
   * Fetches the figures on screen again in the background, without the loading state: the current ones stay until
   * the new ones arrive. Does nothing for a past period, a range the backend rejects, another gym or while a load
   * the user asked for is still running.
   */
  refresh(gymId: string): void {
    if (this.gymId !== gymId || this.rangeTooLong() || !this.isLive() || this.loading()) return;
    const range = this.activeRange();
    this.usageRequests.next({ gymId, branch: this.selectedBranch(), range, silent: true });
    this.insightsRequests.next({ gymId, range, silent: true });
  }

  private switchGym(gymId: string): void {
    if (this.gymId === gymId) return;
    // A branch picked for another gym means nothing here.
    if (this.gymId !== null) this.selectedBranch.set('all');
    this.gymId = gymId;
    this._usage.set(null);
    this._insights.set(null);
    this._updatedAt.set(null);
  }

  setPeriod(period: 'month' | 'quarter' | 'year'): void {
    this.customRange.set(null);
    this.selectedPeriod.set(period);
  }

  setCustomRange(start: Date | null, end: Date | null): void {
    if (!start || !end) return;
    const from = isoDate(start <= end ? start : end);
    const to   = isoDate(start <= end ? end : start);
    this.customRange.set({ from, to });
  }

  clearCustomRange(): void {
    this.customRange.set(null);
  }

  downloadPdfReport(onSuccess?: (fileName: string) => void, onError?: (err: unknown) => void): void {
    const gymId = this.adminGymStore.primaryGym()?.gymId;
    if (!gymId || this._exportingPdf()) return;

    const branch       = this.selectedBranch();
    if (this.rangeTooLong()) return;
    const { from, to } = this.activeRange();
    const scopeSlug    = branch === 'all' ? 'gym' : 'branch';
    const fileName     = `spottrack-usage-report-${scopeSlug}-${from}_to_${to}.pdf`;

    this._exportingPdf.set(true);
    const request$ = branch === 'all'
      ? this.usageApi.downloadGymReportPdf(gymId, from, to)
      : this.usageApi.downloadBranchReportPdf(branch, from, to);

    request$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: blob => {
          const url = URL.createObjectURL(blob);
          const a   = document.createElement('a');
          a.href     = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          this._exportingPdf.set(false);
          onSuccess?.(fileName);
        },
        error: err => {
          this._exportingPdf.set(false);
          onError?.(err);
        },
      });
  }

  relocateEquipment(
    equipmentId: string,
    zoneId: string,
    onSuccess?: () => void,
    onError?: (err: unknown) => void,
  ): void {
    if (this._relocatingId()) return;
    this._relocatingId.set(equipmentId);

    this.equipmentApi.relocateEquipment(equipmentId, zoneId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this._relocatingId.set(null);
          const gymId = this.adminGymStore.primaryGym()?.gymId;
          if (gymId) {
            this.loadUsage(gymId);
            this.loadInsights(gymId);
          }
          onSuccess?.();
        },
        error: err => {
          this._relocatingId.set(null);
          onError?.(err);
        },
      });
  }

  /** Called by AuthStore on logout to prevent stale analytics data from bleeding into the next session. */
  reset(): void {
    this.gymId = null;
    this._usage.set(null);
    this._insights.set(null);
    this._updatedAt.set(null);
    this.selectedBranch.set('all');
    this.selectedPeriod.set('month');
    this.customRange.set(null);
    this._exportingPdf.set(false);
    this._relocatingId.set(null);
    this._usageLoading.set(false);
    this._insightsLoading.set(false);
    this._usageError.set(false);
    this._insightsError.set(false);
  }
}
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, Subject, switchMap } from 'rxjs';
import { UsageHeatmapApi } from '../infrastructure/usage-heatmap-api';
import { UsageHeatmapResource } from '../infrastructure/usage-heatmap-response';
import { lastDays } from './gym-calendar';

export type UsageWindow = 'today' | 'week' | 'month';

const WINDOW_DAYS: Record<UsageWindow, number> = { today: 1, week: 7, month: 30 };

type Outcome = { heatmap: UsageHeatmapResource } | { error: string };

/**
 * Gym-wide usage history for the heat map. One request covers every branch;
 * views normalise the heat within whatever scope they show. A newer request cancels the one in flight.
 */
@Injectable({ providedIn: 'root' })
export class UsageHeatmapStore {
  private readonly api        = inject(UsageHeatmapApi);
  private readonly destroyRef = inject(DestroyRef);

  private readonly _heatmap = signal<UsageHeatmapResource | null>(null);
  private readonly _loading = signal(false);
  private readonly _error   = signal<string | null>(null);
  private readonly requests = new Subject<{ gymId: string; from: string; to: string }>();
  private gymId: string | null = null;

  readonly window  = signal<UsageWindow>('week');
  readonly heatmap = this._heatmap.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error   = this._error.asReadonly();

  /** Minutes of real use per equipment uuid within the selected window. */
  readonly activeMinutesByUuid = computed((): Record<string, number> => {
    const result: Record<string, number> = {};
    for (const e of this._heatmap()?.equipment ?? []) result[e.equipmentId] = e.activeMinutes;
    return result;
  });

  readonly hasUsage = computed(() => (this._heatmap()?.equipment ?? []).some(e => e.activeMinutes > 0));

  constructor() {
    this.requests.pipe(
      switchMap(({ gymId, from, to }) => this.api.getGymUsage(gymId, from, to).pipe(
        map((heatmap): Outcome => ({ heatmap })),
        catchError((err: unknown) => of<Outcome>({ error: err instanceof Error ? err.message : 'usage' })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(outcome => {
      if ('heatmap' in outcome) this._heatmap.set(outcome.heatmap);
      else this._error.set(outcome.error);
      this._loading.set(false);
    });
  }

  load(gymId: string): void {
    if (gymId !== this.gymId) this._heatmap.set(null);
    this.gymId = gymId;
    const { from, to } = lastDays(WINDOW_DAYS[this.window()]);
    this._loading.set(true);
    this._error.set(null);
    this.requests.next({ gymId, from, to });
  }

  setWindow(window: UsageWindow): void {
    this.window.set(window);
    if (this.gymId) this.load(this.gymId);
  }

  reset(): void {
    this.gymId = null;
    this._heatmap.set(null);
    this._loading.set(false);
    this._error.set(null);
  }
}

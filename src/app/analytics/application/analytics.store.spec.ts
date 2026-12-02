import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { AnalyticsStore } from './analytics.store';
import { ZoneStore } from '../../gym/application/zone.store';
import { environment } from '../../../environments/environment';
import { UsageHeatmapResource } from '../infrastructure/usage-heatmap-response';

function heatmap(equipment: UsageHeatmapResource['equipment']): UsageHeatmapResource {
  return {
    from: '2026-11-01', to: '2026-11-30', openingHour: 6, closingHour: 22, equipmentCount: equipment.length,
    occupancyRate: 10, previousOccupancyRate: 12, peakHour: null, peakOccupancyRate: 0, hourly: [], equipment,
    daily: [], inactiveEquipmentCount: 0, previousInactiveEquipmentCount: 0, hourlyByDay: [],
  };
}

const usage = (equipmentId: string, zoneId: string | null, activeMinutes: number) =>
  ({ equipmentId, zoneId, activeMinutes, sessionCount: 1, utilizationRate: 1, heat: 0 });

describe('AnalyticsStore', () => {
  let store: AnalyticsStore;
  let http: HttpTestingController;
  const base = `${environment.apiBase}/usage-analytics`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: ZoneStore, useValue: { zones: signal([
          { zoneId: 'z-cardio', zoneName: 'Cardio', branchId: 'b-1', maximumOccupancy: 10 },
          { zoneId: 'z-weights', zoneName: 'Pesas', branchId: 'b-1', maximumOccupancy: 10 },
        ]) } },
      ],
    });
    store = TestBed.inject(AnalyticsStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('does not call the backend on construction', () => {
    http.expectNone(() => true);
    expect(store.hasData()).toBe(false);
  });

  it('names the zones of the usage pie from the gym structure, never from their ids', () => {
    store.loadUsage('gym-1');
    http.expectOne(`${base}/gyms/gym-1?from=${store.activeRange().from}&to=${store.activeRange().to}`).flush(heatmap([
      usage('a', 'z-cardio', 90), usage('b', 'z-weights', 30), usage('c', null, 0),
    ]));

    expect(store.zoneShares().map(z => [z.name, z.hours, z.pct])).toEqual([['Cardio', 1.5, 75], ['Pesas', 0.5, 25]]);
  });

  it('reads one branch when a branch is selected', () => {
    store.selectedBranch.set('b-1');
    store.loadUsage('gym-1');
    http.expectOne(r => r.url === `${base}/branches/b-1`).flush(heatmap([]));
    expect(store.hasData()).toBe(true);
  });

  it('does not request a custom range longer than the backend accepts', () => {
    store.setCustomRange(new Date(2024, 0, 1), new Date(2026, 0, 1));
    store.loadUsage('gym-1');
    store.loadInsights('gym-1');

    expect(store.rangeTooLong()).toBe(true);
    http.expectNone(() => true);
  });

  it('flags an error instead of showing empty charts when the usage fails', () => {
    store.loadUsage('gym-1');
    http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush({}, { status: 500, statusText: 'Error' });

    expect(store.error()).toBe(true);
    expect(store.loading()).toBe(false);
  });

  it('drops the previous gym figures when the gym changes', () => {
    store.loadUsage('gym-1');
    http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap([usage('a', 'z-cardio', 60)]));
    store.selectedBranch.set('b-1');

    store.loadUsage('gym-2');

    expect(store.hasData()).toBe(false);
    expect(store.selectedBranch()).toBe('all');
    http.expectOne(r => r.url === `${base}/gyms/gym-2`).flush(heatmap([]));
  });

  it('compares occupancy against the previous window with its sign', () => {
    store.loadUsage('gym-1');
    http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap([]));
    expect(store.stats().occupancyChange).toBe(-2);
  });

  describe('background refresh', () => {
    
    function loadBoth(equipment: UsageHeatmapResource['equipment']): void {
      store.loadUsage('gym-1');
      store.loadInsights('gym-1');
      http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap(equipment));
      http.expectOne(r => r.url.endsWith('/relocation-insights')).flush({ branches: [], suggestions: [] });
    }

    it('fetches a running period again without the loading state and stamps the update', () => {
      loadBoth([usage('a', 'z-cardio', 60)]);
      const first = store.updatedAt();
      expect(first).not.toBeNull();

      store.refresh('gym-1');

      expect(store.loading()).toBe(false);
      expect(store.zoneShares()[0].hours).toBe(1);
      http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap([usage('a', 'z-cardio', 120)]));
      http.expectOne(r => r.url.endsWith('/relocation-insights')).flush({ branches: [], suggestions: [] });
      expect(store.zoneShares()[0].hours).toBe(2);
      expect(store.updatedAt()!.getTime()).toBeGreaterThanOrEqual(first!.getTime());
    });

    it('keeps the figures on screen when a refresh fails', () => {
      loadBoth([usage('a', 'z-cardio', 60)]);

      store.refresh('gym-1');
      http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush({}, { status: 500, statusText: 'Error' });
      http.expectOne(r => r.url.endsWith('/relocation-insights')).flush({}, { status: 500, statusText: 'Error' });

      expect(store.error()).toBe(false);
      expect(store.hasData()).toBe(true);
      expect(store.zoneShares()[0].hours).toBe(1);
    });

    it('does not refresh a custom range that already ended', () => {
      store.setCustomRange(new Date(2025, 0, 1), new Date(2025, 0, 31));
      loadBoth([]);

      expect(store.isLive()).toBe(false);
      store.refresh('gym-1');
      http.expectNone(() => true);
    });

    it('refreshes a custom range that reaches today', () => {
      const today = new Date();
      store.setCustomRange(today, new Date(today.getTime() + 30 * 86_400_000));
      loadBoth([]);

      expect(store.isLive()).toBe(true);
      store.refresh('gym-1');
      http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap([]));
      http.expectOne(r => r.url.endsWith('/relocation-insights')).flush({ branches: [], suggestions: [] });
    });

    it('does not interrupt a load the user asked for, nor refresh another gym', () => {
      store.loadUsage('gym-1');
      store.refresh('gym-1');
      store.refresh('gym-2');
      http.expectOne(r => r.url === `${base}/gyms/gym-1`).flush(heatmap([]));
      http.expectNone(() => true);
    });
  });
});

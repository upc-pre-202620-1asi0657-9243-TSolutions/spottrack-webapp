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
});

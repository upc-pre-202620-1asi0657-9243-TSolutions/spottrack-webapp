import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { DashboardStore } from './dashboard.store';
import { EquipmentStore } from '../../gym/application/equipment.store';
import { MaintenanceStore } from '../../maintenance/application/maintenance.store';
import { environment } from '../../../environments/environment';
import { performanceResource, performanceRow } from '../../analytics/testing/equipment-performance.fixtures';
import { UsageHeatmapResource } from '../../analytics/infrastructure/usage-heatmap-response';
import { lastDays } from '../../analytics/application/gym-calendar';

function heatmap(): UsageHeatmapResource {
  return {
    from: '2026-11-01', to: '2026-11-30', openingHour: 6, closingHour: 9, equipmentCount: 2,
    occupancyRate: 10, previousOccupancyRate: 5, peakHour: 7, peakOccupancyRate: 40,
    hourly: [{ hour: 6, occupancyRate: 0 }, { hour: 7, occupancyRate: 40 }, { hour: 8, occupancyRate: 10 }],
    equipment: [], daily: [], inactiveEquipmentCount: 0, previousInactiveEquipmentCount: 0, hourlyByDay: [],
  };
}

describe('DashboardStore', () => {
  let store: DashboardStore;
  let http: HttpTestingController;
  const base = `${environment.apiBase}/usage-analytics/gyms/gym-1`;

  beforeEach(() => {
    const empty = signal([]);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: EquipmentStore, useValue: { equipment: empty, operationalCount: signal(0), maintenanceCount: signal(0), outOfServiceCount: signal(0) } },
        { provide: MaintenanceStore, useValue: { totalTickets: signal(0), pendingTickets: empty, inProgressTickets: empty, resolvedTickets: empty } },
      ],
    });
    store = TestBed.inject(DashboardStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function loadGym(): void {
    store.load('gym-1');
    http.expectOne(r => r.url === base).flush(heatmap());
    http.expectOne(r => r.url === `${base}/equipment-performance`).flush(performanceResource([
      performanceRow({ equipmentId: 'busy', equipmentName: 'Cinta', usageMinutes: 600, classification: 'SATURATED', utilizationRate: 70 }),
      performanceRow({ equipmentId: 'idle', equipmentName: 'Rack', usageMinutes: 0, classification: 'UNDERUSED', utilizationRate: 0 }),
      performanceRow({ equipmentId: 'slow', equipmentName: 'Remo', usageMinutes: 60, classification: 'UNDERUSED', utilizationRate: 5 }),
    ]));
  }

  it('does not call the backend on construction', () => {
    http.expectNone(() => true);
  });

  it('reads the occupancy and the performance of the admin gym for the same 30-day gym window', () => {
    store.load('gym-1');
    const usage = http.expectOne(r => r.url === base);
    const performance = http.expectOne(r => r.url === `${base}/equipment-performance`);
    expect(usage.request.params.get('from')).toBe(lastDays(30).from);
    expect(performance.request.params.get('to')).toBe(lastDays(30).to);
    usage.flush(heatmap());
    performance.flush(performanceResource([]));
    expect(store.loading()).toBe(false);
  });

  it('plots one point per opening hour with the real occupancy', () => {
    loadGym();
    expect(store.hourlyOccupancy()).toEqual([
      { hour: '06:00', occupancy: 0 }, { hour: '07:00', occupancy: 40 }, { hour: '08:00', occupancy: 10 },
    ]);
    expect(store.peakHour()).toEqual({ hour: '07:00', occupancy: 40 });
  });

  it('lists unused machines as underused, least used first, with their named location', () => {
    loadGym();
    const rows = store.underutilizedEquipment();
    expect(rows.map(r => r.equipmentId)).toEqual(['idle', 'slow']);
    expect(rows[0].unused).toBe(true);
    expect(rows[0].location).toBe('Miraflores · Cardio');
  });

  it('charts the busiest machines by hours of real use, skipping unused ones', () => {
    loadGym();
    expect(store.machineUsageBars().map(b => [b.id, b.hours])).toEqual([['busy', 10], ['slow', 1]]);
  });

  it('shows an error state when the backend fails and forgets everything on reset', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === base).flush({}, { status: 500, statusText: 'Error' });
    http.match(r => r.url === `${base}/equipment-performance`).forEach(r => r.cancelled || r.flush(performanceResource([])));
    expect(store.error()).toBe(true);

    store.reset();
    expect(store.error()).toBe(false);
    expect(store.range()).toBeNull();
    expect(store.underutilizedEquipment()).toEqual([]);
  });
});

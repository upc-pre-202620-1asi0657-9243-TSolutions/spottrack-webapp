import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FinancialImpactStore, sumPerCurrency } from './financial-impact.store';
import { environment } from '../../../environments/environment';
import { performanceResource, performanceRow } from '../testing/equipment-performance.fixtures';
import { lastDays } from './gym-calendar';

describe('FinancialImpactStore', () => {
  let store: FinancialImpactStore;
  let http: HttpTestingController;
  const url = (gymId: string) => `${environment.apiBase}/usage-analytics/gyms/${gymId}/equipment-performance`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(FinancialImpactStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests nothing until a view asks for a gym', () => {
    http.expectNone(() => true);
    expect(store.report()).toBeNull();
  });

  it('reads the performance of the gym for the last 30 days of the gym calendar', () => {
    store.load('gym-1');
    const req = http.expectOne(r => r.url === url('gym-1'));
    expect(req.request.params.get('from')).toBe(lastDays(30).from);
    expect(req.request.params.get('to')).toBe(lastDays(30).to);
    req.flush(performanceResource([performanceRow()]));

    expect(store.loading()).toBe(false);
    expect(store.totals()?.maintenanceCost).toBe(150);
  });

  it('splits the maintenance spend only from what completion logs registered', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === url('gym-1')).flush(performanceResource([performanceRow()]));

    expect(store.costSlices()).toEqual([
      { key: 'corrective', amount: 100, pct: 67, color: 'var(--danger)' },
      { key: 'preventive', amount: 50, pct: 33, color: 'var(--success)' },
    ]);
  });

  it('adds up the investment of underused machines per currency and lists saturated ones busiest first', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === url('gym-1')).flush(performanceResource([
      performanceRow({ equipmentId: 'a', classification: 'UNDERUSED', purchasePrice: { currency: 'USD', amount: 1000 } }),
      performanceRow({ equipmentId: 'b', classification: 'UNDERUSED', purchasePrice: { currency: 'PEN', amount: 300 } }),
      performanceRow({ equipmentId: 'c', classification: 'UNDERUSED', purchasePrice: { currency: 'USD', amount: 500.5 } }),
      performanceRow({ equipmentId: 'd', classification: 'SATURATED', utilizationRate: 60 }),
      performanceRow({ equipmentId: 'e', classification: 'SATURATED', utilizationRate: 80 }),
    ]));

    expect(store.underusedInvestment()).toEqual([
      { currency: 'PEN', amount: 300 }, { currency: 'USD', amount: 1500.5 },
    ]);
    expect(store.saturatedMachines().map(m => m.equipmentId)).toEqual(['e', 'd']);
  });

  it('lists only machines with maintenance activity, the most expensive first', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === url('gym-1')).flush(performanceResource([
      performanceRow({ equipmentId: 'idle', maintenanceCost: 0, sparePartUnits: 0, ticketsOpened: 0, openTickets: 0 }),
      performanceRow({ equipmentId: 'cheap', maintenanceCost: 20 }),
      performanceRow({ equipmentId: 'pricey', maintenanceCost: 300 }),
    ]));

    expect(store.maintenanceByMachine().map(m => m.equipmentId)).toEqual(['pricey', 'cheap']);
  });

  it('shows an error state and no stale figures when the request fails', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === url('gym-1')).flush({ message: 'boom' }, { status: 500, statusText: 'Error' });

    expect(store.error()).toBe(true);
    expect(store.report()).toBeNull();
    expect(store.loading()).toBe(false);
  });

  it('cancels the request a newer period replaced', () => {
    store.load('gym-1');
    store.setPeriod('quarter');
    store.load('gym-1');

    const requests = http.match(r => r.url === url('gym-1'));
    expect(requests.length).toBe(2);
    expect(requests[0].cancelled).toBe(true);
    requests[1].flush(performanceResource([performanceRow()]));
    expect(store.report()?.gymId).toBe('gym-1');
  });

  it('forgets everything on reset', () => {
    store.load('gym-1');
    http.expectOne(r => r.url === url('gym-1')).flush(performanceResource([performanceRow()]));
    store.setPeriod('year');

    store.reset();

    expect(store.report()).toBeNull();
    expect(store.selectedPeriod()).toBe('month');
  });

  it('never adds amounts of different currencies together', () => {
    expect(sumPerCurrency([{ currency: 'USD', amount: 1 }, null, { currency: 'USD', amount: 2.005 }]))
      .toEqual([{ currency: 'USD', amount: 3.01 }]);
  });
});

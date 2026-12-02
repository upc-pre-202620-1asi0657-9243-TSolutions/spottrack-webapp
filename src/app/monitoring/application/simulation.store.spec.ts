import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SimulationStore } from './simulation.store';
import { SimulationApi } from '../infrastructure/simulation-api';
import { environment } from '../../../environments/environment';

describe('SimulationApi', () => {
  let api: SimulationApi;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/monitoring/simulation/gyms/gym-1`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SimulationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('reads the gym simulation status', () => {
    let result: unknown;
    api.getGymSimulation('gym-1').subscribe(r => (result = r));
    const req = http.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush({ gymId: 'gym-1', enabled: false, sensorCount: 3 });
    expect(result).toEqual({ gymId: 'gym-1', enabled: false, sensorCount: 3 });
  });

  it('turns simulated traffic on with a PUT of { enabled }', () => {
    api.setGymSimulation('gym-1', true).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ enabled: true });
    req.flush({ gymId: 'gym-1', enabled: true, sensorCount: 3 });
  });
});

describe('SimulationStore', () => {
  let store: SimulationStore;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/monitoring/simulation/gyms/gym-1`;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(SimulationStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts disabled with no sensors until loaded', () => {
    expect(store.enabled()).toBe(false);
    expect(store.sensorCount()).toBe(0);
    expect(store.status()).toBeNull();
  });

  it('loads the status and exposes enabled and sensorCount', () => {
    store.load('gym-1');
    expect(store.loading()).toBe(true);
    http.expectOne(url).flush({ gymId: 'gym-1', enabled: true, sensorCount: 4 });

    expect(store.loading()).toBe(false);
    expect(store.enabled()).toBe(true);
    expect(store.sensorCount()).toBe(4);
    expect(store.error()).toBeNull();
  });

  it('reports the backend message when loading fails', () => {
    store.load('gym-1');
    http.expectOne(url).flush({ message: 'Access denied' }, { status: 403, statusText: 'Forbidden' });

    expect(store.loading()).toBe(false);
    expect(store.error()).toBe('Access denied');
    expect(store.status()).toBeNull();
  });

  it('saves the new state from the response', () => {
    store.load('gym-1');
    http.expectOne(url).flush({ gymId: 'gym-1', enabled: false, sensorCount: 2 });

    store.setEnabled('gym-1', true);
    expect(store.saving()).toBe(true);
    http.expectOne(r => r.url === url && r.method === 'PUT').flush({ gymId: 'gym-1', enabled: true, sensorCount: 2 });

    expect(store.saving()).toBe(false);
    expect(store.enabled()).toBe(true);
  });

  it('keeps the last state and calls back when saving fails', () => {
    store.load('gym-1');
    http.expectOne(url).flush({ gymId: 'gym-1', enabled: false, sensorCount: 2 });
    let failed = false;

    store.setEnabled('gym-1', true, () => (failed = true));
    http.expectOne(r => r.url === url && r.method === 'PUT').flush(null, { status: 500, statusText: 'Server Error' });

    expect(failed).toBe(true);
    expect(store.saving()).toBe(false);
    expect(store.enabled()).toBe(false);
    expect(store.error()).toBe('');
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslateModule } from '@ngx-translate/core';
import { alertKindOf, AlertsService, describeAlertMessage } from './alerts.service';
import { environment } from '../../../environments/environment';

describe('AlertsService backend alerts', () => {
  const base = { equipmentId: 'eq-1', isResolved: false, createdAt: '2026-12-01T10:00:00Z' };

  function load(alerts: unknown[]): AlertsService {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(AlertsService);
    TestBed.inject(HttpTestingController).expectOne(`${environment.apiBase}/alerts`).flush(alerts);
    return service;
  }

  it('maps maintenance and anomaly alerts exactly as before, with or without a source', () => {
    const service = load([
      { ...base, id: 1, severity: 'WARNING', message: 'threshold', source: 'MAINTENANCE' },
      { ...base, id: 2, severity: 'CRITICAL', message: 'anomaly', source: 'ANOMALY' },
      { ...base, id: 3, severity: 'WARNING', message: 'legacy' },
    ]);
    const [maintenance, anomaly, legacy] = service.alerts();

    expect(maintenance.titleKey).toBe('alerts.backend.maintenanceThreshold.title');
    expect(maintenance.icon).toBe('build');
    expect(maintenance.targetRoute).toBe('/maintenance');
    expect(maintenance.targetQuery).toEqual({ equipment: 'eq-1' });
    expect(anomaly.titleKey).toBe('alerts.backend.anomalyReported.title');
    expect(anomaly.icon).toBe('report_problem');
    expect(legacy.titleKey).toBe('alerts.backend.maintenanceThreshold.title');
    expect(legacy.titleParams).toBeUndefined();
  });

  it('shows an inventory alert with the part and branch in the title and routes to the inventory', () => {
    const service = load([
      { ...base, id: 9, severity: 'WARNING', source: 'INVENTORY',
        message: 'Low stock of "Treadmill belt" at "Sede Central": 3 unit(s) left, minimum level 3.' },
    ]);
    const [alert] = service.alerts();

    expect(alert.titleKey).toBe('alerts.backend.lowStock.title');
    expect(alert.titleParams).toEqual({ part: 'Treadmill belt', branch: 'Sede Central' });
    expect(alert.icon).toBe('inventory_2');
    expect(alert.targetRoute).toBe('/maintenance/spare-parts');
    expect(alert.targetQuery).toBeUndefined();
    expect(alert.severity).toBe('WARNING');
    expect(alert.description).toContain('3 unit(s) left');
  });

  it('falls back to a generic title when the inventory message cannot be read', () => {
    const service = load([{ ...base, id: 10, severity: 'WARNING', source: 'INVENTORY', message: 'something else' }]);

    expect(service.alerts()[0].titleKey).toBe('alerts.backend.lowStock.titleGeneric');
    expect(service.alerts()[0].titleParams).toBeUndefined();
  });
});

describe('AlertsService alert kinds and texts', () => {
  const base = { equipmentId: 'eq-1', isResolved: false, createdAt: '2026-12-01T10:00:00Z' };
  let http: HttpTestingController;

  function load(alerts: unknown[]): AlertsService {
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(AlertsService);
    http = TestBed.inject(HttpTestingController);
    http.expectOne(`${environment.apiBase}/alerts`).flush(alerts);
    return service;
  }

  it('titles a disconnected sensor as a sensor alert, not a maintenance threshold', () => {
    const service = load([
      { ...base, id: 26, severity: 'WARNING', source: 'SENSOR', message: 'IoT motion sensor disconnected from the network.' },
      { ...base, id: 27, severity: 'WARNING', message: 'IoT motion sensor disconnected from the network.' },
    ]);
    for (const alert of service.alerts()) {
      expect(alert.titleKey).toBe('alerts.backend.sensorDisconnected.title');
      expect(alert.descriptionKey).toBe('alerts.backend.sensorDisconnected.message');
      expect(alert.icon).toBe('sensors_off');
      expect(alert.targetRoute).toBe('/iot');
    }
  });

  it('translates known backend texts and keeps their values', () => {
    expect(describeAlertMessage('Anomaly reported: Ruido metálico')).toEqual({
      key: 'alerts.backend.anomalyReported.message', params: { description: 'Ruido metálico' },
    });
    expect(describeAlertMessage('Low stock of "Belt" at "Sede": 3 unit(s) left, minimum level 5.')).toEqual({
      key: 'alerts.backend.lowStock.message', params: { part: 'Belt', branch: 'Sede', units: '3', minimum: '5' },
    });
    expect(describeAlertMessage('Something new')).toBeNull();
  });

  it('tells legacy alerts apart by their text', () => {
    expect(alertKindOf({ severity: 'CRITICAL', message: 'Anomaly reported: x' })).toBe('ANOMALY');
    expect(alertKindOf({ severity: 'WARNING', message: 'Low stock of "a" at "b": 1 unit(s) left, minimum level 2.' })).toBe('INVENTORY');
    expect(alertKindOf({ severity: 'WARNING', message: 'Equipment maintenance threshold reached: preventive maintenance required.' })).toBe('MAINTENANCE');
  });

  it('starts from the read state saved in the backend', () => {
    const service = load([{ ...base, id: 5, severity: 'WARNING', source: 'SENSOR', message: 'x', read: true }]);
    expect(service.alerts()[0].read).toBe(true);
  });

  it('saves read, unread and mark-all in the backend', () => {
    const service = load([
      { ...base, id: 5, severity: 'WARNING', source: 'SENSOR', message: 'x' },
      { ...base, id: 6, severity: 'WARNING', source: 'SENSOR', message: 'y' },
    ]);
    service.markRead('BE-5');
    http.expectOne(r => r.method === 'PATCH' && r.url === `${environment.apiBase}/alerts/5/read`).flush({});
    service.markUnread('BE-5');
    http.expectOne(r => r.method === 'DELETE' && r.url === `${environment.apiBase}/alerts/5/read`).flush({});
    service.markReadForRole('admin');
    http.expectOne(r => r.method === 'PATCH' && r.url === `${environment.apiBase}/alerts/read`).flush(null);
    expect(service.alerts().every(a => a.read)).toBe(true);
    http.verify();
  });

  it('keeps the local read state when an older backend has no read endpoint', () => {
    const service = load([{ ...base, id: 5, severity: 'WARNING', source: 'SENSOR', message: 'x' }]);
    service.markRead('BE-5');
    http.expectOne(`${environment.apiBase}/alerts/5/read`).flush({}, { status: 404, statusText: 'Not Found' });
    expect(service.alerts()[0].read).toBe(true);
  });
});

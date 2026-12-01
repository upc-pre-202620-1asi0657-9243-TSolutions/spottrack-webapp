import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslateModule } from '@ngx-translate/core';
import { AlertsService } from './alerts.service';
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

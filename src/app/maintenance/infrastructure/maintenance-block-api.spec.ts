import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MaintenanceBlockApi } from './maintenance-block-api';
import { BlockStatus } from '../domain/model/maintenance-block.entity';
import { environment } from '../../../environments/environment';

describe('MaintenanceBlockApi', () => {
  let api: MaintenanceBlockApi;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/blocks`;
  const resource = {
    blockId: 'b-1', equipmentId: 'eq-1', start: '2026-12-03T11:00:00', end: '2026-12-03T12:00:00',
    timeZone: 'America/Lima', reason: null, status: 'SCHEDULED', causedUnavailability: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(MaintenanceBlockApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('schedules with POST /maintenance/blocks and maps blockId to id', () => {
    let id = '', reason = 'x', status: BlockStatus | undefined;
    api.schedule('eq-1', { start: '2026-12-03T11:00:00', end: '2026-12-03T12:00:00' }, 'Cable').subscribe(b => {
      id = b.id; reason = b.reason; status = b.status;
    });

    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      equipmentId: 'eq-1', start: '2026-12-03T11:00:00', end: '2026-12-03T12:00:00', reason: 'Cable',
    });
    req.flush(resource);

    expect(id).toBe('b-1');
    expect(reason).toBe('');
    expect(status).toBe(BlockStatus.SCHEDULED);
  });

  it('lists with GET /maintenance/blocks?equipmentId= and optional dates', () => {
    let count = 0;
    api.list('eq-1', '2026-12-03', '2026-12-04').subscribe(l => (count = l.length));

    const req = http.expectOne(r => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('equipmentId')).toBe('eq-1');
    expect(req.request.params.get('from')).toBe('2026-12-03');
    expect(req.request.params.get('to')).toBe('2026-12-04');
    req.flush([resource]);

    expect(count).toBe(1);
  });

  it('omits the dates when none are given', () => {
    api.list('eq-1').subscribe();

    const req = http.expectOne(r => r.url === url);
    expect(req.request.params.has('from')).toBe(false);
    expect(req.request.params.has('to')).toBe(false);
    req.flush([]);
  });

  it('cancels with PATCH /maintenance/blocks/{id}/cancel', () => {
    let status: BlockStatus | undefined;
    api.cancel('b-1').subscribe(b => (status = b.status));

    const req = http.expectOne(`${url}/b-1/cancel`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ ...resource, status: 'CANCELLED' });

    expect(status).toBe(BlockStatus.CANCELLED);
  });
});

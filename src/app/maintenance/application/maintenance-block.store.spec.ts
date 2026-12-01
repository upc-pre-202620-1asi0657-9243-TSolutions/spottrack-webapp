import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MaintenanceBlockStore } from './maintenance-block.store';
import { environment } from '../../../environments/environment';

describe('MaintenanceBlockStore', () => {
  let store: MaintenanceBlockStore;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/blocks`;
  const interval = { start: '2026-12-03T19:00:00', end: '2026-12-03T20:00:00' };

  const block = (id: string, start: string, status = 'SCHEDULED') => ({
    blockId: id, equipmentId: 'eq-1', start, end: start, timeZone: 'America/Lima', reason: 'r', status, causedUnavailability: false,
  });

  const peakBody = {
    code: 'MAINTENANCE_BLOCK_PEAK_HOURS', message: 'peak', warning: 'busy', demandSource: 'HISTORY', timeZone: 'America/Lima',
    peakSlots: [{ dayOfWeek: 'THURSDAY', hour: 19 }],
    alternatives: [
      { start: '2026-12-03T06:00:00', end: '2026-12-03T07:00:00' },
      { start: '2026-12-03T06:30:00', end: '2026-12-03T07:30:00' },
    ],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(MaintenanceBlockStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('adds a created block to the list and reports it', () => {
    store.schedule('eq-1', interval, 'r');
    expect(store.saving()).toBe(true);

    http.expectOne(url).flush(block('b-1', '2026-12-03T06:00:00'));

    expect(store.saving()).toBe(false);
    expect(store.created()?.id).toBe('b-1');
    expect(store.blocks().map(b => b.id)).toEqual(['b-1']);
    expect(store.rejection()).toBeNull();
  });

  it('keeps the peak slots, source and alternatives of a 422, without raising an error', () => {
    store.schedule('eq-1', interval, 'r');

    http.expectOne(url).flush(peakBody, { status: 422, statusText: 'Unprocessable Entity' });

    expect(store.error()).toBeNull();
    expect(store.rejection()?.demandSource).toBe('HISTORY');
    expect(store.rejection()?.peakSlots).toEqual([{ dayOfWeek: 'THURSDAY', hour: 19 }]);
    expect(store.rejection()?.alternatives.length).toBe(2);
    expect(store.saving()).toBe(false);
  });

  it('applying an alternative schedules it for the same machine and reason and clears the rejection', () => {
    store.schedule('eq-1', interval, 'Cambio de cable');
    http.expectOne(url).flush(peakBody, { status: 422, statusText: 'Unprocessable Entity' });

    store.applyAlternative(store.rejection()!.alternatives[1]);

    const req = http.expectOne(url);
    expect(req.request.body).toEqual({
      equipmentId: 'eq-1', start: '2026-12-03T06:30:00', end: '2026-12-03T07:30:00', reason: 'Cambio de cable',
    });
    expect(store.rejection()).toBeNull();
    req.flush(block('b-2', '2026-12-03T06:30:00'));
    expect(store.created()?.id).toBe('b-2');
  });

  it('shows the backend message for any other failure (overlap, validation)', () => {
    store.schedule('eq-1', interval, '');

    http.expectOne(url).flush({ code: 'MAINTENANCEBLOCK_CONFLICT', message: 'Overlaps another block' }, { status: 409, statusText: 'Conflict' });

    expect(store.error()).toBe('Overlaps another block');
    expect(store.rejection()).toBeNull();
  });

  it('a 422 with another code is an error, not a peak rejection', () => {
    store.schedule('eq-1', interval, '');

    http.expectOne(url).flush({ code: 'BUSINESS_RULE_VIOLATION', message: 'Equipment decommissioned' }, { status: 422, statusText: 'Unprocessable Entity' });

    expect(store.error()).toBe('Equipment decommissioned');
    expect(store.rejection()).toBeNull();
  });

  it('cancelling replaces the block with the answer', () => {
    store.load('eq-1');
    http.expectOne(r => r.url === url).flush([block('b-1', '2026-12-03T06:00:00')]);

    store.cancel(store.blocks()[0]);
    http.expectOne(`${url}/b-1/cancel`).flush(block('b-1', '2026-12-03T06:00:00', 'CANCELLED'));

    expect(store.blocks()[0].status).toBe('CANCELLED');
  });

  it('a refused cancel (already ended) shows the error and reloads the list', () => {
    store.load('eq-1');
    http.expectOne(r => r.url === url).flush([block('b-1', '2026-12-03T06:00:00')]);

    store.cancel(store.blocks()[0]);
    http.expectOne(`${url}/b-1/cancel`).flush({ code: 'MAINTENANCEBLOCK_CONFLICT', message: 'Already ended' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(r => r.url === url).flush([block('b-1', '2026-12-03T06:00:00', 'COMPLETED')]);

    expect(store.error()).toBe('Already ended');
    expect(store.blocks()[0].status).toBe('COMPLETED');
  });

  it('lists open blocks first, soonest first, then closed ones newest first', () => {
    store.load('eq-1');
    http.expectOne(r => r.url === url).flush([
      block('old', '2026-12-01T06:00:00', 'COMPLETED'),
      block('late', '2026-12-05T06:00:00'),
      block('older', '2026-11-30T06:00:00', 'CANCELLED'),
      block('soon', '2026-12-03T06:00:00', 'ACTIVE'),
    ]);

    expect(store.sortedBlocks().map(b => b.id)).toEqual(['soon', 'late', 'old', 'older']);
  });
});

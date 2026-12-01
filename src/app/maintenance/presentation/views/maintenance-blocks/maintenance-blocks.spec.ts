import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { MaintenanceBlocksComponent, toWallClock } from './maintenance-blocks';
import { EquipmentStore } from '../../../../gym/application/equipment.store';
import { environment } from '../../../../../environments/environment';

describe('toWallClock', () => {
  it('joins the date and time without a zone suffix', () => {
    expect(toWallClock('2026-12-03', '06:30')).toBe('2026-12-03T06:30:00');
  });
});

describe('MaintenanceBlocksComponent', () => {
  let fixture: ComponentFixture<MaintenanceBlocksComponent>;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/blocks`;
  const machine = { uuid: 'eq-1', name: 'Treadmill 1', status: 'AVAILABLE' };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MaintenanceBlocksComponent, TranslateModule.forRoot()],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: EquipmentStore, useValue: { equipment: signal([machine]) } },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceBlocksComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function fill(): void {
    const c = fixture.componentInstance;
    c.equipmentId.set('eq-1');
    c.date.set('2026-12-03');
    c.startTime.set('19:00');
    c.endTime.set('20:00');
    fixture.detectChanges();
    http.expectOne(r => r.url === url && r.method === 'GET').flush([]);
  }

  it('does not call the backend until the form is valid', () => {
    fixture.componentInstance.submit();

    http.expectNone(url);
    expect(fixture.componentInstance.touched()).toBe(true);
  });

  it('shows the warning and the alternatives of a peak-hours 422 and applies the chosen one', () => {
    fill();
    fixture.componentInstance.submit();
    http.expectOne(r => r.url === url && r.method === 'POST').flush({
      code: 'MAINTENANCE_BLOCK_PEAK_HOURS', message: 'peak', warning: 'busy', demandSource: 'FALLBACK', timeZone: 'America/Lima',
      peakSlots: [{ dayOfWeek: 'THURSDAY', hour: 19 }],
      alternatives: [{ start: '2026-12-03T06:00:00', end: '2026-12-03T07:00:00' }, { start: '2026-12-03T06:30:00', end: '2026-12-03T07:30:00' }],
    }, { status: 422, statusText: 'Unprocessable Entity' });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.mb-notice--danger')).not.toBeNull();
    expect(el.textContent).toContain('19:00');
    const chips = el.querySelectorAll<HTMLButtonElement>('.mb-chip');
    expect(chips.length).toBe(2);

    chips[1].click();
    const req = http.expectOne(r => r.url === url && r.method === 'POST');
    expect(req.request.body.start).toBe('2026-12-03T06:30:00');
    req.flush({ blockId: 'b-1', equipmentId: 'eq-1', start: '2026-12-03T06:30:00', end: '2026-12-03T07:30:00', timeZone: 'America/Lima', reason: '', status: 'SCHEDULED', causedUnavailability: false });
    fixture.detectChanges();

    expect(el.querySelector('.mb-notice--success')).not.toBeNull();
    expect(el.querySelector('.mb-notice--danger')).toBeNull();
  });

  it('lists the machine blocks and cancels an open one', () => {
    const c = fixture.componentInstance;
    c.equipmentId.set('eq-1');
    fixture.detectChanges();
    http.expectOne(r => r.url === url && r.method === 'GET').flush([
      { blockId: 'b-1', equipmentId: 'eq-1', start: '2026-12-03T11:00:00', end: '2026-12-03T12:00:00', timeZone: 'America/Lima', reason: 'Cable', status: 'SCHEDULED', causedUnavailability: false },
      { blockId: 'b-0', equipmentId: 'eq-1', start: '2026-12-02T11:00:00', end: '2026-12-02T12:00:00', timeZone: 'America/Lima', reason: '', status: 'COMPLETED', causedUnavailability: true },
    ]);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.mb-item').length).toBe(2);
    const cancelButtons = el.querySelectorAll<HTMLButtonElement>('.mb-link');
    expect(cancelButtons.length).toBe(1);

    cancelButtons[0].click();
    const req = http.expectOne(`${url}/b-1/cancel`);
    expect(req.request.method).toBe('PATCH');
    req.flush({ blockId: 'b-1', equipmentId: 'eq-1', start: '2026-12-03T11:00:00', end: '2026-12-03T12:00:00', timeZone: 'America/Lima', reason: 'Cable', status: 'CANCELLED', causedUnavailability: false });
    fixture.detectChanges();

    expect(el.querySelectorAll('.mb-link').length).toBe(0);
  });
});

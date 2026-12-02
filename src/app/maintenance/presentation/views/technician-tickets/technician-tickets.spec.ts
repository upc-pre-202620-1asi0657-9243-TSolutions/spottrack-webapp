import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { TechnicianTicketsComponent } from './technician-tickets';
import { MaintenanceApi } from '../../../infrastructure/maintenance-api';
import {
  MaintenanceTicket, TicketPriority, TicketStatus, TicketType,
} from '../../../domain/model/maintenance-ticket.entity';
import { environment } from '../../../../../environments/environment';

describe('TechnicianTicketsComponent spare parts', () => {
  let fixture: ComponentFixture<TechnicianTicketsComponent>;
  let http: HttpTestingController;
  const base = `${environment.apiBase}/maintenance/tickets`;

  const ticket = (id: string, status: TicketStatus) => new MaintenanceTicket({
    id, maintenanceId: 'm-' + id, equipmentId: 'eq-1', status, priority: TicketPriority.MEDIUM,
    type: TicketType.CORRECTIVE, createdAt: '2026-12-01T10:00:00Z', description: 'Belt slips', assignee: 'tech', completedBy: '',
  });
  const open = ticket('t-open', TicketStatus.OPEN);
  const inProgress = ticket('t-prog', TicketStatus.IN_PROGRESS);

  const part = { sparePartId: 'p-1', branchId: 'br-1', name: 'Belt', quantityOnHand: 5, minimumLevel: 2, lowStock: false };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [TechnicianTicketsComponent, TranslateModule.forRoot()],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: MaintenanceApi, useValue: { getAssignedTickets: () => of([open, inProgress]) } },
      ],
    });
    fixture = TestBed.createComponent(TechnicianTicketsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function openInProgress(): void {
    fixture.componentInstance.openCompleteDialog(inProgress);
    http.expectOne(`${base}/t-prog/spare-parts`).flush([part]);
    http.expectOne(`${base}/t-prog/spare-part-usages`).flush([]);
    fixture.detectChanges();
  }

  it('does not ask for parts while the ticket has not been started', () => {
    fixture.componentInstance.openCompleteDialog(open);
    fixture.detectChanges();

    http.expectNone(r => r.url.includes('spare-part'));
    expect(fixture.componentInstance.availableParts()).toEqual([]);
  });

  it('loads the pickable parts and the usages of an in-progress ticket', () => {
    openInProgress();

    expect(fixture.componentInstance.availableParts().map(p => p.name)).toEqual(['Belt']);
    expect(fixture.componentInstance.usedParts()).toEqual([]);
  });

  it('registers a usage with the chosen part and quantity and reloads the lists', () => {
    openInProgress();
    const c = fixture.componentInstance;
    c.partChoice.set('p-1');
    c.partQuantity.set(2);
    c.registerPart();

    const req = http.expectOne(r => r.url === `${base}/t-prog/spare-part-usages` && r.method === 'POST');
    expect(req.request.body).toEqual({ sparePartId: 'p-1', quantity: 2 });
    req.flush({
      movementId: 'mv-1', sparePartId: 'p-1', type: 'USAGE', quantity: -2, quantityAfter: 3, ticketId: 't-prog',
      performedByUserId: 7, reason: null, occurredAt: '2026-12-01T10:05:00Z',
    }, { status: 201, statusText: 'Created' });

    http.expectOne(`${base}/t-prog/spare-parts`).flush([{ ...part, quantityOnHand: 3 }]);
    http.expectOne(r => r.url === `${base}/t-prog/spare-part-usages` && r.method === 'GET').flush([]);
    expect(c.partBusy()).toBe(false);
    expect(c.partError()).toBeNull();
  });

  it('asks for a part before calling the backend', () => {
    openInProgress();
    fixture.componentInstance.registerPart();

    http.expectNone(r => r.method === 'POST');
    expect(fixture.componentInstance.partError()).toBe('technicianPortal.parts.errors.pickPart');
  });

  it('reports lack of stock on a 409 and refreshes the available quantities', () => {
    openInProgress();
    const c = fixture.componentInstance;
    c.partChoice.set('p-1');
    c.partQuantity.set(9);
    c.registerPart();

    http.expectOne(r => r.method === 'POST').flush({ code: 'INSUFFICIENT_STOCK', message: 'no stock' }, { status: 409, statusText: 'Conflict' });
    http.expectOne(`${base}/t-prog/spare-parts`).flush([part]);
    http.expectOne(r => r.url === `${base}/t-prog/spare-part-usages` && r.method === 'GET').flush([]);

    expect(c.partError()).toBe('technicianPortal.parts.errors.noStock');
    expect(c.partBusy()).toBe(false);
  });
});

describe('TechnicianTicketsComponent ticket card', () => {
  it('shows the machine name, branch and translated priority instead of raw ids and enums', async () => {
    const named = new MaintenanceTicket({
      id: 't-1', maintenanceId: 'm-1', equipmentId: '738cfb76-0000-0000-0000-000000000000', status: TicketStatus.OPEN,
      priority: TicketPriority.HIGH, type: TicketType.PREVENTIVE, createdAt: '2026-12-01T10:00:00Z',
      description: 'Belt slips', assignee: 'tech', completedBy: '', equipmentName: 'Cinta de Correr', branchName: 'Miraflores',
    });
    TestBed.configureTestingModule({
      imports: [TechnicianTicketsComponent, TranslateModule.forRoot()],
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: MaintenanceApi, useValue: { getAssignedTickets: () => of([named]) } },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { maintenance: { priority: { HIGH: 'High' }, type: { PREVENTIVE: 'Preventive' } } });
    translate.use('en');
    const fixture = TestBed.createComponent(TechnicianTicketsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Cinta de Correr');
    expect(text).toContain('Miraflores');
    expect(text).toContain('High');
    expect(text).toContain('Preventive');
    expect(text).not.toContain('738cfb76');
    expect(text).not.toContain('PREVENTIVE');
  });
});

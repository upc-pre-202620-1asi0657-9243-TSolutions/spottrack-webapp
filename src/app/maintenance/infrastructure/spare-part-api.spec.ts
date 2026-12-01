import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SparePartApi } from './spare-part-api';
import { MovementType } from '../domain/model/spare-part.entity';
import { environment } from '../../../environments/environment';

describe('SparePartApi', () => {
  let api: SparePartApi;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/spare-parts`;
  const tickets = `${environment.apiBase}/maintenance/tickets`;
  const resource = { sparePartId: 'sp-1', branchId: 'br-1', name: 'Belt', quantityOnHand: 3, minimumLevel: 3, lowStock: true };
  const movement = {
    movementId: 'm-1', sparePartId: 'sp-1', type: 'USAGE', quantity: -1, quantityAfter: 2,
    ticketId: 't-1', performedByUserId: 7, reason: null, occurredAt: '2026-12-01T10:00:00Z',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SparePartApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a branch with GET /spare-parts?branchId= and maps sparePartId to id', () => {
    let first: { id: string; lowStock: boolean } | undefined;
    api.listByBranch('br-1').subscribe(l => (first = l[0]));

    const req = http.expectOne(r => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('branchId')).toBe('br-1');
    req.flush([resource]);

    expect(first?.id).toBe('sp-1');
    expect(first?.lowStock).toBe(true);
  });

  it('creates with POST /spare-parts', () => {
    api.create('br-1', 'Belt', 5, 2).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ branchId: 'br-1', name: 'Belt', initialQuantity: 5, minimumLevel: 2 });
    req.flush(resource);
  });

  it('restocks, adjusts and changes the minimum on the part sub-resources', () => {
    api.restock('sp-1', 4).subscribe();
    let req = http.expectOne(`${url}/sp-1/restock`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ quantity: 4 });
    req.flush(resource);

    api.adjust('sp-1', -2, 'Miscount').subscribe();
    req = http.expectOne(`${url}/sp-1/adjustments`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ delta: -2, reason: 'Miscount' });
    req.flush(resource);

    api.changeMinimumLevel('sp-1', 6).subscribe();
    req = http.expectOne(`${url}/sp-1/minimum-level`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ minimumLevel: 6 });
    req.flush(resource);
  });

  it('reads the movements of a part', () => {
    let type: MovementType | undefined, quantity = 0;
    api.movements('sp-1').subscribe(l => { type = l[0].type; quantity = l[0].quantity; });
    http.expectOne(`${url}/sp-1/movements`).flush([movement]);
    expect(type).toBe(MovementType.USAGE);
    expect(quantity).toBe(-1);
  });

  it('registers a usage on the ticket and lists the ticket parts and usages', () => {
    api.registerUsage('t-1', 'sp-1', 2).subscribe();
    let req = http.expectOne(`${tickets}/t-1/spare-part-usages`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ sparePartId: 'sp-1', quantity: 2 });
    req.flush(movement);

    api.availableForTicket('t-1').subscribe();
    http.expectOne(`${tickets}/t-1/spare-parts`).flush([resource]);

    api.usagesOfTicket('t-1').subscribe();
    req = http.expectOne(`${tickets}/t-1/spare-part-usages`);
    expect(req.request.method).toBe('GET');
    req.flush([movement]);
  });
});

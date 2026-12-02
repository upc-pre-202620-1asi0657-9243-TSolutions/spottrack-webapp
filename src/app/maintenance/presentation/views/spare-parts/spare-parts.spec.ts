import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { SparePartsComponent } from './spare-parts';
import { BranchStore } from '../../../../gym/application/branch.store';
import { AdminGymStore } from '../../../../gym/application/admin-gym.store';
import { environment } from '../../../../../environments/environment';

describe('SparePartsComponent', () => {
  let fixture: ComponentFixture<SparePartsComponent>;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/spare-parts`;

  const res = (id: string, name: string, quantityOnHand: number, minimumLevel: number) => ({
    sparePartId: id, branchId: 'br-1', name, quantityOnHand, minimumLevel, lowStock: quantityOnHand <= minimumLevel,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SparePartsComponent, TranslateModule.forRoot()],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: BranchStore, useValue: { branches: signal([{ branchId: 'br-1', name: 'Miraflores' }, { branchId: 'br-2', name: 'Surco' }]), load: () => undefined } },
        { provide: AdminGymStore, useValue: { primaryGym: signal(null) } },
      ],
    });
    fixture = TestBed.createComponent(SparePartsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function loadParts(): void {
    http.expectOne(r => r.url === url && r.method === 'GET' && r.params.get('branchId') === 'br-1')
      .flush([res('a', 'Belt', 2, 3), res('b', 'Grip', 10, 2)]);
    fixture.detectChanges();
  }

  it('loads the inventory of the first branch and flags the low-stock part', () => {
    loadParts();

    const el: HTMLElement = fixture.nativeElement;
    expect(fixture.componentInstance.branchId()).toBe('br-1');
    expect(fixture.componentInstance.store.lowStockCount()).toBe(1);
    expect(el.textContent).toContain('Belt');
    expect(el.textContent).toContain('Grip');
  });

  it('does not call the backend to create a part with an empty name', () => {
    loadParts();
    fixture.componentInstance.newName.set('   ');
    fixture.componentInstance.create();

    http.expectNone(r => r.method === 'POST');
    expect(fixture.componentInstance.createTouched()).toBe(true);
  });

  it('says why an empty or negative stock blocks the new part instead of doing nothing', () => {
    loadParts();
    const c = fixture.componentInstance;
    c.newName.set('Belt');
    c.newStock.set(null as unknown as number);
    c.create();
    fixture.detectChanges();

    http.expectNone(r => r.method === 'POST');
    const alert = (fixture.nativeElement as HTMLElement).querySelector('.sp-form-error');
    expect(alert?.textContent).toContain('maintenance.spareParts.errors.stockInvalid');

    c.newStock.set(-4);
    expect(c.createErrorKey()).toBe('maintenance.spareParts.errors.stockInvalid');
    c.newStock.set(2);
    c.newMinimum.set(-1);
    expect(c.createErrorKey()).toBe('maintenance.spareParts.errors.minimumInvalid');
  });

  it('creates a part in the selected branch and resets the form', () => {
    loadParts();
    const c = fixture.componentInstance;
    c.newName.set('  Cable  ');
    c.newStock.set(4);
    c.newMinimum.set(1);
    c.create();

    const req = http.expectOne(r => r.url === url && r.method === 'POST');
    expect(req.request.body).toEqual({ branchId: 'br-1', name: 'Cable', initialQuantity: 4, minimumLevel: 1 });
    req.flush(res('c', 'Cable', 4, 1));

    expect(c.store.parts().map(p => p.name)).toContain('Cable');
    expect(c.newName()).toBe('');
  });

  it('requires a reason and a result that is not negative to adjust the stock', () => {
    loadParts();
    const c = fixture.componentInstance;
    const belt = c.store.parts().find(p => p.name === 'Belt')!;

    c.openAction(belt, 'adjust');
    c.amount.set(-1);
    expect(c.actionValid()).toBe(false);
    c.reason.set('Counted wrong');
    expect(c.actionValid()).toBe(true);
    c.amount.set(-3);
    expect(c.actionValid()).toBe(false);

    c.amount.set(-1);
    c.confirmAction();
    const req = http.expectOne(`${url}/a/adjustments`);
    expect(req.request.body).toEqual({ delta: -1, reason: 'Counted wrong' });
    req.flush(res('a', 'Belt', 1, 3));
    expect(c.target()).toBeNull();
  });

  it('restocks with a positive whole quantity only', () => {
    loadParts();
    const c = fixture.componentInstance;
    const belt = c.store.parts().find(p => p.name === 'Belt')!;

    c.openAction(belt, 'restock');
    c.amount.set(0);
    c.confirmAction();
    http.expectNone(r => r.method === 'POST');

    c.amount.set(5);
    c.confirmAction();
    const req = http.expectOne(`${url}/a/restock`);
    expect(req.request.body).toEqual({ quantity: 5 });
    req.flush(res('a', 'Belt', 7, 3));
    expect(c.store.parts().find(p => p.id === 'a')!.lowStock).toBe(false);
  });

  it('reloads the list when another branch is chosen', () => {
    loadParts();
    fixture.componentInstance.selectBranch('br-2');
    fixture.detectChanges();

    http.expectOne(r => r.url === url && r.method === 'GET' && r.params.get('branchId') === 'br-2').flush([]);
    expect(fixture.componentInstance.store.parts()).toEqual([]);
  });
});

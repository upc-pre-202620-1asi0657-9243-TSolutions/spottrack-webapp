import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SparePartStore } from './spare-part.store';
import { environment } from '../../../environments/environment';

describe('SparePartStore', () => {
  let store: SparePartStore;
  let http: HttpTestingController;
  const url = `${environment.apiBase}/maintenance/spare-parts`;

  const res = (id: string, name: string, quantityOnHand: number, minimumLevel: number) => ({
    sparePartId: id, branchId: 'br-1', name, quantityOnHand, minimumLevel, lowStock: quantityOnHand <= minimumLevel,
  });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(SparePartStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function loadThree(): void {
    store.load('br-1');
    http.expectOne(r => r.url === url).flush([res('a', 'Zeta', 10, 2), res('b', 'Belt', 3, 3), res('c', 'Alpha', 0, 1)]);
  }

  it('lists low-stock parts first, emptiest first, then the rest by name', () => {
    loadThree();
    expect(store.sortedParts().map(p => p.name)).toEqual(['Alpha', 'Belt', 'Zeta']);
    expect(store.lowStockCount()).toBe(2);
  });

  it('keeps the list and reports the backend message when a load fails', () => {
    store.load('br-1');
    http.expectOne(r => r.url === url).flush({ code: 'FORBIDDEN', message: 'Access denied to Maintenance' }, { status: 403, statusText: 'Forbidden' });

    expect(store.parts()).toEqual([]);
    expect(store.error()).toBe('Access denied to Maintenance');
    expect(store.loading()).toBe(false);
  });

  it('replaces the part with the restocked one and clears the low-stock flag', () => {
    loadThree();
    const belt = store.parts().find(p => p.name === 'Belt')!;
    let finished = false;

    store.restock(belt, 5, () => (finished = true));
    expect(store.saving()).toBe(true);
    http.expectOne(`${url}/b/restock`).flush(res('b', 'Belt', 8, 3));

    expect(finished).toBe(true);
    expect(store.saving()).toBe(false);
    expect(store.parts().find(p => p.id === 'b')?.lowStock).toBe(false);
    expect(store.lowStockCount()).toBe(1);
  });

  it('keeps the stock untouched and shows the message when an adjustment is refused', () => {
    loadThree();
    const alpha = store.parts().find(p => p.name === 'Alpha')!;

    store.adjust(alpha, -1, 'Miscount');
    http.expectOne(`${url}/c/adjustments`).flush({ message: 'would leave negative stock' }, { status: 409, statusText: 'Conflict' });

    expect(store.error()).toBe('would leave negative stock');
    expect(store.parts().find(p => p.id === 'c')?.quantityOnHand).toBe(0);
    expect(store.saving()).toBe(false);
  });

  it('adds a created part and refreshes an open history after a change', () => {
    loadThree();
    store.create('br-1', 'Pedal', 4, 1);
    http.expectOne(url).flush(res('d', 'Pedal', 4, 1));
    expect(store.parts().length).toBe(4);

    const pedal = store.parts().find(p => p.id === 'd')!;
    store.openHistory(pedal);
    http.expectOne(`${url}/d/movements`).flush([]);
    store.changeMinimumLevel(pedal, 6);
    http.expectOne(`${url}/d/minimum-level`).flush(res('d', 'Pedal', 4, 6));
    http.expectOne(`${url}/d/movements`).flush([]);

    expect(store.parts().find(p => p.id === 'd')?.lowStock).toBe(true);
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EquipmentApi } from './equipment-api';
import { EquipmentStatus } from '../domain/model/equipment.entity';
import { environment } from '../../../environments/environment';

describe('EquipmentApi', () => {
  let api: EquipmentApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(EquipmentApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('relocates an equipment item via PATCH /equipments/{id}/relocate', () => {
    let updatedZoneId: string | undefined;

    api.relocateEquipment('eq-1', 'zone-dest').subscribe(eq => {
      updatedZoneId = eq.zoneId;
    });

    const req = httpMock.expectOne(`${environment.apiBase}/equipments/eq-1/relocate`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ zoneId: 'zone-dest' });
    req.flush({
      equipmentId: 'eq-1',
      equipmentName: 'Rowing Ergometer',
      status: EquipmentStatus.AVAILABLE,
      model: 'Concept2',
      manufacturerId: 'Concept2',
      zoneId: 'zone-dest',
      purchaseCurrency: 'USD',
      purchaseAmount: 1200,
    });

    expect(updatedZoneId).toBe('zone-dest');
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReservationApi } from './reservation-api';
import { MuscleGroup } from '../../gym/domain/model/equipment.entity';
import { environment } from '../../../environments/environment';

describe('ReservationApi', () => {
  let api: ReservationApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ReservationApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('requests alternatives filtered by muscleGroup query param', () => {
    let items: string[] = [];
    api.getAlternatives('req-42', MuscleGroup.CHEST).subscribe(res => {
      items = res.map(r => r.equipmentId);
    });

    const req = httpMock.expectOne(
      `${environment.apiBase}/reservation-requests/req-42/alternatives?muscleGroup=CHEST`,
    );
    expect(req.request.method).toBe('GET');
    req.flush([
      {
        equipmentId: 'eq-2',
        equipmentName: 'Incline Bench Press',
        model: 'Technogym',
        muscleGroup: MuscleGroup.CHEST,
        zoneId: 'zone-1',
      },
    ]);

    expect(items).toEqual(['eq-2']);
  });
});

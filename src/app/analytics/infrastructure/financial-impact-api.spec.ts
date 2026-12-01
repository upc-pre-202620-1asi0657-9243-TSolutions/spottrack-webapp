import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { FinancialImpactApi } from './financial-impact-api';
import { environment } from '../../../environments/environment';

describe('FinancialImpactApi', () => {
  let api: FinancialImpactApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(FinancialImpactApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches ROI thresholds from backend', () => {
    let threshold = 0;
    api.getRoiThresholds().subscribe(res => (threshold = res.lowDemandThresholdHours));

    const req = httpMock.expectOne(`${environment.apiBase}/roi-projections/thresholds`);
    expect(req.request.method).toBe('GET');
    req.flush({ lowDemandThresholdHours: 130 });

    expect(threshold).toBe(130);
  });

  it('requests a persisted ROI projection for an equipment item', () => {
    let payback: number | null = null;
    api.requestRoiProjection({
      equipmentId: 'eq-9',
      gymId: 'gym-1',
      machineCost: 5000,
      unmetDemand: 100,
      revenuePerUser: 25,
    }).subscribe(res => (payback = res.paybackMonths));

    const req = httpMock.expectOne(`${environment.apiBase}/roi-projections`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      equipmentId: 'eq-9',
      gymId: 'gym-1',
      machineCost: 5000,
      unmetDemand: 100,
      revenuePerUser: 25,
    });
    req.flush({
      id: 12,
      roiProjectionId: 12,
      requestedDowntimeCost: 5000,
      requestedEarnings: 2500,
      roiIndex: 50,
      demandStatus: 'NORMAL',
      equipmentId: 'eq-9',
      gymId: 'gym-1',
      estimatedCost: 5000,
      paybackMonths: 2,
      lowDemandThresholdHours: 130,
    });

    expect(payback).toBe(2);
  });

  it('evaluates low-demand slot against configurable threshold', () => {
    let status = '';
    api.detectLowDemandSlot(12, { timeSlot: '20:00 - 22:00', estimatedUsers: 4, usageHours: 45 })
      .subscribe(res => (status = res.demandStatus));

    const req = httpMock.expectOne(`${environment.apiBase}/roi-projections/12/detect-low-demand`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ timeSlot: '20:00 - 22:00', estimatedUsers: 4, usageHours: 45 });
    req.flush({
      id: 12,
      roiProjectionId: 12,
      requestedDowntimeCost: 5000,
      requestedEarnings: 2500,
      roiIndex: 50,
      demandStatus: 'LOW_DEMAND',
      equipmentId: 'eq-9',
      gymId: 'gym-1',
      estimatedCost: 5000,
      paybackMonths: 2,
      lowDemandThresholdHours: 130,
    });

    expect(status).toBe('LOW_DEMAND');
  });
});

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsageHeatmapApi } from './usage-heatmap-api';
import { environment } from '../../../environments/environment';

describe('UsageHeatmapApi', () => {
  let api: UsageHeatmapApi;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(UsageHeatmapApi);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('downloads the gym PDF report with from and to query parameters as a blob', () => {
    const fakeBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    let received: Blob | undefined;

    api.downloadGymReportPdf('gym-1', '2026-11-01', '2026-11-30').subscribe(b => (received = b));

    const req = httpMock.expectOne(
      `${environment.apiBase}/usage-analytics/gyms/gym-1/report.pdf?from=2026-11-01&to=2026-11-30`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(fakeBlob);

    expect(received?.size).toBe(fakeBlob.size);
  });

  it('downloads the branch PDF report with from and to query parameters as a blob', () => {
    const fakeBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    let received: Blob | undefined;

    api.downloadBranchReportPdf('branch-2', '2026-11-10', '2026-11-20').subscribe(b => (received = b));

    const req = httpMock.expectOne(
      `${environment.apiBase}/usage-analytics/branches/branch-2/report.pdf?from=2026-11-10&to=2026-11-20`,
    );
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(fakeBlob);

    expect(received?.size).toBe(fakeBlob.size);
  });
});

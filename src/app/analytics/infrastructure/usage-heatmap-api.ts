import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { UsageHeatmapResource } from './usage-heatmap-response';
import { RelocationInsightsResource } from './relocation-insights-response';

/** Usage history built by the backend from real sensor sessions. Dates are inclusive, yyyy-MM-dd. */
@Injectable({ providedIn: 'root' })
export class UsageHeatmapApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/usage-analytics`;

  getGymUsage(gymId: string, from: string, to: string): Observable<UsageHeatmapResource> {
    return this.http.get<UsageHeatmapResource>(`${this.base}/gyms/${gymId}`, { params: this.range(from, to) });
  }

  getBranchUsage(branchId: string, from: string, to: string): Observable<UsageHeatmapResource> {
    return this.http.get<UsageHeatmapResource>(`${this.base}/branches/${branchId}`, { params: this.range(from, to) });
  }

  /** Branch demand and machines worth moving from idle branches to saturated ones (admin only). */
  getRelocationInsights(gymId: string, from: string, to: string): Observable<RelocationInsightsResource> {
    return this.http.get<RelocationInsightsResource>(`${this.base}/gyms/${gymId}/relocation-insights`,
      { params: this.range(from, to) });
  }

  /** Downloads the backend-generated PDF usage report for the entire gym within the given date range. */
  downloadGymReportPdf(gymId: string, from: string, to: string): Observable<Blob> {
    return this.http.get(`${this.base}/gyms/${gymId}/report.pdf`, {
      params: this.range(from, to),
      responseType: 'blob',
    });
  }

  /** Downloads the backend-generated PDF usage report scoped to a single branch within the given date range. */
  downloadBranchReportPdf(branchId: string, from: string, to: string): Observable<Blob> {
    return this.http.get(`${this.base}/branches/${branchId}/report.pdf`, {
      params: this.range(from, to),
      responseType: 'blob',
    });
  }

  private range(from: string, to: string): HttpParams {
    return new HttpParams().set('from', from).set('to', to);
  }
}

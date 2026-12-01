import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ActivityReportResource,
  DetectLowDemandSlotPayload,
  EquipmentResource,
  MaintenanceTicketResource,
  MaintenanceLogResource,
  MaintenanceQuoteResource,
  ROIProjectionResource,
  ROIThresholdResource,
  RequestRoiProjectionPayload,
} from './financial-impact-response';

/**
 * Raw HTTP access for the financial-impact view. Kept separate from
 * FinancialImpactApi so the facade only deals with entity mapping.
 */
export class FinancialImpactApiEndpoint {
  private readonly base: string;

  constructor(private readonly http: HttpClient) {
    this.base = environment.apiBase;
  }

  getActivityReports(): Observable<ActivityReportResource[]> {
    return this.http.get<ActivityReportResource[]>(`${this.base}/activity-reports/me`);
  }

  getEquipments(): Observable<EquipmentResource[]> {
    return this.http.get<EquipmentResource[]>(`${this.base}/equipments`);
  }

  getMaintenanceTickets(): Observable<MaintenanceTicketResource[]> {
    return this.http.get<MaintenanceTicketResource[]>(`${this.base}/maintenance/tickets`);
  }

  getMaintenanceLogs(): Observable<MaintenanceLogResource[]> {
    return this.http.get<MaintenanceLogResource[]>(`${this.base}/maintenance/logs`);
  }

  getMaintenanceQuotes(): Observable<MaintenanceQuoteResource[]> {
    return this.http.get<MaintenanceQuoteResource[]>(`${this.base}/maintenance-quotes/me`);
  }

  getRoiProjections(equipmentId?: string): Observable<ROIProjectionResource[]> {
    const params = equipmentId ? new HttpParams().set('equipmentId', equipmentId) : undefined;
    return this.http.get<ROIProjectionResource[]>(`${this.base}/roi-projections`, { params });
  }

  getRoiThresholds(): Observable<ROIThresholdResource> {
    return this.http.get<ROIThresholdResource>(`${this.base}/roi-projections/thresholds`);
  }

  requestRoiProjection(body: RequestRoiProjectionPayload): Observable<ROIProjectionResource> {
    return this.http.post<ROIProjectionResource>(`${this.base}/roi-projections`, body);
  }

  detectLowDemandSlot(id: number, body: DetectLowDemandSlotPayload): Observable<ROIProjectionResource> {
    return this.http.patch<ROIProjectionResource>(`${this.base}/roi-projections/${id}/detect-low-demand`, body);
  }
}

import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, forkJoin, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { FinancialStat } from '../domain/model/financial-impact.entity';
import { FinancialImpactApiEndpoint } from './financial-impact-api-endpoint';
import { FinancialImpactAssembler } from './financial-impact-assembler';
import {
  DetectLowDemandSlotPayload,
  MaintenanceTicketResource,
  MaintenanceLogResource,
  MaintenanceQuoteResource,
  ROIProjectionResource,
  ROIThresholdResource,
  RequestRoiProjectionPayload,
} from './financial-impact-response';

export interface FinancialImpactData {
  stats:                   FinancialStat[];
  tickets:                 MaintenanceTicketResource[];
  logs:                    MaintenanceLogResource[];
  quotes:                  MaintenanceQuoteResource[];
  roiProjections:          ROIProjectionResource[];
  lowDemandThresholdHours: number;
}

@Injectable({ providedIn: 'root' })
export class FinancialImpactApi {
  private readonly endpoint:  FinancialImpactApiEndpoint;
  private readonly assembler = new FinancialImpactAssembler();

  constructor(private readonly http: HttpClient) {
    this.endpoint = new FinancialImpactApiEndpoint(http);
  }

  /**
   * Fetches equipments + activity reports + maintenance data + persisted ROI projections in one round
   * trip. Equipment/activity-report resources are joined into FinancialStat
   * entities; tickets/logs/quotes stay raw since there's no domain entity
   * for them yet.
   */
  getFinancialImpactData(): Observable<FinancialImpactData> {
    return forkJoin({
      equipments:     this.endpoint.getEquipments(),
      reports:        this.endpoint.getActivityReports(),
      tickets:        this.endpoint.getMaintenanceTickets(),
      logs:           this.endpoint.getMaintenanceLogs(),
      quotes:         this.endpoint.getMaintenanceQuotes(),
      roiProjections: this.endpoint.getRoiProjections().pipe(catchError(() => of([] as ROIProjectionResource[]))),
      thresholds:     this.endpoint.getRoiThresholds().pipe(catchError(() => of({ lowDemandThresholdHours: 130 }))),
    }).pipe(
      map(({ equipments, reports, tickets, logs, quotes, roiProjections, thresholds }) => ({
        stats:                   this.assembler.toEntitiesFromResources(equipments, reports),
        tickets,
        logs,
        quotes,
        roiProjections,
        lowDemandThresholdHours: thresholds.lowDemandThresholdHours,
      }))
    );
  }

  getRoiProjections(equipmentId?: string): Observable<ROIProjectionResource[]> {
    return this.endpoint.getRoiProjections(equipmentId);
  }

  getRoiThresholds(): Observable<ROIThresholdResource> {
    return this.endpoint.getRoiThresholds();
  }

  requestRoiProjection(body: RequestRoiProjectionPayload): Observable<ROIProjectionResource> {
    return this.endpoint.requestRoiProjection(body);
  }

  detectLowDemandSlot(id: number, body: DetectLowDemandSlotPayload): Observable<ROIProjectionResource> {
    return this.endpoint.detectLowDemandSlot(id, body);
  }
}

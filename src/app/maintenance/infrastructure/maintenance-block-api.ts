import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { BlockInterval, BlockStatus, DemandSource, MaintenanceBlock, PeakHoursRejection, PeakSlot } from '../domain/model/maintenance-block.entity';

export const PEAK_HOURS_ERROR_CODE = 'MAINTENANCE_BLOCK_PEAK_HOURS';

export interface MaintenanceBlockResource {
  blockId:              string;
  equipmentId:          string;
  start:                string;
  end:                  string;
  timeZone:             string;
  reason:               string | null;
  status:               string;
  causedUnavailability: boolean;
}

export interface PeakHoursBlockedResource {
  code:         string;
  message:      string;
  warning:      string;
  demandSource: DemandSource;
  timeZone:     string;
  peakSlots:    PeakSlot[];
  alternatives: BlockInterval[];
}

export function toMaintenanceBlock(r: MaintenanceBlockResource): MaintenanceBlock {
  return {
    id: r.blockId, equipmentId: r.equipmentId, start: r.start, end: r.end, timeZone: r.timeZone,
    reason: r.reason ?? '', status: r.status as BlockStatus, causedUnavailability: r.causedUnavailability,
  };
}

export function toPeakHoursRejection(r: PeakHoursBlockedResource): PeakHoursRejection {
  return {
    warning: r.warning, demandSource: r.demandSource, timeZone: r.timeZone,
    peakSlots: r.peakSlots ?? [], alternatives: r.alternatives ?? [],
  };
}

@Injectable({ providedIn: 'root' })
export class MaintenanceBlockApi {
  private readonly url = `${environment.apiBase}/maintenance/blocks`;

  constructor(private readonly http: HttpClient) {}

  schedule(equipmentId: string, interval: BlockInterval, reason: string): Observable<MaintenanceBlock> {
    return this.http.post<MaintenanceBlockResource>(this.url, { equipmentId, start: interval.start, end: interval.end, reason })
      .pipe(map(toMaintenanceBlock));
  }

  /** `from` and `to` are calendar dates (yyyy-MM-dd) on the gym's clock. */
  list(equipmentId: string, from?: string, to?: string): Observable<MaintenanceBlock[]> {
    let params = new HttpParams().set('equipmentId', equipmentId);
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<MaintenanceBlockResource[]>(this.url, { params })
      .pipe(map(list => list.map(toMaintenanceBlock)));
  }

  cancel(blockId: string): Observable<MaintenanceBlock> {
    return this.http.patch<MaintenanceBlockResource>(`${this.url}/${blockId}/cancel`, {})
      .pipe(map(toMaintenanceBlock));
  }
}

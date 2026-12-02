import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  MotionSensorResource,
  AnomalyResource,
  SessionTrackerResource,
  MonitoringHealthResource,
} from './monitoring-response';
import {
  RegisterMotionSensorRequest,
  ReportAnomalyRequest,
} from './monitoring-request';

@Injectable({ providedIn: 'root' })
export class MonitoringApi {
  private readonly motionSensorsUrl  = `${environment.apiBase}/monitoring/motion-sensors`;
  private readonly anomaliesUrl      = `${environment.apiBase}/anomalies`;
  private readonly sessionTrackerUrl = `${environment.apiBase}/monitoring/session-trackers`;
  private readonly healthUrl         = `${environment.apiBase}/monitoring/health`;

  constructor(private readonly http: HttpClient) {}

  getAllMotionSensors(): Observable<MotionSensorResource[]> {
    return this.http.get<MotionSensorResource[]>(`${this.motionSensorsUrl}/me`);
  }

  getNetworkHealth(): Observable<MonitoringHealthResource> {
    return this.http.get<MonitoringHealthResource>(this.healthUrl);
  }

  registerMotionSensor(body: RegisterMotionSensorRequest): Observable<MotionSensorResource> {
    return this.http.post<MotionSensorResource>(this.motionSensorsUrl, body);
  }

  /** Drops the sensor's QR pairing; with simulated traffic on, the simulator drives it again. */
  unpairMotionSensor(motionSensorId: string): Observable<void> {
    return this.http.delete<void>(`${this.motionSensorsUrl}/${motionSensorId}/pairing`);
  }

  reportAnomaly(body: ReportAnomalyRequest): Observable<AnomalyResource> {
    return this.http.post<AnomalyResource>(this.anomaliesUrl, body);
  }

  getAllSessionTrackers(): Observable<SessionTrackerResource[]> {
    return this.http.get<SessionTrackerResource[]>(`${this.sessionTrackerUrl}/me`);
  }

  verifySessionUsage(sessionTrackerId: string): Observable<SessionTrackerResource> {
    return this.http.get<SessionTrackerResource>(`${this.sessionTrackerUrl}/${sessionTrackerId}/verify`);
  }

  endUsageSession(sessionTrackerId: string): Observable<SessionTrackerResource> {
    return this.http.patch<SessionTrackerResource>(`${this.sessionTrackerUrl}/${sessionTrackerId}/end`, {});
  }

  calculateSessionTime(sessionTrackerId: string): Observable<SessionTrackerResource> {
    return this.http.get<SessionTrackerResource>(`${this.sessionTrackerUrl}/${sessionTrackerId}/time`);
  }
}

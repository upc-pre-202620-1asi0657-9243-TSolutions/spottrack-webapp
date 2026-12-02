import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/**
 * "Simulated traffic" of a gym: while enabled, the IoT simulator picks up the gym's
 * motion sensors from the backend's simulation feed and publishes occupancy for them
 * over MQTT, like real devices would.
 */
export interface GymSimulationResource {
  gymId:       string;
  enabled:     boolean;
  sensorCount: number;
}

export interface UpdateGymSimulationRequest {
  enabled: boolean;
}

@Injectable({ providedIn: 'root' })
export class SimulationApi {
  private readonly http = inject(HttpClient);
  private readonly gymsUrl = `${environment.apiBase}/monitoring/simulation/gyms`;

  getGymSimulation(gymId: string): Observable<GymSimulationResource> {
    return this.http.get<GymSimulationResource>(`${this.gymsUrl}/${gymId}`);
  }

  setGymSimulation(gymId: string, enabled: boolean): Observable<GymSimulationResource> {
    const body: UpdateGymSimulationRequest = { enabled };
    return this.http.put<GymSimulationResource>(`${this.gymsUrl}/${gymId}`, body);
  }
}

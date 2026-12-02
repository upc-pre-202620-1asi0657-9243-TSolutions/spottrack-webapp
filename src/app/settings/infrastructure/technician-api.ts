import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  RegisterTechnicianRequest,
  TechnicianAccountResource,
  TechnicianResource,
} from './technician-response';

@Injectable({ providedIn: 'root' })
export class TechnicianApi {
  private readonly technicianUrl        = `${environment.apiBase}/maintenance/technicians`;
  private readonly registerTechnicianUrl = `${environment.apiBase}/users/technicians`;

  constructor(private readonly http: HttpClient) {}

  getTechnicians(): Observable<TechnicianResource[]> {
    return this.http.get<TechnicianResource[]>(this.technicianUrl);
  }

  /** Roster entry of the signed-in technician (technician role only). */
  getMyTechnician(): Observable<TechnicianResource> {
    return this.http.get<TechnicianResource>(`${this.technicianUrl}/me`);
  }

  /** Creates a login-enabled technician account (ROLE_TECHNICIAN) and registers it in the maintenance roster. */
  createTechnician(request: RegisterTechnicianRequest): Observable<TechnicianAccountResource> {
    return this.http.post<TechnicianAccountResource>(this.registerTechnicianUrl, request);
  }
}

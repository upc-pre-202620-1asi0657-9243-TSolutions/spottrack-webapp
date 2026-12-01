import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MuscleGroup } from '../../gym/domain/model/equipment.entity';
import { AlternativeEquipmentResource, ReservationResource, ReservationRequestResource } from './reservation-response';

@Injectable({ providedIn: 'root' })
export class ReservationApi {
  private readonly base    = `${environment.apiBase}/reservations`;
  private readonly reqBase = `${environment.apiBase}/reservation-requests`;

  constructor(private readonly http: HttpClient) {}

  initiateExpressReservation(body: {
    clientId: number; equipmentId: string;
    startTime: string; endTime: string;
    startedAt: string; timeExpiry: string;
  }): Observable<ReservationResource> {
    return this.http.post<ReservationResource>(`${this.base}/reserve`, body);
  }

  startTimer(id: string, durationMinutes: number): Observable<ReservationResource> {
    return this.http.patch<ReservationResource>(
      `${this.base}/${id}/timer`, { durationMinutes }
    );
  }

  endReservation(id: string): Observable<ReservationResource> {
    return this.http.patch<ReservationResource>(`${this.base}/${id}/end`, {});
  }

  cancelReservation(id: string): Observable<ReservationResource> {
    return this.http.delete<ReservationResource>(`${this.base}/${id}`);
  }

  submitRequest(clientId: number, equipmentId: string): Observable<ReservationRequestResource> {
    return this.http.post<ReservationRequestResource>(this.reqBase, { clientId, equipmentId });
  }

  /** Suggests available machines in the same gym matching the requested muscle group (or default). */
  getAlternatives(requestId: string, muscleGroup?: MuscleGroup | null): Observable<AlternativeEquipmentResource[]> {
    const params = muscleGroup ? new HttpParams().set('muscleGroup', muscleGroup) : undefined;
    return this.http.get<AlternativeEquipmentResource[]>(`${this.reqBase}/${requestId}/alternatives`, { params });
  }

  releaseEquipment(requestId: string): Observable<ReservationRequestResource> {
    return this.http.patch<ReservationRequestResource>(
      `${this.reqBase}/${requestId}/release`, {}
    );
  }

  getAllReservations(): Observable<ReservationResource[]> {
    return this.http.get<ReservationResource[]>(this.base);
  }

  /** Admin-only: every reservation across the gym, not just the caller's own. */
  getAllReservationsAdmin(): Observable<ReservationResource[]> {
    return this.http.get<ReservationResource[]>(`${this.base}/all`);
  }
}

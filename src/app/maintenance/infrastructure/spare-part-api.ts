import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { MovementType, SparePart, SparePartMovement } from '../domain/model/spare-part.entity';

export interface SparePartResource {
  sparePartId:    string;
  branchId:       string;
  name:           string;
  quantityOnHand: number;
  minimumLevel:   number;
  lowStock:       boolean;
}

export interface SparePartMovementResource {
  movementId:        string;
  sparePartId:       string;
  type:              string;
  quantity:          number;
  quantityAfter:     number;
  ticketId:          string | null;
  performedByUserId: number | null;
  reason:            string | null;
  occurredAt:        string;
}

export function toSparePart(r: SparePartResource): SparePart {
  return {
    id: r.sparePartId, branchId: r.branchId, name: r.name,
    quantityOnHand: r.quantityOnHand, minimumLevel: r.minimumLevel, lowStock: r.lowStock,
  };
}

export function toSparePartMovement(r: SparePartMovementResource): SparePartMovement {
  return {
    id: r.movementId, sparePartId: r.sparePartId, type: r.type as MovementType,
    quantity: r.quantity, quantityAfter: r.quantityAfter, ticketId: r.ticketId ?? null,
    performedByUserId: r.performedByUserId ?? null, reason: r.reason ?? null, occurredAt: r.occurredAt,
  };
}

@Injectable({ providedIn: 'root' })
export class SparePartApi {
  private readonly url        = `${environment.apiBase}/maintenance/spare-parts`;
  private readonly ticketsUrl = `${environment.apiBase}/maintenance/tickets`;

  constructor(private readonly http: HttpClient) {}

  listByBranch(branchId: string): Observable<SparePart[]> {
    return this.http.get<SparePartResource[]>(this.url, { params: new HttpParams().set('branchId', branchId) })
      .pipe(map(list => list.map(toSparePart)));
  }

  create(branchId: string, name: string, initialQuantity: number, minimumLevel: number): Observable<SparePart> {
    return this.http.post<SparePartResource>(this.url, { branchId, name, initialQuantity, minimumLevel })
      .pipe(map(toSparePart));
  }

  restock(sparePartId: string, quantity: number): Observable<SparePart> {
    return this.http.post<SparePartResource>(`${this.url}/${sparePartId}/restock`, { quantity }).pipe(map(toSparePart));
  }

  adjust(sparePartId: string, delta: number, reason: string): Observable<SparePart> {
    return this.http.post<SparePartResource>(`${this.url}/${sparePartId}/adjustments`, { delta, reason }).pipe(map(toSparePart));
  }

  changeMinimumLevel(sparePartId: string, minimumLevel: number): Observable<SparePart> {
    return this.http.patch<SparePartResource>(`${this.url}/${sparePartId}/minimum-level`, { minimumLevel }).pipe(map(toSparePart));
  }

  movements(sparePartId: string): Observable<SparePartMovement[]> {
    return this.http.get<SparePartMovementResource[]>(`${this.url}/${sparePartId}/movements`)
      .pipe(map(list => list.map(toSparePartMovement)));
  }

  /** Parts of the ticket's branch a technician can pick. */
  availableForTicket(ticketId: string): Observable<SparePart[]> {
    return this.http.get<SparePartResource[]>(`${this.ticketsUrl}/${ticketId}/spare-parts`)
      .pipe(map(list => list.map(toSparePart)));
  }

  usagesOfTicket(ticketId: string): Observable<SparePartMovement[]> {
    return this.http.get<SparePartMovementResource[]>(`${this.ticketsUrl}/${ticketId}/spare-part-usages`)
      .pipe(map(list => list.map(toSparePartMovement)));
  }

  registerUsage(ticketId: string, sparePartId: string, quantity: number): Observable<SparePartMovement> {
    return this.http.post<SparePartMovementResource>(`${this.ticketsUrl}/${ticketId}/spare-part-usages`, { sparePartId, quantity })
      .pipe(map(toSparePartMovement));
  }
}

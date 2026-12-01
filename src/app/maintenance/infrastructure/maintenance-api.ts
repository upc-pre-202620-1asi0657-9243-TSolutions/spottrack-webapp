import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { BaseApi } from '../../shared/infrastructure/base-api';
import { MaintenanceTicket, TicketPriority, TicketStatus, TicketType } from '../domain/model/maintenance-ticket.entity';
import { MaintenanceTicketApiEndpoint } from './maintenance-ticket-api-endpoint';
import { MaintenanceTicketResource, MaintenanceLogResource } from './maintenance-response';
import { MaintenanceTicketAssembler } from './maintenance-ticket-assembler';
import { environment } from '../../../environments/environment';

/** Editable ticket fields; technicianId reassigns an in-progress ticket. */
export interface TicketChanges {
  description:   string;
  priority:      TicketPriority;
  type:          TicketType;
  technicianId?: string | null;
}

@Injectable({ providedIn: 'root' })
export class MaintenanceApi extends BaseApi {
  private readonly ticketEndpoint: MaintenanceTicketApiEndpoint;
  private readonly ticketAssembler   = new MaintenanceTicketAssembler();
  private readonly ticketsUrl        = `${environment.apiBase}/maintenance/tickets`;

  constructor(private readonly http: HttpClient) {
    super();
    this.ticketEndpoint = new MaintenanceTicketApiEndpoint(http);
  }

  getTickets(): Observable<MaintenanceTicket[]> {
    return this.ticketEndpoint.getAll();
  }

  /** Returns technical tickets assigned to the calling authenticated technician. */
  getAssignedTickets(): Observable<MaintenanceTicket[]> {
    return this.http.get<MaintenanceTicketResource[]>(`${this.ticketsUrl}/assigned-to-me`).pipe(
      map(list => list.map(r => this.ticketAssembler.toEntityFromResource(r)))
    );
  }

  createMaintenanceRequest(equipmentId: string, requestedBy: string, description: string): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(`${environment.apiBase}/maintenance/requests`, {
      equipmentId,
      requestedBy,
      description,
    });
  }

  createTicket(maintenanceId: string, priority: TicketPriority, type: TicketType): Observable<MaintenanceTicket> {
    return this.http.post<MaintenanceTicketResource>(this.ticketsUrl, { maintenanceId, priority, type }).pipe(
      map(r => this.ticketAssembler.toEntityFromResource(r))
    );
  }

  assignTicket(ticketId: string, technicianId: string): Observable<MaintenanceTicket> {
    return this.http.patch<MaintenanceTicketResource>(
      `${this.ticketsUrl}/${ticketId}/assign/${technicianId}`, {}
    ).pipe(map(r => this.ticketAssembler.toEntityFromResource(r)));
  }

  updateTicket(ticketId: string, changes: TicketChanges): Observable<MaintenanceTicket> {
    return this.http.patch<MaintenanceTicketResource>(`${this.ticketsUrl}/${ticketId}`, changes)
      .pipe(map(r => this.ticketAssembler.toEntityFromResource(r)));
  }

  /** The backend reads `newStatus`; the old `{ status }` body was silently ignored. */
  modifyTicketStatus(ticketId: string, newStatus: TicketStatus): Observable<MaintenanceTicket> {
    return this.http.patch<MaintenanceTicketResource>(
      `${this.ticketsUrl}/${ticketId}/status`, { newStatus }
    ).pipe(map(r => this.ticketAssembler.toEntityFromResource(r)));
  }

  completeTicket(ticketId: string): Observable<MaintenanceTicket> {
    return this.http.patch<MaintenanceTicketResource>(
      `${this.ticketsUrl}/${ticketId}/complete`, {}
    ).pipe(map(r => this.ticketAssembler.toEntityFromResource(r)));
  }

  registerCompletionLog(ticketId: string, maintenanceId: string, notes: string, cost: number): Observable<MaintenanceLogResource> {
    return this.http.post<MaintenanceLogResource>(
      `${this.ticketsUrl}/${ticketId}/completion-log`, { maintenanceId, notes, cost }
    );
  }

  getCompletionLogs(ticketId: string): Observable<MaintenanceLogResource[]> {
    return this.http.get<MaintenanceLogResource[]>(`${this.ticketsUrl}/${ticketId}/completion-log`);
  }
}

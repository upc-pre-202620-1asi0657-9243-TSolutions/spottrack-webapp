export interface MaintenanceTicketResource {
  id:                 string;
  maintenanceId:      string;
  equipmentId:        string;
  technicianId:       string | null;
  description:        string;
  priority:           string;
  type:               string;
  ticketStatus:        string;
  maintenanceStatus:  string;
  createdAt:          string;
  /** Sent with GET /maintenance/tickets/assigned-to-me only. */
  equipmentName?:     string | null;
  branchName?:        string | null;
}

export type MaintenanceTicketResponse = MaintenanceTicketResource[];

export interface MaintenanceLogResource {
  id:            string;
  ticketId:      string;
  maintenanceId: string;
  notes:         string;
  completedAt:   string;
}

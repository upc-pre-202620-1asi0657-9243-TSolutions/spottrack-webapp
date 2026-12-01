export type { ActivityReportResource, ActivityReportResponse, EquipmentResource, EquipmentResponse } from './analytics-response';

export interface MaintenanceTicketResource {
  id:                string;
  maintenanceId:     string;
  equipmentId:        string;
  technicianId:       string | null;
  description:        string;
  priority:           string;
  type:               'CORRECTIVE' | 'PREVENTIVE';
  ticketStatus:       string;
  maintenanceStatus:  string;
  createdAt:          string;
}

export type MaintenanceTicketResponse = MaintenanceTicketResource[];

export interface MaintenanceLogResource {
  id:            string;
  ticketId:      string;
  maintenanceId: string;
  notes:         string;
  cost:          number;
  completedAt:   string;
}

export type MaintenanceLogResponse = MaintenanceLogResource[];

/**
 * Shape returned by GET /maintenance-quotes (analytics bounded context).
 * sparePartsCost is what backs financial-impact's "inventory" cost breakdown
 * — spare parts are a cost line item on a maintenance quote, not a separate
 * gym-level inventory concept.
 */
export interface MaintenanceQuoteResource {
  id:                     number;
  maintenanceQuoteId:     number;
  equipmentId:            string | null;
  correctiveActionsCost:  number;
  sparePartsCost:         number;
  preventiveCost:         number;
  totalMaintenanceCost:   number;
}

export type MaintenanceQuoteResponse = MaintenanceQuoteResource[];

export interface ROIProjectionResource {
  id:                      number;
  roiProjectionId:         number;
  requestedDowntimeCost:   number;
  requestedEarnings:       number;
  roiIndex:                number;
  demandStatus:            'NORMAL' | 'LOW_DEMAND' | string;
  equipmentId:             string | null;
  gymId:                   string | null;
  estimatedCost:           number | null;
  paybackMonths:           number | null;
  lowDemandThresholdHours: number;
}

export interface ROIThresholdResource {
  lowDemandThresholdHours: number;
}

export interface RequestRoiProjectionPayload {
  expectedRoiPercentage?: number | null;
  equipmentId?:           string | null;
  gymId?:                 string | null;
  machineCost?:           number | null;
  unmetDemand?:           number | null;
  revenuePerUser?:        number | null;
}

export interface DetectLowDemandSlotPayload {
  timeSlot:       string;
  estimatedUsers: number;
  usageHours?:    number | null;
}

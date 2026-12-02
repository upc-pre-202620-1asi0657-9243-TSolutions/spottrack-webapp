/**
 * Shape returned by GET /usage-analytics/gyms/{gymId}/equipment-performance (admin who owns the gym).
 * Minutes are of real use (sensor sessions); rates are percentages (0-100); maintenance amounts are what was
 * registered on completion logs, which carry no currency.
 */
export interface AmountResource {
  currency: string;
  amount:   number;
}

export type UsageClassificationResource = 'UNDERUSED' | 'BALANCED' | 'SATURATED';

export interface EquipmentPerformanceRowResource {
  equipmentId:                 string;
  equipmentName:               string | null;
  model:                       string | null;
  status:                      string | null;
  branchId:                    string | null;
  branchName:                  string | null;
  zoneId:                      string | null;
  zoneName:                    string | null;
  usageMinutes:                number;
  previousUsageMinutes:        number;
  usageChangePercent:          number | null;
  sessionCount:                number;
  utilizationRate:             number;
  classification:              UsageClassificationResource;
  purchasePrice:               AmountResource | null;
  maintenanceCost:             number;
  correctiveCost:              number;
  preventiveCost:              number;
  completedMaintenances:       number;
  sparePartUnits:              number;
  ticketsOpened:               number;
  openTickets:                 number;
  maintenanceCostPerUsageHour: number | null;
}

export interface EquipmentPerformanceTotalsResource {
  equipmentCount:              number;
  usageMinutes:                number;
  previousUsageMinutes:        number;
  usageChangePercent:          number | null;
  sessionCount:                number;
  underusedCount:              number;
  saturatedCount:              number;
  unusedCount:                 number;
  purchaseValue:               AmountResource[];
  maintenanceCost:             number;
  correctiveCost:              number;
  preventiveCost:              number;
  completedMaintenances:       number;
  sparePartUnits:              number;
  ticketsOpened:               number;
  openTickets:                 number;
  maintenanceCostPerUsageHour: number | null;
}

export interface EquipmentPerformanceResource {
  gymId:       string;
  gymName:     string | null;
  from:        string;
  to:          string;
  openingHour: number;
  closingHour: number;
  thresholds:  { underusedRate: number; saturatedRate: number };
  totals:      EquipmentPerformanceTotalsResource;
  equipment:   EquipmentPerformanceRowResource[];
}

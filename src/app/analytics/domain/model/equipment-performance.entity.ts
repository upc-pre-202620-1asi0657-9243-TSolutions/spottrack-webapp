/** Read model of what each machine of the gym did in a window, built by the backend from recorded data only. */
export type UsageClassification = 'UNDERUSED' | 'BALANCED' | 'SATURATED';

export interface Amount {
  currency: string;
  amount:   number;
}

export interface EquipmentPerformance {
  equipmentId:                 string;
  name:                        string;
  model:                       string | null;
  status:                      string | null;
  branchId:                    string | null;
  branchName:                  string | null;
  zoneId:                      string | null;
  zoneName:                    string | null;
  /** "Branch · Zone", or null when the machine is not placed. */
  location:                    string | null;
  usageHours:                  number;
  previousUsageHours:          number;
  /** null when the previous window had no use to compare with. */
  usageChangePercent:          number | null;
  sessionCount:                number;
  /** % of the window's opening minutes the machine was in use. */
  utilizationRate:             number;
  classification:              UsageClassification;
  /** No use at all in the window. */
  unused:                      boolean;
  purchasePrice:               Amount | null;
  /** Registered on completion logs closed in the window; no currency is recorded with it. */
  maintenanceCost:             number;
  correctiveCost:              number;
  preventiveCost:              number;
  completedMaintenances:       number;
  sparePartUnits:              number;
  ticketsOpened:               number;
  openTickets:                 number;
  /** maintenanceCost ÷ hours of use; null when the machine had no use. */
  maintenanceCostPerUsageHour: number | null;
}

export interface PerformanceTotals {
  equipmentCount:              number;
  usageHours:                  number;
  previousUsageHours:          number;
  usageChangePercent:          number | null;
  sessionCount:                number;
  underusedCount:              number;
  saturatedCount:              number;
  unusedCount:                 number;
  purchaseValue:               Amount[];
  maintenanceCost:             number;
  correctiveCost:              number;
  preventiveCost:              number;
  completedMaintenances:       number;
  sparePartUnits:              number;
  ticketsOpened:               number;
  openTickets:                 number;
  maintenanceCostPerUsageHour: number | null;
}

export interface EquipmentPerformanceReport {
  gymId:         string;
  gymName:       string | null;
  from:          string;
  to:            string;
  underusedRate: number;
  saturatedRate: number;
  totals:        PerformanceTotals;
  /** Least used first. */
  equipment:     EquipmentPerformance[];
}

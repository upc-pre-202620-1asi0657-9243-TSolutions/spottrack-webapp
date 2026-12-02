import {
  EquipmentPerformanceResource, EquipmentPerformanceRowResource,
} from '../infrastructure/equipment-performance-response';

/** Backend payloads of the equipment-performance endpoint, for specs. */
export function performanceRow(overrides: Partial<EquipmentPerformanceRowResource> = {}): EquipmentPerformanceRowResource {
  return {
    equipmentId: 'eq-1', equipmentName: 'Cinta 01', model: 'T-100', status: 'AVAILABLE',
    branchId: 'b-1', branchName: 'Miraflores', zoneId: 'z-1', zoneName: 'Cardio',
    usageMinutes: 90, previousUsageMinutes: 60, usageChangePercent: 50, sessionCount: 3,
    utilizationRate: 12.5, classification: 'UNDERUSED', purchasePrice: { currency: 'USD', amount: 4500 },
    maintenanceCost: 150, correctiveCost: 100, preventiveCost: 50, completedMaintenances: 2,
    sparePartUnits: 3, ticketsOpened: 1, openTickets: 1, maintenanceCostPerUsageHour: 100,
    ...overrides,
  };
}

export function performanceResource(rows: EquipmentPerformanceRowResource[]): EquipmentPerformanceResource {
  return {
    gymId: 'gym-1', gymName: 'Gym Lima', from: '2026-11-01', to: '2026-11-30', openingHour: 6, closingHour: 22,
    thresholds: { underusedRate: 20, saturatedRate: 50 },
    totals: {
      equipmentCount: rows.length, usageMinutes: rows.reduce((s, r) => s + r.usageMinutes, 0), previousUsageMinutes: 60,
      usageChangePercent: null, sessionCount: 3, underusedCount: 1, saturatedCount: 0, unusedCount: 0,
      purchaseValue: [{ currency: 'USD', amount: 4500 }], maintenanceCost: 150, correctiveCost: 100, preventiveCost: 50,
      completedMaintenances: 2, sparePartUnits: 3, ticketsOpened: 1, openTickets: 1, maintenanceCostPerUsageHour: 100,
    },
    equipment: rows,
  };
}

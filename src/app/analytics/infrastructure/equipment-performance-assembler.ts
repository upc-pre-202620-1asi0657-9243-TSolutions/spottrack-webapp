import {
  EquipmentPerformance, EquipmentPerformanceReport, PerformanceTotals,
} from '../domain/model/equipment-performance.entity';
import {
  EquipmentPerformanceResource, EquipmentPerformanceRowResource, EquipmentPerformanceTotalsResource,
} from './equipment-performance-response';

function hours(minutes: number): number {
  return Math.round((minutes / 60) * 10) / 10;
}

export class EquipmentPerformanceAssembler {

  toEntityFromResource(resource: EquipmentPerformanceResource): EquipmentPerformanceReport {
    return {
      gymId:         resource.gymId,
      gymName:       resource.gymName,
      from:          resource.from,
      to:            resource.to,
      underusedRate: resource.thresholds.underusedRate,
      saturatedRate: resource.thresholds.saturatedRate,
      totals:        this.toTotals(resource.totals),
      equipment:     resource.equipment.map(row => this.toRow(row)),
    };
  }

  private toRow(r: EquipmentPerformanceRowResource): EquipmentPerformance {
    const location = [r.branchName, r.zoneName].filter((part): part is string => !!part).join(' · ');
    return {
      equipmentId:                 r.equipmentId,
      name:                        r.equipmentName ?? r.equipmentId,
      model:                       r.model,
      status:                      r.status,
      branchId:                    r.branchId,
      branchName:                  r.branchName,
      zoneId:                      r.zoneId,
      zoneName:                    r.zoneName,
      location:                    location || null,
      usageHours:                  hours(r.usageMinutes),
      previousUsageHours:          hours(r.previousUsageMinutes),
      usageChangePercent:          r.usageChangePercent,
      sessionCount:                r.sessionCount,
      utilizationRate:             r.utilizationRate,
      classification:              r.classification,
      unused:                      r.usageMinutes === 0,
      purchasePrice:               r.purchasePrice,
      maintenanceCost:             r.maintenanceCost,
      correctiveCost:              r.correctiveCost,
      preventiveCost:              r.preventiveCost,
      completedMaintenances:       r.completedMaintenances,
      sparePartUnits:              r.sparePartUnits,
      ticketsOpened:               r.ticketsOpened,
      openTickets:                 r.openTickets,
      maintenanceCostPerUsageHour: r.maintenanceCostPerUsageHour,
    };
  }

  private toTotals(t: EquipmentPerformanceTotalsResource): PerformanceTotals {
    return {
      equipmentCount:              t.equipmentCount,
      usageHours:                  hours(t.usageMinutes),
      previousUsageHours:          hours(t.previousUsageMinutes),
      usageChangePercent:          t.usageChangePercent,
      sessionCount:                t.sessionCount,
      underusedCount:              t.underusedCount,
      saturatedCount:              t.saturatedCount,
      unusedCount:                 t.unusedCount,
      purchaseValue:               t.purchaseValue,
      maintenanceCost:             t.maintenanceCost,
      correctiveCost:              t.correctiveCost,
      preventiveCost:              t.preventiveCost,
      completedMaintenances:       t.completedMaintenances,
      sparePartUnits:              t.sparePartUnits,
      ticketsOpened:               t.ticketsOpened,
      openTickets:                 t.openTickets,
      maintenanceCostPerUsageHour: t.maintenanceCostPerUsageHour,
    };
  }
}

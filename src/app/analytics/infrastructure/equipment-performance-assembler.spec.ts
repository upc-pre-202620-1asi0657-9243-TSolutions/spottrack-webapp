import { EquipmentPerformanceAssembler } from './equipment-performance-assembler';
import { performanceResource, performanceRow } from '../testing/equipment-performance.fixtures';

describe('EquipmentPerformanceAssembler', () => {
  const assembler = new EquipmentPerformanceAssembler();

  it('turns minutes into hours and names the location with branch and zone', () => {
    const report = assembler.toEntityFromResource(performanceResource([performanceRow()]));
    const row = report.equipment[0];

    expect(row.usageHours).toBe(1.5);
    expect(row.previousUsageHours).toBe(1);
    expect(row.location).toBe('Miraflores · Cardio');
    expect(row.unused).toBe(false);
    expect(report.underusedRate).toBe(20);
    expect(report.totals.usageHours).toBe(1.5);
  });

  it('never shows a zone UUID: an unplaced machine has no location', () => {
    const row = assembler.toEntityFromResource(performanceResource([
      performanceRow({ branchId: null, branchName: null, zoneId: 'z-9', zoneName: null, usageMinutes: 0 }),
    ])).equipment[0];

    expect(row.location).toBeNull();
    expect(row.unused).toBe(true);
  });

  it('falls back to the id when the machine has no name', () => {
    const row = assembler.toEntityFromResource(performanceResource([performanceRow({ equipmentName: null })])).equipment[0];
    expect(row.name).toBe('eq-1');
  });
});

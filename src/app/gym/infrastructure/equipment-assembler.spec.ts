import { brandFromManufacturerId, EquipmentAssembler } from './equipment-assembler';
import { EquipmentStatus } from '../domain/model/equipment.entity';

describe('EquipmentAssembler', () => {
  const resource = {
    equipmentId: 'eq-1',
    equipmentName: 'Treadmill',
    status: EquipmentStatus.AVAILABLE,
    model: 'T5',
    manufacturerId: 'Life Fitness',
    zoneId: 'zone-1',
    purchaseCurrency: 'USD',
    purchaseAmount: 1000,
  };

  it('keeps the brand typed by the admin', () => {
    expect(new EquipmentAssembler().toEntityFromResource(resource).brand).toBe('Life Fitness');
  });

  it('hides a placeholder manufacturer UUID instead of showing it as the brand', () => {
    const entity = new EquipmentAssembler().toEntityFromResource({
      ...resource,
      manufacturerId: '00000000-0000-0000-0000-000000000001',
    });
    expect(entity.brand).toBe('');
  });

  it('maps missing manufacturer ids to an empty brand', () => {
    expect(brandFromManufacturerId(undefined)).toBe('');
    expect(brandFromManufacturerId('  Concept2 ')).toBe('Concept2');
  });
});

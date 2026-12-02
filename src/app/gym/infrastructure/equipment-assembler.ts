import { Equipment, EquipmentStatus, MuscleGroup } from '../domain/model/equipment.entity';
import { EquipmentResource, EquipmentResponse } from './equipment-response';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The backend stores the brand typed by the admin in `manufacturerId`. Seeded machines carry a
 * placeholder manufacturer UUID instead, which is not a brand anyone can read, so it maps to ''.
 */
export function brandFromManufacturerId(manufacturerId: string | null | undefined): string {
  const value = (manufacturerId ?? '').trim();
  return UUID_PATTERN.test(value) ? '' : value;
}

export class EquipmentAssembler {
  toEntitiesFromResponse(response: EquipmentResponse): Equipment[] {
    return response.map(r => this.toEntityFromResource(r));
  }

  toEntityFromResource(r: EquipmentResource): Equipment {
    return new Equipment({
      uuid:                 r.equipmentId ?? '',
      zoneId:               r.zoneId ?? '',
      name:                 r.equipmentName ?? '',
      brand:                brandFromManufacturerId(r.manufacturerId),
      model:                r.model ?? '',
      purchaseAmount:       r.purchaseAmount ?? 0,
      purchaseCurrency:     r.purchaseCurrency ?? 'USD',
      status:               (r.status as EquipmentStatus) ?? EquipmentStatus.AVAILABLE,
      muscleGroup:          r.muscleGroup ?? MuscleGroup.FULL_BODY,
      maintenanceThreshold: r.maintenanceThreshold ?? null,
    });
  }

  toResourceFromEntity(e: Equipment): EquipmentResource {
    return {
      equipmentId:          e.uuid,
      equipmentName:        e.name,
      model:                e.model,
      status:               e.status,
      zoneId:               e.zoneId,
      manufacturerId:       e.brand,
      purchaseCurrency:     e.purchaseCurrency,
      purchaseAmount:       e.purchaseAmount,
      muscleGroup:          e.muscleGroup,
      maintenanceThreshold: e.maintenanceThreshold ?? undefined,
    };
  }
}

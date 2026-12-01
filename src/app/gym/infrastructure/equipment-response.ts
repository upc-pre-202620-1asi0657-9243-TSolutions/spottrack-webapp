import { MuscleGroup } from '../domain/model/equipment.entity';

export interface EquipmentResource {
  equipmentId:           string;
  equipmentName:         string;
  status:                string;
  model:                 string;
  manufacturerId:        string;
  zoneId:                string;
  purchaseCurrency:      string;
  purchaseAmount:        number;
  muscleGroup?:          MuscleGroup;
  maintenanceThreshold?: string;
}

export type EquipmentResponse = EquipmentResource[];

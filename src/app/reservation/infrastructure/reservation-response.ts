import { MuscleGroup } from '../../gym/domain/model/equipment.entity';

export interface ReservationResource {
  id:          string;
  clientId:    number;
  equipmentId: string;
  status:      string;
  startedAt:   string;
  timerExpiry: string | null;
  startTime:   string;
  endTime:     string;
}

export interface ReservationRequestResource {
  id:          string;
  clientId:    number;
  equipmentId: string;
  status:      string;
  requestedAt: string;
}

export interface AlternativeEquipmentResource {
  equipmentId:   string;
  equipmentName: string;
  model:         string;
  muscleGroup:   MuscleGroup;
  zoneId:        string;
}

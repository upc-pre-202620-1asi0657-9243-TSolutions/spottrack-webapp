import { MuscleGroup } from './equipment.entity';

export type EquipmentTag = 'CARDIO' | 'STRENGTH';
export type EquipmentTagFilter = 'ALL' | EquipmentTag;

const STRENGTH_GROUPS: ReadonlySet<MuscleGroup> = new Set([
  MuscleGroup.CHEST,
  MuscleGroup.BACK,
  MuscleGroup.LEGS,
  MuscleGroup.SHOULDERS,
  MuscleGroup.ARMS,
  MuscleGroup.CORE,
]);

/**
 * Filter tag of a machine, from its muscle group only. FULL_BODY is also the backend's
 * fallback for names it does not recognise, so it and a missing value carry no tag.
 */
export function tagOf(equipment: { muscleGroup?: MuscleGroup | null }): EquipmentTag | null {
  const group = equipment.muscleGroup;
  if (group === MuscleGroup.CARDIO) return 'CARDIO';
  if (group && STRENGTH_GROUPS.has(group)) return 'STRENGTH';
  return null;
}

export function matchesTagFilter(
  equipment: { muscleGroup?: MuscleGroup | null },
  filter: EquipmentTagFilter,
): boolean {
  return filter === 'ALL' || tagOf(equipment) === filter;
}

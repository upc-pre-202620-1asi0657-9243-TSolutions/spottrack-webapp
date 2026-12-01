import { MuscleGroup } from './equipment.entity';
import { matchesTagFilter, tagOf } from './equipment-tag';

describe('equipment tag', () => {
  it('tags CARDIO as cardio', () => {
    expect(tagOf({ muscleGroup: MuscleGroup.CARDIO })).toBe('CARDIO');
  });

  it.each([
    MuscleGroup.CHEST,
    MuscleGroup.BACK,
    MuscleGroup.LEGS,
    MuscleGroup.SHOULDERS,
    MuscleGroup.ARMS,
    MuscleGroup.CORE,
  ])('tags %s as strength', group => {
    expect(tagOf({ muscleGroup: group })).toBe('STRENGTH');
  });

  it('gives FULL_BODY and a missing muscle group no tag', () => {
    expect(tagOf({ muscleGroup: MuscleGroup.FULL_BODY })).toBeNull();
    expect(tagOf({})).toBeNull();
    expect(tagOf({ muscleGroup: null })).toBeNull();
  });

  it('matches every machine with ALL, tagged or not', () => {
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.FULL_BODY }, 'ALL')).toBe(true);
    expect(matchesTagFilter({}, 'ALL')).toBe(true);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.CARDIO }, 'ALL')).toBe(true);
  });

  it('matches only the machines carrying the selected tag', () => {
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.CARDIO }, 'CARDIO')).toBe(true);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.CARDIO }, 'STRENGTH')).toBe(false);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.LEGS }, 'STRENGTH')).toBe(true);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.LEGS }, 'CARDIO')).toBe(false);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.FULL_BODY }, 'CARDIO')).toBe(false);
    expect(matchesTagFilter({ muscleGroup: MuscleGroup.FULL_BODY }, 'STRENGTH')).toBe(false);
    expect(matchesTagFilter({}, 'STRENGTH')).toBe(false);
  });
});

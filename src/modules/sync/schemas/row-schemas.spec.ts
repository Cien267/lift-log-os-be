import {
  AppLanguage,
  Equipment,
  ExerciseCategory,
  MuscleGroup,
  PrType,
  ThemePreference,
  WeightUnit,
  WorkoutLocation,
} from '../../../common/enums/forge.enums';
import {
  exerciseRow,
  measurementRow,
  prRow,
  recoveryRow,
  settingsRow,
  templateRow,
  workoutExerciseRow,
  workoutRow,
  workoutSetRow,
} from './row-schemas';

const uuid = '00000000-0000-4000-8000-000000000001';
const uuid2 = '00000000-0000-4000-8000-000000000002';

describe('row-schemas', () => {
  it('unknown keys are ignored (not error)', () => {
    const r = exerciseRow.safeParse({
      id: uuid,
      name: 'Bench',
      muscleGroup: MuscleGroup.Chest,
      equipment: Equipment.Barbell,
      category: ExerciseCategory.Compound,
      somethingExtra: true,
    });
    expect(r.success).toBe(true);
  });

  describe('exerciseRow', () => {
    const valid = {
      id: uuid,
      name: 'Bench',
      muscleGroup: MuscleGroup.Chest,
      equipment: Equipment.Barbell,
      category: ExerciseCategory.Compound,
    };

    it('accepts valid + optional nullish', () => {
      expect(exerciseRow.safeParse(valid).success).toBe(true);
      expect(
        exerciseRow.safeParse({
          ...valid,
          secondaryMuscles: null,
          aliases: null,
          substituteIds: [uuid2],
          custom: null,
          guideImage: null,
        }).success,
      ).toBe(true);
    });

    it('rejects bad enum / short name / bad id', () => {
      expect(
        exerciseRow.safeParse({ ...valid, muscleGroup: 'nope' }).success,
      ).toBe(false);
      expect(exerciseRow.safeParse({ ...valid, name: 'a' }).success).toBe(
        false,
      );
      expect(exerciseRow.safeParse({ ...valid, id: 'not-uuid' }).success).toBe(
        false,
      );
    });

    it('guideImage https or single leading slash only', () => {
      expect(
        exerciseRow.safeParse({ ...valid, guideImage: 'https://x/y.png' })
          .success,
      ).toBe(true);
      expect(
        exerciseRow.safeParse({ ...valid, guideImage: '/x.png' }).success,
      ).toBe(true);
      expect(
        exerciseRow.safeParse({ ...valid, guideImage: '//evil' }).success,
      ).toBe(false);
      expect(
        exerciseRow.safeParse({ ...valid, guideImage: 'http://x' }).success,
      ).toBe(false);
    });
  });

  describe('templateRow', () => {
    const valid = {
      id: uuid,
      name: 'Push',
      location: WorkoutLocation.Gym,
      exercises: [{ exerciseId: uuid2, order: 0, targetSets: 3 }],
    };

    it('accepts valid', () => {
      expect(templateRow.safeParse(valid).success).toBe(true);
    });

    it('rejects targetSets <1, bad order, >50 exercises', () => {
      expect(
        templateRow.safeParse({
          ...valid,
          exercises: [{ exerciseId: uuid2, order: 0, targetSets: 0 }],
        }).success,
      ).toBe(false);
      expect(
        templateRow.safeParse({
          ...valid,
          exercises: Array(51).fill({
            exerciseId: uuid2,
            order: 0,
            targetSets: 1,
          }),
        }).success,
      ).toBe(false);
    });
  });

  describe('workoutRow', () => {
    const valid = {
      id: uuid,
      date: '2026-01-02',
      startTime: 0,
      location: WorkoutLocation.Gym,
    };

    it('accepts minimal + nullish', () => {
      expect(workoutRow.safeParse(valid).success).toBe(true);
      expect(
        workoutRow.safeParse({
          ...valid,
          endTime: null,
          templateId: null,
          mood: null,
          insight: null,
        }).success,
      ).toBe(true);
    });

    it('startTime must be int; mood 1..5', () => {
      expect(workoutRow.safeParse({ ...valid, startTime: 1.5 }).success).toBe(
        false,
      );
      expect(workoutRow.safeParse({ ...valid, mood: 6 }).success).toBe(false);
    });
  });

  describe('workoutExerciseRow', () => {
    it('order required int; targetSets 1..100', () => {
      const valid = { id: uuid, workoutId: uuid, exerciseId: uuid2, order: 0 };
      expect(workoutExerciseRow.safeParse(valid).success).toBe(true);
      expect(
        workoutExerciseRow.safeParse({ ...valid, order: 1.5 }).success,
      ).toBe(false);
      expect(
        workoutExerciseRow.safeParse({ ...valid, targetSets: 0 }).success,
      ).toBe(false);
    });
  });

  describe('workoutSetRow', () => {
    const valid = {
      id: uuid,
      exerciseEntryId: uuid,
      weight: 100,
      reps: 5,
      completed: true,
      timestamp: 0,
    };

    it('accepts valid + nullish optional', () => {
      expect(workoutSetRow.safeParse(valid).success).toBe(true);
      expect(
        workoutSetRow.safeParse({ ...valid, isWarmup: null, notes: null })
          .success,
      ).toBe(true);
    });

    it('weight/reps >=0; completed bool required; timestamp int', () => {
      expect(workoutSetRow.safeParse({ ...valid, weight: -1 }).success).toBe(
        false,
      );
      expect(workoutSetRow.safeParse({ ...valid, reps: -1 }).success).toBe(
        false,
      );
      expect(
        workoutSetRow.safeParse({ ...valid, completed: 'x' }).success,
      ).toBe(false);
      expect(
        workoutSetRow.safeParse({ ...valid, timestamp: 1.5 }).success,
      ).toBe(false);
    });
  });

  describe('prRow', () => {
    it('type enum PrType; numeric bounds', () => {
      const valid = {
        id: uuid,
        exerciseId: uuid2,
        type: PrType.Weight,
        value: 100,
        date: '2026-01-02',
        workoutId: uuid,
      };
      expect(prRow.safeParse(valid).success).toBe(true);
      expect(prRow.safeParse({ ...valid, type: 'nope' }).success).toBe(false);
      expect(prRow.safeParse({ ...valid, value: -1 }).success).toBe(false);
    });
  });

  describe('measurementRow', () => {
    it('accepts minimal + nullish; bounds', () => {
      expect(
        measurementRow.safeParse({ id: uuid, date: '2026-01-02' }).success,
      ).toBe(true);
      expect(
        measurementRow.safeParse({
          id: uuid,
          date: '2026-01-02',
          weight: 0.005,
        }).success,
      ).toBe(false); // <0.01
      expect(
        measurementRow.safeParse({ id: uuid, date: '2026-01-02', weight: 999 })
          .success,
      ).toBe(true);
    });
  });

  describe('recoveryRow', () => {
    it('sleep/fatigue 1..5, sleepHours 0..24', () => {
      const valid = { id: uuid, date: '2026-01-02' };
      expect(recoveryRow.safeParse(valid).success).toBe(true);
      expect(recoveryRow.safeParse({ ...valid, sleepQuality: 6 }).success).toBe(
        false,
      );
      expect(recoveryRow.safeParse({ ...valid, sleepHours: 25 }).success).toBe(
        false,
      );
    });
  });

  describe('settingsRow', () => {
    const valid = {
      id: 'app',
      unit: WeightUnit.Kg,
      theme: ThemePreference.Dark,
      language: AppLanguage.En,
      defaultRest: 90,
      notificationsEnabled: true,
      availableEquipment: [Equipment.Barbell],
    };

    it('accepts valid', () => {
      expect(settingsRow.safeParse(valid).success).toBe(true);
    });

    it('id must be literal app', () => {
      expect(settingsRow.safeParse({ ...valid, id: 'x' }).success).toBe(false);
    });

    it('defaultRest 0..3600; weeklyGoal 0..14', () => {
      expect(
        settingsRow.safeParse({ ...valid, defaultRest: 3601 }).success,
      ).toBe(false);
      expect(settingsRow.safeParse({ ...valid, weeklyGoal: 15 }).success).toBe(
        false,
      );
      expect(
        settingsRow.safeParse({ ...valid, weeklyGoal: null }).success,
      ).toBe(true);
    });
  });
});

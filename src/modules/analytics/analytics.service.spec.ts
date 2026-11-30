import { MuscleGroup, ExerciseCategory } from '../../common/enums/forge.enums';
import { isCardioExercise } from '../workouts/workout-rules';
import { e1rm, estimateCalories, AnalyticsService } from './analytics.service';

describe('analytics (B7 + B8)', () => {
  it('e1rm Epley; reps<=0 -> 0', () => {
    expect(e1rm(100, 0)).toBe(0);
    expect(e1rm(100, 1)).toBeCloseTo(100 * (1 + 1 / 30));
    expect(e1rm(100, 5)).toBeCloseTo(100 * (1 + 5 / 30));
  });

  it('estimateCalories rough 5/min + 0.04/kg volume', () => {
    expect(estimateCalories(0, 0)).toBe(0);
    expect(estimateCalories(60, 100)).toBe(Math.round(5 + 4));
    expect(estimateCalories(600, 500)).toBe(Math.round(50 + 20));
  });

  it('isCardioExercise muscleGroup OR category; null-safe', () => {
    expect(isCardioExercise({ muscleGroup: MuscleGroup.Cardio, category: ExerciseCategory.Compound })).toBe(true);
    expect(isCardioExercise({ muscleGroup: MuscleGroup.Chest, category: ExerciseCategory.Cardio })).toBe(true);
    expect(isCardioExercise({ muscleGroup: MuscleGroup.Chest, category: ExerciseCategory.Compound })).toBe(false);
    expect(isCardioExercise(undefined)).toBe(false);
  });

  it('computeWorkoutAggregate: completed only; B8 warm-up counted; secondary +50%; cardio separate', async () => {
    const entries = [{ id: 'e1', exerciseId: 'x', workoutId: 'w', position: 0 }];
    const sets = [
      { id: 's1', workoutExerciseId: 'e1', weight: 100, reps: 5, completed: true, isWarmup: false, durationMin: null },
      { id: 's2', workoutExerciseId: 'e1', weight: 100, reps: 5, completed: true, isWarmup: true, durationMin: null }, // warm-up counted
      { id: 's3', workoutExerciseId: 'e1', weight: 999, reps: 9, completed: false, isWarmup: false, durationMin: null }, // not completed excluded
    ];
    const ex = { id: 'x', muscleGroup: MuscleGroup.Chest, category: ExerciseCategory.Compound, secondaryMuscles: [MuscleGroup.Triceps] };
    const manager = {
      findOne: vi.fn(async () => ({ id: 'w', userId: 'u', date: '2026-01-02', durationSec: 60 })),
      find: vi.fn(async (_e: unknown, opts: { where: { workoutId?: string; workoutExerciseId?: unknown } }) =>
        opts.where.workoutId ? entries : sets,
      ),
      createQueryBuilder: vi.fn(() => ({
        withDeleted: () => ({ where: () => ({ getMany: async () => [ex] }) }),
      })),
    };
    const svc = new AnalyticsService({ manager } as never);
    const agg = await svc.computeWorkoutAggregate('u', 'w', manager as never);
    // two completed (one warm-up) * 500 = 1000
    expect(agg.totalVolume).toBe(1000);
    expect(agg.totalSets).toBe(2);
    expect(agg.muscleVolume[MuscleGroup.Chest]).toBe(1000);
    expect(agg.muscleVolume[MuscleGroup.Triceps]).toBe(500); // secondary +50%
    expect(agg.totalCardioMin).toBe(0);
  });
});

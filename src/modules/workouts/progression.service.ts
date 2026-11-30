import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Exercise } from '../exercises/entities/exercise.entity';
import { Workout } from './entities/workout.entity';
import { WorkoutExercise } from './entities/workout-exercise.entity';
import { WorkoutSet } from './entities/workout-set.entity';
import { e1rm } from '../analytics/analytics.service';
import { isCardioExercise } from './workout-rules';
import {
  computeProgressionSuggestion,
  ComputeOptions,
  ProgressionSuggestion,
  SessionSnapshot,
} from './progression';

@Injectable()
export class ProgressionService {
  constructor(@InjectRepository(Workout) private readonly workouts: Repository<Workout>) {}

  /** getExerciseSessionHistory khớp frontend: chỉ buổi đã kết thúc; non-warmup; completed; mới nhất trước. */
  async getExerciseSessionHistory(
    userId: string,
    exerciseId: string,
    excludeWorkoutId?: string,
    limit = 5,
  ): Promise<SessionSnapshot[]> {
    const m = this.workouts.manager;
    const entries = await m.find(WorkoutExercise, { where: { userId, exerciseId } });
    if (entries.length === 0) return [];
    const workouts = await m.find(Workout, { where: { id: In([...new Set(entries.map((e) => e.workoutId))]) } });
    const wMap = new Map(workouts.filter((w) => !w.deletedAt).map((w) => [w.id, w]));

    const rows = entries
      .map((e) => ({ entry: e, workout: wMap.get(e.workoutId) }))
      .filter((r) => r.workout && r.workout.endTime && !r.workout.deletedAt && r.workout.id !== excludeWorkoutId)
      .sort((a, b) => b.workout!.startTime.getTime() - a.workout!.startTime.getTime());

    const exercise = await m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id = :id', { id: exerciseId }).getOne();
    const cardio = isCardioExercise(exercise ?? undefined);

    const snapshots: SessionSnapshot[] = [];
    for (const r of rows) {
      if (snapshots.length >= limit) break;
      const sets = await m.find(WorkoutSet, { where: { workoutExerciseId: r.entry.id } });
      const working = sets.filter((s) => !s.isWarmup);
      const completed = working.filter((s) => s.completed);
      if (completed.length === 0) continue;
      const allSetsCompleted = completed.length === working.length && working.length > 0;

      if (cardio) {
        const workingMinutes = completed.map((s) => s.durationMin ?? 0);
        const totalMinutes = workingMinutes.reduce((a, x) => a + x, 0);
        if (totalMinutes <= 0) continue;
        snapshots.push({
          workoutId: r.workout!.id, date: r.workout!.date, startTime: r.workout!.startTime.getTime(),
          workingWeight: 0, workingSets: completed.length, workingReps: [], totalReps: 0, bestE1rm: 0,
          allSetsCompleted, workingMinutes, totalMinutes,
        });
        continue;
      }

      const workingWeight = Math.max(...completed.map((s) => s.weight));
      const atWorking = completed.filter((s) => s.weight >= workingWeight - 0.001);
      const workingReps = atWorking.map((s) => s.reps);
      const bestE1rm = Math.max(...completed.map((s) => e1rm(s.weight, s.reps)));
      snapshots.push({
        workoutId: r.workout!.id, date: r.workout!.date, startTime: r.workout!.startTime.getTime(),
        workingWeight, workingSets: atWorking.length, workingReps,
        totalReps: completed.reduce((a, s) => a + s.reps, 0), bestE1rm, allSetsCompleted,
        workingMinutes: [], totalMinutes: 0,
      });
    }
    return snapshots;
  }

  async getProgressionSuggestion(
    userId: string,
    exerciseId: string,
    excludeWorkoutId?: string,
    opts: ComputeOptions = {},
  ): Promise<ProgressionSuggestion> {
    const m = this.workouts.manager;
    const [exercise, history] = await Promise.all([
      m.createQueryBuilder(Exercise, 'e').withDeleted().where('e.id = :id', { id: exerciseId }).getOne(),
      this.getExerciseSessionHistory(userId, exerciseId, excludeWorkoutId, 5),
    ]);
    return computeProgressionSuggestion(
      exercise ? { muscleGroup: exercise.muscleGroup, category: exercise.category, equipment: exercise.equipment } : undefined,
      history,
      opts,
    );
  }
}

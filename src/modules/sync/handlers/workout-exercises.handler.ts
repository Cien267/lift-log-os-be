import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { ExercisesService } from '../../exercises/exercises.service';
import { WorkoutExercise } from '../../workouts/entities/workout-exercise.entity';
import { Workout } from '../../workouts/entities/workout.entity';
import { workoutExerciseRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { assertExercises, compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof workoutExerciseRow>;

@Injectable()
export class WorkoutExercisesHandler extends SoftDeleteHandler<Row> {
  readonly table = 'workoutExercises' as const;
  protected readonly entity = WorkoutExercise;

  constructor(private readonly exercises: ExercisesService) {
    super();
  }

  protected parse(raw: unknown): Row {
    return parseRow(workoutExerciseRow, raw);
  }

  protected async columns(manager: EntityManager, userId: string, row: Row) {
    // Buổi tập cha phải tồn tại và còn sống. Nếu đã bị xóa (ở thiết bị khác), bài tập con này bị bỏ.
    const parent = await manager.findOne(Workout, {
      where: { id: row.workoutId, userId },
    });
    if (!parent)
      throw new SyncRejection(
        'parent_missing',
        'Buổi tập không tồn tại hoặc đã bị xóa',
      );
    await assertExercises(this.exercises, manager, userId, [row.exerciseId]);
    return {
      workoutId: row.workoutId,
      exerciseId: row.exerciseId,
      // Giữ nguyên `order` của client (có thể có khoảng trống sau khi xóa bài), không đánh số lại.
      position: row.order,
      restPreset: row.restPreset ?? null,
      notes: row.notes ?? null,
      supersetGroup: row.supersetGroup ?? null,
      targetSets: row.targetSets ?? null,
    };
  }

  protected async afterWrite(
    manager: EntityManager,
    _userId: string,
    row: Row,
  ): Promise<void> {
    // exerciseId của set được lặp lại từ bài tập cha: nếu cha đổi bài thì các set phải theo.
    await manager.query(
      `UPDATE workout_sets SET exercise_id = $2::uuid, updated_at = now()
        WHERE workout_exercise_id = $1::uuid AND exercise_id <> $2::uuid`,
      [row.id, row.exerciseId],
    );
  }

  protected async cascadeDelete(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    await manager.query(
      `UPDATE workout_sets SET deleted_at = now(), updated_at = now()
        WHERE workout_exercise_id = $1 AND deleted_at IS NULL`,
      [id],
    );
  }

  protected toData(e: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: e.id,
      workoutId: e.workoutId,
      exerciseId: e.exerciseId,
      order: e.position,
      restPreset: e.restPreset,
      notes: e.notes,
      supersetGroup: e.supersetGroup,
      targetSets: e.targetSets,
    });
  }
}

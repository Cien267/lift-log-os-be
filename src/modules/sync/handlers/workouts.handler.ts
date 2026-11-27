import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { WorkoutTemplate } from '../../templates/entities/workout-template.entity';
import { Workout } from '../../workouts/entities/workout.entity';
import {
  assertInsightSize,
  assertValidTimes,
  assertValidWorkoutDate,
  roundTo,
} from '../../workouts/workout-rules';
import { workoutRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type WorkoutRow = z.infer<typeof workoutRow>;

@Injectable()
export class WorkoutsHandler extends SoftDeleteHandler<WorkoutRow> {
  readonly table = 'workouts' as const;
  protected readonly entity = Workout;

  protected parse(raw: unknown): WorkoutRow {
    return parseRow(workoutRow, raw);
  }

  protected async columns(
    manager: EntityManager,
    userId: string,
    row: WorkoutRow,
  ) {
    assertValidWorkoutDate(row.date);
    const startTime = new Date(row.startTime);
    const endTime = row.endTime != null ? new Date(row.endTime) : null;
    assertValidTimes(startTime, endTime, row.durationSec ?? null);
    assertInsightSize(row.insight);

    if (row.templateId) {
      // Template phải của chính user (kể cả đã xóa mềm: lịch sử vẫn được trỏ tới nó).
      const owned = await manager
        .createQueryBuilder(WorkoutTemplate, 't')
        .withDeleted()
        .where('t.id = :id AND t.userId = :userId', {
          id: row.templateId,
          userId,
        })
        .getExists();
      if (!owned)
        throw new SyncRejection('reference_missing', 'Template không tồn tại');
    }

    return {
      name: row.name || null,
      date: row.date,
      startTime,
      endTime,
      durationSec:
        row.durationSec ??
        (endTime
          ? Math.floor((endTime.getTime() - startTime.getTime()) / 1000)
          : null),
      location: row.location,
      templateId: row.templateId ?? null,
      notes: row.notes ?? null,
      mood: row.mood ?? null,
      energyLevel: row.energyLevel ?? null,
      // Số liệu client đã tính ở finishWorkout được giữ nguyên để hai bên khớp nhau.
      totalVolume: roundTo(row.totalVolume ?? 0, 2),
      totalCardioMin: roundTo(row.totalCardioMin ?? 0, 2),
      estimatedCalories: row.estimatedCalories ?? null,
      insight: row.insight ?? null,
    };
  }

  protected async cascadeDelete(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    await manager.query(
      `UPDATE workout_sets SET deleted_at = now(), updated_at = now()
        WHERE deleted_at IS NULL
          AND workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id = $1)`,
      [id],
    );
    await manager.query(
      `UPDATE workout_exercises SET deleted_at = now(), updated_at = now()
        WHERE workout_id = $1 AND deleted_at IS NULL`,
      [id],
    );
  }

  protected toData(w: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: w.id,
      date: w.date,
      startTime: (w.startTime as Date).getTime(),
      endTime: w.endTime ? (w.endTime as Date).getTime() : undefined,
      durationSec: w.durationSec,
      location: w.location,
      templateId: w.templateId,
      name: w.name,
      notes: w.notes,
      mood: w.mood,
      energyLevel: w.energyLevel,
      totalVolume: w.totalVolume,
      totalCardioMin: w.totalCardioMin,
      estimatedCalories: w.estimatedCalories,
      insight: w.insight,
    });
  }
}

import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { WorkoutExercise } from '../../workouts/entities/workout-exercise.entity';
import { WorkoutSet } from '../../workouts/entities/workout-set.entity';
import {
  assertPlausibleTimestamp,
  roundTo,
} from '../../workouts/workout-rules';
import { workoutSetRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof workoutSetRow>;

@Injectable()
export class WorkoutSetsHandler extends SoftDeleteHandler<Row> {
  readonly table = 'workoutSets' as const;
  protected readonly entity = WorkoutSet;

  protected parse(raw: unknown): Row {
    return parseRow(workoutSetRow, raw);
  }

  protected async columns(manager: EntityManager, userId: string, row: Row) {
    const entry = await manager.findOne(WorkoutExercise, {
      where: { id: row.exerciseEntryId, userId },
    });
    if (!entry)
      throw new SyncRejection(
        'parent_missing',
        'Bài tập trong buổi tập không tồn tại hoặc đã bị xóa',
      );

    const performedAt = new Date(row.timestamp);
    try {
      assertPlausibleTimestamp(performedAt, 'timestamp');
    } catch {
      throw new SyncRejection(
        'invalid',
        'timestamp: nằm ngoài khoảng thời gian hợp lệ',
      );
    }

    // Làm tròn theo độ chính xác của cột trong DB, và làm tròn TRƯỚC khi so sánh với dòng đã lưu,
    // để gửi lại cùng giá trị không bị coi là thay đổi.
    return {
      workoutExerciseId: entry.id,
      exerciseId: entry.exerciseId, // luôn trùng bài tập cha
      weight: roundTo(row.weight, 2),
      reps: Math.round(row.reps),
      durationMin: row.durationMin == null ? null : roundTo(row.durationMin, 2),
      rir: row.rir == null ? null : Math.round(row.rir),
      rpe: row.rpe == null ? null : roundTo(row.rpe, 1),
      restTime: row.restTime == null ? null : Math.round(row.restTime),
      completed: row.completed,
      isWarmup: row.isWarmup ?? false,
      notes: row.notes ?? null,
      performedAt,
    };
  }

  protected toData(s: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: s.id,
      exerciseEntryId: s.workoutExerciseId,
      weight: s.weight,
      reps: s.reps,
      durationMin: s.durationMin,
      rir: s.rir,
      rpe: s.rpe,
      restTime: s.restTime,
      completed: s.completed,
      isWarmup: s.isWarmup,
      notes: s.notes,
      timestamp: (s.performedAt as Date).getTime(),
    });
  }
}

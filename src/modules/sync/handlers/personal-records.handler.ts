import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { ExercisesService } from '../../exercises/exercises.service';
import { PersonalRecord } from '../../records/entities/personal-record.entity';
import { Workout } from '../../workouts/entities/workout.entity';
import { roundTo } from '../../workouts/workout-rules';
import { prRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import {
  assertCalendarDate,
  assertExercises,
  compact,
  parseRow,
} from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof prRow>;

@Injectable()
export class PersonalRecordsHandler extends SoftDeleteHandler<Row> {
  readonly table = 'prs' as const;
  protected readonly entity = PersonalRecord;

  constructor(private readonly exercises: ExercisesService) {
    super();
  }

  protected parse(raw: unknown): Row {
    return parseRow(prRow, raw);
  }

  protected async columns(manager: EntityManager, userId: string, row: Row) {
    assertCalendarDate(row.date);
    await assertExercises(this.exercises, manager, userId, [row.exerciseId]);
    // Buổi tập phải là của user. Đã xóa mềm cũng chấp nhận (PR không cần chặn theo trạng thái đó).
    const workoutExists = await manager
      .createQueryBuilder(Workout, 'w')
      .withDeleted()
      .where('w.id = :id AND w.userId = :userId', { id: row.workoutId, userId })
      .getExists();
    if (!workoutExists)
      throw new SyncRejection('reference_missing', 'Buổi tập không tồn tại');
    return {
      exerciseId: row.exerciseId,
      type: row.type,
      value: roundTo(row.value, 2),
      weight: row.weight == null ? null : roundTo(row.weight, 2),
      reps: row.reps == null ? null : Math.round(row.reps),
      date: row.date,
      workoutId: row.workoutId,
    };
  }

  protected toData(p: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: p.id,
      exerciseId: p.exerciseId,
      type: p.type,
      value: p.value,
      weight: p.weight,
      reps: p.reps,
      date: p.date,
      workoutId: p.workoutId,
    });
  }
}

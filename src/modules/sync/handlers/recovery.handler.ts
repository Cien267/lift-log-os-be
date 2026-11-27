import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { RecoveryLog } from '../../recovery/entities/recovery-log.entity';
import { roundTo } from '../../workouts/workout-rules';
import { recoveryRow } from '../schemas/row-schemas';
import { assertCalendarDate, compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof recoveryRow>;

/** Mỗi ngày chỉ có tối đa một bản ghi hồi phục: gửi bản thứ hai cùng ngày sẽ bị từ chối (duplicate). */
@Injectable()
export class RecoveryHandler extends SoftDeleteHandler<Row> {
  readonly table = 'recovery' as const;
  protected readonly entity = RecoveryLog;

  protected parse(raw: unknown): Row {
    return parseRow(recoveryRow, raw);
  }

  protected columns(_manager: EntityManager, _userId: string, row: Row) {
    assertCalendarDate(row.date);
    return Promise.resolve({
      date: row.date,
      sorenessByGroup: row.sorenessByGroup ?? null,
      sleepHours: row.sleepHours == null ? null : roundTo(row.sleepHours, 1),
      sleepQuality:
        row.sleepQuality == null ? null : Math.round(row.sleepQuality),
      fatigue: row.fatigue == null ? null : Math.round(row.fatigue),
      notes: row.notes ?? null,
    });
  }

  protected toData(r: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: r.id,
      date: r.date,
      sorenessByGroup: r.sorenessByGroup,
      sleepHours: r.sleepHours,
      sleepQuality: r.sleepQuality,
      fatigue: r.fatigue,
      notes: r.notes,
    });
  }
}

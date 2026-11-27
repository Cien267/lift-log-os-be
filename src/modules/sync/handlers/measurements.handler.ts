import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { BodyMeasurement } from '../../body/entities/body-measurement.entity';
import { roundTo } from '../../workouts/workout-rules';
import { measurementRow } from '../schemas/row-schemas';
import { assertCalendarDate, compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof measurementRow>;
const r1 = (value: number | null | undefined) =>
  value == null ? null : roundTo(value, 1);

@Injectable()
export class MeasurementsHandler extends SoftDeleteHandler<Row> {
  readonly table = 'measurements' as const;
  protected readonly entity = BodyMeasurement;

  protected parse(raw: unknown): Row {
    return parseRow(measurementRow, raw);
  }

  protected columns(_manager: EntityManager, _userId: string, row: Row) {
    assertCalendarDate(row.date);
    return Promise.resolve({
      date: row.date,
      weight: row.weight == null ? null : roundTo(row.weight, 2),
      height: r1(row.height),
      bodyFat: r1(row.bodyFat),
      chest: r1(row.chest),
      waist: r1(row.waist),
      arm: r1(row.arm),
      thigh: r1(row.thigh),
      shoulder: r1(row.shoulder),
      hip: r1(row.hip),
      notes: row.notes ?? null,
    });
  }

  protected toData(m: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: m.id,
      date: m.date,
      weight: m.weight,
      height: m.height,
      bodyFat: m.bodyFat,
      chest: m.chest,
      waist: m.waist,
      arm: m.arm,
      thigh: m.thigh,
      shoulder: m.shoulder,
      hip: m.hip,
      notes: m.notes,
    });
  }
}

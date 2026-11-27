import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { EntityManager, In, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { ExercisesService } from '../../exercises/exercises.service';
import { TemplateExercise } from '../../templates/entities/template-exercise.entity';
import { WorkoutTemplate } from '../../templates/entities/workout-template.entity';
import { templateRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { assertExercises, compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type TemplateRow = z.infer<typeof templateRow>;

const childKey = (item: {
  position: number;
  exerciseId: string;
  targetSets: number;
  targetRepsMin?: number | null;
  targetRepsMax?: number | null;
  restPreset?: number | null;
  supersetGroup?: number | null;
}) =>
  JSON.stringify([
    item.position,
    item.exerciseId,
    item.targetSets,
    item.targetRepsMin ?? null,
    item.targetRepsMax ?? null,
    item.restPreset ?? null,
    item.supersetGroup ?? null,
  ]);

/** Template là một khối (như Dexie): danh sách bài tập nằm trong chính dòng template. */
@Injectable()
export class TemplatesHandler extends SoftDeleteHandler<TemplateRow> {
  readonly table = 'templates' as const;
  protected readonly entity = WorkoutTemplate;

  constructor(private readonly exercises: ExercisesService) {
    super();
  }

  protected parse(raw: unknown): TemplateRow {
    return parseRow(templateRow, raw);
  }

  protected async columns(
    manager: EntityManager,
    userId: string,
    row: TemplateRow,
  ) {
    row.exercises.forEach((item, index) => {
      if (
        item.targetRepsMin != null &&
        item.targetRepsMax != null &&
        item.targetRepsMin > item.targetRepsMax
      ) {
        throw new SyncRejection(
          'invalid',
          `exercises.${index}: targetRepsMin lớn hơn targetRepsMax`,
        );
      }
    });
    await assertExercises(
      this.exercises,
      manager,
      userId,
      row.exercises.map((item) => item.exerciseId),
    );
    return {
      name: row.name,
      description: row.description ?? null,
      location: row.location,
      position: row.order ?? 0,
    };
  }

  protected async afterWrite(
    manager: EntityManager,
    userId: string,
    row: TemplateRow,
    changed: boolean,
  ): Promise<void> {
    const wanted = row.exercises.map((item) => ({
      exerciseId: item.exerciseId,
      position: item.order,
      targetSets: item.targetSets,
      targetRepsMin: item.targetRepsMin ?? null,
      targetRepsMax: item.targetRepsMax ?? null,
      restPreset: item.restPreset ?? null,
      supersetGroup: item.supersetGroup ?? null,
    }));
    const existing = await manager.find(TemplateExercise, {
      where: { templateId: row.id },
    });
    if (
      JSON.stringify(existing.map(childKey).sort()) ===
      JSON.stringify(wanted.map(childKey).sort())
    ) {
      return;
    }

    await manager.delete(TemplateExercise, { templateId: row.id });
    if (wanted.length > 0) {
      await manager.insert(
        TemplateExercise,
        wanted.map((item) => ({
          id: randomUUID(),
          userId,
          templateId: row.id,
          ...item,
        })),
      );
    }
    if (!changed)
      await manager.update(
        WorkoutTemplate,
        { id: row.id },
        { updatedAt: new Date() },
      );
  }

  protected async cascadeDelete(
    manager: EntityManager,
    id: string,
  ): Promise<void> {
    await manager.query(
      `UPDATE template_exercises SET deleted_at = now(), updated_at = now()
        WHERE template_id = $1 AND deleted_at IS NULL`,
      [id],
    );
  }

  protected toData(entity: ObjectLiteral): Record<string, unknown> {
    return this.build(entity, []);
  }

  protected async toDataMap(manager: EntityManager, rows: ObjectLiteral[]) {
    const children = rows.length
      ? await manager.find(TemplateExercise, {
          where: { templateId: In(rows.map((row) => row.id as string)) },
          order: { position: 'ASC', id: 'ASC' },
        })
      : [];
    const byTemplate = new Map<string, TemplateExercise[]>();
    for (const child of children) {
      byTemplate.set(child.templateId, [
        ...(byTemplate.get(child.templateId) ?? []),
        child,
      ]);
    }
    return new Map(
      rows.map((row) => [
        row.id as string,
        this.build(row, byTemplate.get(row.id as string) ?? []),
      ]),
    );
  }

  private build(
    template: ObjectLiteral,
    children: TemplateExercise[],
  ): Record<string, unknown> {
    return compact({
      id: template.id,
      name: template.name,
      description: template.description,
      location: template.location,
      exercises: children.map((child) =>
        compact({
          exerciseId: child.exerciseId,
          order: child.position,
          targetSets: child.targetSets,
          targetRepsMin: child.targetRepsMin,
          targetRepsMax: child.targetRepsMax,
          restPreset: child.restPreset,
          supersetGroup: child.supersetGroup,
        }),
      ),
      order: template.position,
      createdAt: (template.createdAt as Date).getTime(),
      updatedAt: (template.updatedAt as Date).getTime(),
    });
  }
}

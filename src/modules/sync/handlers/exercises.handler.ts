import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { dbValues } from '../../../common/database/db-values';
import { Exercise } from '../../exercises/entities/exercise.entity';
import { SYNC_MAX_CUSTOM_EXERCISES } from '../constants/sync.constants';
import { exerciseRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { columnsEqual, compact, nonEmpty, parseRow } from '../sync-utils';
import { PullChange, SyncHandler } from './sync-handler';

/**
 * Bài tập: client chỉ được ghi bài tự tạo (custom). Bài hệ thống chỉ đi một chiều từ server xuống
 * (do admin quản lý), nên cả bài hệ thống lẫn bài của user đều xuất hiện trong lần kéo.
 */
@Injectable()
export class ExercisesHandler implements SyncHandler {
  readonly table = 'exercises' as const;

  async upsert(
    manager: EntityManager,
    userId: string,
    raw: unknown,
  ): Promise<void> {
    const row = parseRow(exerciseRow, raw);
    if (row.custom !== true) {
      throw new SyncRejection(
        'forbidden',
        'Chỉ bài tập tự tạo (custom) mới được đồng bộ từ client',
      );
    }
    if (row.secondaryMuscles?.includes(row.muscleGroup)) {
      throw new SyncRejection(
        'invalid',
        'secondaryMuscles: không được trùng nhóm cơ chính',
      );
    }

    const existing = await manager
      .createQueryBuilder(Exercise, 'e')
      .withDeleted()
      .where('e.id = :id', { id: row.id })
      .getOne();
    // Gồm cả trường hợp id trùng với bài hệ thống (userId = null).
    if (existing && existing.userId !== userId) {
      throw new SyncRejection('id_taken', 'Id này đã được sử dụng');
    }

    const columns = {
      name: row.name,
      muscleGroup: row.muscleGroup,
      secondaryMuscles: row.secondaryMuscles ?? [],
      equipment: row.equipment,
      category: row.category,
      aliases: row.aliases ?? [],
      guideImage: row.guideImage ?? null,
    };

    if (!existing) {
      const count = await manager.countBy(Exercise, { userId });
      if (count >= SYNC_MAX_CUSTOM_EXERCISES) {
        throw new SyncRejection(
          'quota',
          `Đã đạt giới hạn ${SYNC_MAX_CUSTOM_EXERCISES} bài tập tự tạo`,
        );
      }
      await manager.insert(
        Exercise,
        dbValues({ id: row.id, userId, ...columns }),
      );
      return;
    }
    if (existing.deletedAt !== null || !columnsEqual(existing, columns)) {
      await manager.update(
        Exercise,
        { id: row.id },
        dbValues({ ...columns, deletedAt: null, updatedAt: new Date() }),
      );
    }
  }

  /**
   * Các bài thay thế tham chiếu lẫn nhau (kể cả vòng A ↔ B), nên chỉ nối liên kết sau khi mọi bài
   * trong lô đã được ghi. Id không tồn tại hoặc không được phép dùng sẽ bị bỏ qua.
   */
  async afterBatch(
    manager: EntityManager,
    userId: string,
    rows: unknown[],
  ): Promise<void> {
    for (const raw of rows) {
      const row = exerciseRow.parse(raw);
      if (row.substituteIds == null) continue;

      const found: { id: string }[] = await manager.query(
        `SELECT id FROM exercises
          WHERE id = ANY($1::uuid[]) AND id <> $2::uuid AND deleted_at IS NULL
            AND (user_id IS NULL OR user_id = $3::uuid)`,
        [row.substituteIds, row.id, userId],
      );
      const wanted = found.map((item) => item.id);
      const currentRows: { substitute_id: string }[] = await manager.query(
        'SELECT substitute_id FROM exercise_substitutes WHERE exercise_id = $1',
        [row.id],
      );
      const current = currentRows.map((item) => item.substitute_id);
      const toAdd = wanted.filter((id) => !current.includes(id));
      const toRemove = current.filter((id) => !wanted.includes(id));
      if (toAdd.length === 0 && toRemove.length === 0) continue;

      if (toRemove.length > 0) {
        await manager.query(
          'DELETE FROM exercise_substitutes WHERE exercise_id = $1 AND substitute_id = ANY($2::uuid[])',
          [row.id, toRemove],
        );
      }
      if (toAdd.length > 0) {
        await manager.query(
          `INSERT INTO exercise_substitutes (exercise_id, substitute_id)
           SELECT $1::uuid, x FROM unnest($2::uuid[]) AS x ON CONFLICT DO NOTHING`,
          [row.id, toAdd],
        );
      }
      // Đổi riêng danh sách thay thế cũng phải hiện ra ở lần kéo của thiết bị khác.
      await manager.query(
        'UPDATE exercises SET updated_at = now() WHERE id = $1',
        [row.id],
      );
    }
  }

  async remove(
    manager: EntityManager,
    userId: string,
    id: string,
  ): Promise<void> {
    // Điều kiện userId khiến bài hệ thống và bài của người khác thành no-op.
    await manager.softDelete(Exercise, { id, userId });
  }

  async load(
    manager: EntityManager,
    userId: string,
    ids: string[],
  ): Promise<Map<string, PullChange>> {
    const out = new Map<string, PullChange>();
    if (ids.length === 0) return out;

    const rows = await manager
      .createQueryBuilder(Exercise, 'e')
      .withDeleted()
      .where('e.id IN (:...ids)', { ids })
      .andWhere('(e.userId = :userId OR e.userId IS NULL)', { userId })
      .getMany();
    const live = rows.filter((row) => !row.deletedAt).map((row) => row.id);

    const subs = new Map<string, string[]>();
    if (live.length > 0) {
      const links: { exercise_id: string; substitute_id: string }[] =
        await manager.query(
          `SELECT s.exercise_id, s.substitute_id
           FROM exercise_substitutes s
           JOIN exercises e ON e.id = s.substitute_id
          WHERE s.exercise_id = ANY($1::uuid[]) AND e.deleted_at IS NULL
          ORDER BY lower(e.name), e.id`,
          [live],
        );
      for (const link of links) {
        subs.set(link.exercise_id, [
          ...(subs.get(link.exercise_id) ?? []),
          link.substitute_id,
        ]);
      }
    }

    for (const row of rows) {
      out.set(
        row.id,
        row.deletedAt
          ? { table: this.table, op: 'delete', id: row.id }
          : {
              table: this.table,
              op: 'upsert',
              data: compact({
                id: row.id,
                name: row.name,
                muscleGroup: row.muscleGroup,
                secondaryMuscles: nonEmpty(row.secondaryMuscles),
                equipment: row.equipment,
                category: row.category,
                aliases: nonEmpty(row.aliases),
                substituteIds: nonEmpty(subs.get(row.id)),
                custom: row.userId !== null ? true : undefined,
                guideImage: row.guideImage,
              }),
            },
      );
    }
    return out;
  }
}

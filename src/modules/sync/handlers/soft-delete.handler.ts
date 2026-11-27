import { EntityManager, EntityTarget, ObjectLiteral } from 'typeorm';
import { dbValues } from '../../../common/database/db-values';
import { SyncTable } from '../constants/sync.constants';
import { SyncRejection } from '../sync-rejection';
import { columnsEqual } from '../sync-utils';
import { PullChange, SyncHandler } from './sync-handler';

/**
 * Khung chung cho các bảng có userId + xóa mềm. Lớp con chỉ cần nói: parse dòng thế nào, map sang
 * cột nào (kèm kiểm tra tham chiếu), và dựng lại dòng Dexie ra sao.
 */
export abstract class SoftDeleteHandler<
  Row extends { id: string },
> implements SyncHandler {
  abstract readonly table: SyncTable;
  protected abstract readonly entity: EntityTarget<ObjectLiteral>;

  protected abstract parse(raw: unknown): Row;
  protected abstract columns(
    manager: EntityManager,
    userId: string,
    row: Row,
  ): Promise<Record<string, unknown>>;
  protected abstract toData(entity: ObjectLiteral): Record<string, unknown>;

  /** Chạy sau khi dòng đã được ghi (ví dụ ghi các dòng con). `changed` = các cột của dòng cha có đổi. */
  protected afterWrite(
    _manager: EntityManager,
    _userId: string,
    _row: Row,
    _changed: boolean,
  ): Promise<void> {
    return Promise.resolve();
  }

  protected cascadeDelete(_manager: EntityManager, _id: string): Promise<void> {
    return Promise.resolve();
  }

  protected toDataMap(
    _manager: EntityManager,
    rows: ObjectLiteral[],
  ): Promise<Map<string, Record<string, unknown>>> {
    return Promise.resolve(
      new Map(rows.map((row) => [row.id as string, this.toData(row)])),
    );
  }

  async upsert(
    manager: EntityManager,
    userId: string,
    raw: unknown,
  ): Promise<void> {
    const row = this.parse(raw);
    const existing = await manager
      .createQueryBuilder(this.entity, 'e')
      .withDeleted()
      .where('e.id = :id', { id: row.id })
      .getOne();
    // Id đã thuộc về người khác: từ chối, không cập nhật và không tiết lộ gì thêm.
    if (existing && existing.userId !== userId) {
      throw new SyncRejection('id_taken', 'Id này đã được sử dụng');
    }

    const columns = await this.columns(manager, userId, row);
    if (!existing) {
      // insert, không phải save: save() sẽ UPDATE đè lên dữ liệu của người khác nếu trùng id.
      await manager.insert(
        this.entity,
        dbValues({ id: row.id, userId, ...columns }),
      );
      await this.afterWrite(manager, userId, row, true);
      return;
    }

    const changed =
      existing.deletedAt !== null || !columnsEqual(existing, columns);
    if (changed) {
      await manager.update(
        this.entity,
        { id: row.id },
        dbValues({ ...columns, deletedAt: null, updatedAt: new Date() }),
      );
    }
    await this.afterWrite(manager, userId, row, changed);
  }

  async remove(
    manager: EntityManager,
    userId: string,
    id: string,
  ): Promise<void> {
    const existing = await manager
      .createQueryBuilder(this.entity, 'e')
      .where('e.id = :id AND e.userId = :userId', { id, userId })
      .getOne();
    if (!existing) return;
    await manager.softDelete(this.entity, { id });
    await this.cascadeDelete(manager, id);
  }

  async load(
    manager: EntityManager,
    userId: string,
    ids: string[],
  ): Promise<Map<string, PullChange>> {
    const out = new Map<string, PullChange>();
    if (ids.length === 0) return out;

    const rows = await manager
      .createQueryBuilder(this.entity, 'e')
      .withDeleted()
      .where('e.userId = :userId AND e.id IN (:...ids)', { userId, ids })
      .getMany();
    const live = rows.filter((row) => !row.deletedAt);
    const data = await this.toDataMap(manager, live);
    for (const row of rows) {
      const id = row.id as string;
      out.set(
        id,
        row.deletedAt
          ? { table: this.table, op: 'delete', id }
          : {
              table: this.table,
              op: 'upsert',
              data: data.get(id) as Record<string, unknown>,
            },
      );
    }
    return out;
  }
}

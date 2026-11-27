import { EntityManager } from 'typeorm';
import { SyncTable } from '../constants/sync.constants';

export type PullChange =
  | { table: SyncTable; op: 'upsert'; data: Record<string, unknown> }
  | { table: SyncTable; op: 'delete'; id: string };

/** Mỗi bảng của Dexie có một handler: nhận dòng từ client, và dựng lại dòng cho client. */
export interface SyncHandler {
  readonly table: SyncTable;
  /** Ghi (tạo hoặc cập nhật) một dòng. Idempotent: gửi lại cùng dữ liệu không đổi gì. */
  upsert(manager: EntityManager, userId: string, raw: unknown): Promise<void>;
  /** Xóa mềm. Idempotent: dòng không tồn tại, đã xóa, hoặc của người khác đều là no-op. */
  remove(manager: EntityManager, userId: string, id: string): Promise<void>;
  /** Chạy một lần sau khi mọi upsert của lô đã xong (dùng cho quan hệ tham chiếu chéo). */
  afterBatch?(
    manager: EntityManager,
    userId: string,
    rows: unknown[],
  ): Promise<void>;
  /** Dựng lại các dòng (dạng Dexie) cho client kéo về. */
  load(
    manager: EntityManager,
    userId: string,
    ids: string[],
  ): Promise<Map<string, PullChange>>;
}

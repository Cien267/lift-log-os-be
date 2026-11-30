import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { z } from 'zod';
import { isUniqueViolation } from '../../common/database/unique-violation';
import {
  SYNC_TABLE_RANK,
  SYNC_TABLES,
  SyncTable,
} from './constants/sync.constants';
import { ExercisesHandler } from './handlers/exercises.handler';
import { MeasurementsHandler } from './handlers/measurements.handler';
import { NotificationsHandler } from './handlers/notifications.handler';
import { PersonalRecordsHandler } from './handlers/personal-records.handler';
import { RecoveryHandler } from './handlers/recovery.handler';
import { SettingsHandler } from './handlers/settings.handler';
import { PullChange, SyncHandler } from './handlers/sync-handler';
import { TemplatesHandler } from './handlers/templates.handler';
import { WorkoutExercisesHandler } from './handlers/workout-exercises.handler';
import { WorkoutSetsHandler } from './handlers/workout-sets.handler';
import { WorkoutsHandler } from './handlers/workouts.handler';
import { RejectionCode, SyncRejection } from './sync-rejection';
import { ChangeResult, PushResponse } from './sync.types';

const envelope = z.object({
  table: z.enum(SYNC_TABLES),
  op: z.enum(['upsert', 'delete']),
  id: z.string().max(64).optional(),
  data: z.unknown().optional(),
});

interface ParsedChange {
  index: number;
  table: SyncTable;
  op: 'upsert' | 'delete';
  id: string;
  data?: unknown;
}

interface Cursor {
  ts: string;
  rank: number;
  id: string;
}

const START_CURSOR: Cursor = { ts: '-infinity', rank: 0, id: '' };
const cursorSchema = z.object({
  ts: z
    .string()
    .regex(/^(-infinity|\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z)$/),
  rank: z.number().int().min(0).max(20),
  id: z.string().max(64),
});

const encodeCursor = (cursor: Cursor) =>
  Buffer.from(JSON.stringify(cursor)).toString('base64url');

function decodeCursor(raw: string): Cursor {
  try {
    return cursorSchema.parse(
      JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')),
    );
  } catch {
    throw new BadRequestException('cursor không hợp lệ');
  }
}

/**
 * Câu truy vấn "đầu mối thay đổi": mỗi bảng đóng góp (bảng, id, thời điểm cập nhật) của các dòng thuộc
 * về user, rồi xếp theo (ts, rank, id). Dùng updated_at vì mọi đường ghi (REST lẫn đồng bộ) đều cập nhật
 * nó, kể cả khi xóa mềm. Mỗi nhánh tự lọc theo con trỏ và tự giới hạn (LIMIT) để tận dụng index
 * (user_id, updated_at): chỉ đọc tối đa `limit` dòng mỗi bảng thay vì cả lịch sử.
 */
const branch = (
  tbl: string,
  rank: number,
  from: string,
  idExpr: string,
  where: string,
  ts = 'updated_at',
) =>
  `(SELECT '${tbl}'::text AS tbl, ${rank}::int AS rank, ${idExpr}::text AS id, ${ts} AS ts
      FROM ${from}
     WHERE ${where} AND ${ts} >= $3::timestamptz
       AND ${ts} < now() - make_interval(secs => $2::double precision)
       AND (${ts}, ${rank}, ${idExpr}::text) > ($3::timestamptz, $4::int, $5::text)
     ORDER BY ts, id
     LIMIT $6::int)`;

const HEADS_SQL = `
SELECT tbl, rank, id, to_char(ts AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS ts_text
  FROM (
    ${branch('exercises', SYNC_TABLE_RANK.exercises, 'exercises', 'id', '(user_id = $1::uuid OR user_id IS NULL)')}
    UNION ALL ${branch('templates', SYNC_TABLE_RANK.templates, 'workout_templates', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('workouts', SYNC_TABLE_RANK.workouts, 'workouts', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('workoutExercises', SYNC_TABLE_RANK.workoutExercises, 'workout_exercises', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('workoutSets', SYNC_TABLE_RANK.workoutSets, 'workout_sets', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('prs', SYNC_TABLE_RANK.prs, 'personal_records', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('measurements', SYNC_TABLE_RANK.measurements, 'body_measurements', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('recovery', SYNC_TABLE_RANK.recovery, 'recovery_logs', 'id', 'user_id = $1::uuid')}
    UNION ALL ${branch('settings', SYNC_TABLE_RANK.settings, 'user_settings us JOIN users u ON u.id = us.user_id', "'app'", 'us.user_id = $1::uuid', 'GREATEST(us.updated_at, u.updated_at)')}
    UNION ALL ${branch('notifications', SYNC_TABLE_RANK.notifications, 'notifications', 'id', 'user_id = $1::uuid')}
  ) h
 WHERE (ts, rank, id) > ($3::timestamptz, $4::int, $5::text)
 ORDER BY ts, rank, id
 LIMIT $6::int`;

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);
  private readonly handlers: Map<SyncTable, SyncHandler>;

  constructor(
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    exercises: ExercisesHandler,
    templates: TemplatesHandler,
    workouts: WorkoutsHandler,
    workoutExercises: WorkoutExercisesHandler,
    workoutSets: WorkoutSetsHandler,
    prs: PersonalRecordsHandler,
    measurements: MeasurementsHandler,
    recovery: RecoveryHandler,
    settings: SettingsHandler,
    notifications: NotificationsHandler,
  ) {
    this.handlers = new Map<SyncTable, SyncHandler>(
      [
        exercises,
        templates,
        workouts,
        workoutExercises,
        workoutSets,
        prs,
        measurements,
        recovery,
        settings,
        notifications,
      ].map((handler) => [handler.table, handler]),
    );
  }

  // ================= Đẩy thay đổi lên =================

  async push(userId: string, rawChanges: unknown[]): Promise<PushResponse> {
    const results: ChangeResult[] = Array.from({ length: rawChanges.length });
    const parsed: ParsedChange[] = [];

    rawChanges.forEach((raw, index) => {
      const env = envelope.safeParse(raw);
      if (!env.success) {
        results[index] = {
          table: null,
          id: null,
          status: 'rejected',
          code: 'invalid',
          message: 'Thay đổi sai định dạng',
        };
        return;
      }
      const { table, op, id, data } = env.data;
      const rowId =
        op === 'delete'
          ? id
          : data &&
              typeof data === 'object' &&
              typeof (data as { id?: unknown }).id === 'string'
            ? (data as { id: string }).id
            : undefined;
      if (!rowId) {
        results[index] = {
          table,
          id: null,
          status: 'rejected',
          code: 'invalid',
          message: 'Thiếu id',
        };
        return;
      }
      parsed.push({ index, table, op, id: rowId, data });
    });

    // Cùng một dòng xuất hiện nhiều lần trong lô: chỉ thay đổi cuối cùng có hiệu lực.
    const key = (change: ParsedChange) => `${change.table}:${change.id}`;
    const lastIndex = new Map<string, number>();
    parsed.forEach((change) => lastIndex.set(key(change), change.index));
    const effective = parsed.filter((change) => {
      if (lastIndex.get(key(change)) === change.index) return true;
      results[change.index] = {
        table: change.table,
        id: change.id,
        status: 'superseded',
      };
      return false;
    });

    await this.dataSource.transaction(async (manager) => {
      // Tuần tự hóa các lần đẩy của cùng một user (tránh hai thiết bị ghi đan xen gây deadlock).
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `sync-push:${userId}`,
      ]);

      // 1) Ghi/cập nhật theo thứ tự cha → con.
      const upserts = effective
        .filter((change) => change.op === 'upsert')
        .sort(
          (a, b) =>
            SYNC_TABLE_RANK[a.table] - SYNC_TABLE_RANK[b.table] ||
            a.index - b.index,
        );
      const appliedByTable = new Map<SyncTable, unknown[]>();
      for (const change of upserts) {
        const handler = this.handlers.get(change.table) as SyncHandler;
        const ok = await this.apply(manager, change, results, (m) =>
          handler.upsert(m, userId, change.data),
        );
        if (ok)
          appliedByTable.set(change.table, [
            ...(appliedByTable.get(change.table) ?? []),
            change.data,
          ]);
      }

      // 2) Việc cần làm sau khi cả lô đã được ghi (ví dụ nối bài tập thay thế tham chiếu chéo).
      for (const [table, rows] of appliedByTable) {
        const handler = this.handlers.get(table);
        if (!handler?.afterBatch) continue;
        try {
          await manager.transaction((m) =>
            (handler.afterBatch as NonNullable<SyncHandler['afterBatch']>)(
              m,
              userId,
              rows,
            ),
          );
        } catch (error) {
          this.logger.warn(
            `afterBatch(${table}) thất bại: ${(error as Error).message}`,
          );
        }
      }

      // 3) Xóa theo thứ tự con → cha.
      const deletes = effective
        .filter((change) => change.op === 'delete')
        .sort(
          (a, b) =>
            SYNC_TABLE_RANK[b.table] - SYNC_TABLE_RANK[a.table] ||
            a.index - b.index,
        );
      for (const change of deletes) {
        const handler = this.handlers.get(change.table) as SyncHandler;
        await this.apply(manager, change, results, (m) =>
          handler.remove(m, userId, change.id),
        );
      }
    });

    return { results, serverTime: new Date().toISOString() };
  }

  /** Mỗi thay đổi chạy trong một savepoint riêng: thất bại thì chỉ nó bị hủy, cả lô vẫn tiếp tục. */
  private async apply(
    manager: EntityManager,
    change: ParsedChange,
    results: ChangeResult[],
    work: (manager: EntityManager) => Promise<void>,
  ): Promise<boolean> {
    try {
      await manager.transaction((nested) => work(nested));
      results[change.index] = {
        table: change.table,
        id: change.id,
        status: 'applied',
      };
      return true;
    } catch (error) {
      const { code, message } = this.toRejection(error);
      results[change.index] = {
        table: change.table,
        id: change.id,
        status: 'rejected',
        code,
        message,
      };
      return false;
    }
  }

  private toRejection(error: unknown): {
    code: RejectionCode;
    message: string;
  } {
    if (error instanceof SyncRejection)
      return { code: error.code, message: error.message };
    if (error instanceof HttpException)
      return { code: 'invalid', message: error.message };
    if (isUniqueViolation(error)) {
      return {
        code: 'duplicate',
        message: 'Trùng ràng buộc duy nhất (tên bài tập, ngày hồi phục...)',
      };
    }
    this.logger.error(
      'Lỗi không lường trước khi áp dụng thay đổi đồng bộ',
      error as Error,
    );
    return { code: 'error', message: 'Lỗi không xác định' };
  }

  // ================= Kéo thay đổi về =================

  async pull(userId: string, rawCursor: string | undefined, limit: number) {
    const cursor = rawCursor ? decodeCursor(rawCursor) : START_CURSOR;
    // Độ trễ an toàn: chỉ trả các dòng đã "yên" vài giây, để một giao dịch commit muộn không bị bỏ sót.
    const lagSeconds = this.config.get<number>('SYNC_PULL_LAG_SECONDS') ?? 5;

    const heads: {
      tbl: SyncTable;
      rank: number;
      id: string;
      ts_text: string;
    }[] = await this.dataSource.query(HEADS_SQL, [
      userId,
      lagSeconds,
      cursor.ts,
      cursor.rank,
      cursor.id,
      limit + 1,
    ]);
    const hasMore = heads.length > limit;
    const page = heads.slice(0, limit);

    const idsByTable = new Map<SyncTable, string[]>();
    for (const head of page)
      idsByTable.set(head.tbl, [...(idsByTable.get(head.tbl) ?? []), head.id]);

    const loaded = new Map<string, PullChange>();
    for (const [table, ids] of idsByTable) {
      const rows = await (this.handlers.get(table) as SyncHandler).load(
        this.dataSource.manager,
        userId,
        ids,
      );
      rows.forEach((change, id) => loaded.set(`${table}:${id}`, change));
    }

    const changes: PullChange[] = [];
    for (const head of page) {
      const change = loaded.get(`${head.tbl}:${head.id}`);
      if (change) changes.push(change);
      // Dòng không còn trong DB (bị xóa cứng, ví dụ khi xóa tài khoản): báo xóa, trừ cài đặt.
      else if (head.tbl !== 'settings')
        changes.push({ table: head.tbl, op: 'delete', id: head.id });
    }

    const last = page[page.length - 1];
    return {
      changes,
      cursor: last
        ? encodeCursor({ ts: last.ts_text, rank: last.rank, id: last.id })
        : (rawCursor ?? null),
      hasMore,
      serverTime: new Date().toISOString(),
    };
  }
}

import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { z } from 'zod';
import { ExercisesService } from '../exercises/exercises.service';
import { isRealCalendarDate } from '../workouts/workout-rules';
import { SyncRejection } from './sync-rejection';

/** Parse một dòng dữ liệu; sai thì ném SyncRejection('invalid') kèm tên trường sai đầu tiên. */
export function parseRow<S extends z.ZodType>(
  schema: S,
  raw: unknown,
): z.infer<S> {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.length > 0 ? issue.path.join('.') : 'row';
    throw new SyncRejection('invalid', `${path}: ${issue.message}`);
  }
  return result.data;
}

/** Bỏ các khóa null/undefined để dòng trả về giống dòng Dexie (trường tùy chọn thì vắng mặt). */
export function compact<T extends Record<string, unknown>>(
  value: T,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== undefined),
  );
}

/** Mảng rỗng → undefined, để dòng trả về khớp kiểu trường tùy chọn của Dexie. */
export const nonEmpty = <T>(items: T[] | null | undefined): T[] | undefined =>
  items && items.length > 0 ? items : undefined;

const normalize = (value: unknown): unknown => {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
};

/**
 * Các cột mới có khác dòng hiện có không? Nếu không khác thì bỏ qua việc ghi để updated_at không
 * đổi: gửi lại cùng một lô (thử lại sau khi mất kết nối) không được làm các thiết bị khác phải
 * tải lại những dòng không hề thay đổi.
 */
export function columnsEqual(
  existing: object,
  columns: Record<string, unknown>,
): boolean {
  const current = existing as Record<string, unknown>;
  return Object.entries(columns).every(
    ([key, value]) => normalize(current[key]) === normalize(value),
  );
}

/** Mọi bài tập được tham chiếu phải tồn tại và là bài hệ thống hoặc của chính user (kể cả đã xóa mềm). */
export async function assertExercises(
  exercises: ExercisesService,
  manager: EntityManager,
  userId: string,
  ids: string[],
) {
  try {
    return await exercises.findReferencable(manager, userId, ids);
  } catch (error) {
    if (error instanceof BadRequestException) {
      throw new SyncRejection(
        'reference_missing',
        'Bài tập được tham chiếu không tồn tại',
      );
    }
    throw error;
  }
}

export function assertCalendarDate(value: string, label = 'date'): void {
  if (!isRealCalendarDate(value)) {
    throw new SyncRejection(
      'invalid',
      `${label}: phải là một ngày hợp lệ dạng YYYY-MM-DD`,
    );
  }
}

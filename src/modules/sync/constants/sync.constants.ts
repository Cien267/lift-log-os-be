/** Các bảng của Dexie được đồng bộ. `notifications` đã hỗ trợ; `photos` chưa. */
export const SYNC_TABLES = [
  'exercises',
  'templates',
  'workouts',
  'workoutExercises',
  'workoutSets',
  'prs',
  'measurements',
  'recovery',
  'settings',
  'notifications',
] as const;

export type SyncTable = (typeof SYNC_TABLES)[number];

/**
 * Thứ tự phụ thuộc: bảng cha có số nhỏ hơn bảng con. Khi ghi, server tự sắp xếp theo thứ tự này
 * (client không cần lo); khi trả về, các dòng cùng thời điểm cũng theo thứ tự này.
 */
export const SYNC_TABLE_RANK: Record<SyncTable, number> = {
  exercises: 1,
  templates: 2,
  workouts: 3,
  workoutExercises: 4,
  workoutSets: 5,
  prs: 6,
  measurements: 7,
  recovery: 8,
  settings: 9,
  notifications: 10,
};

export const MAX_PUSH_CHANGES = 500;
export const DEFAULT_PULL_LIMIT = 300;
export const MAX_PULL_LIMIT = 1000;

/** Phải khớp giới hạn bài tự tạo của module exercises. */
export const SYNC_MAX_CUSTOM_EXERCISES = 500;

export const SETTINGS_ROW_ID = 'app';

/** Cùng quy tắc với guideImage ở module exercises: https hoặc đường dẫn một dấu "/", không "//" hay "/\". */
export const GUIDE_IMAGE_REGEX = /^(https:\/\/[^\s\\]+|\/(?![\/\\])[^\s\\]*)$/;

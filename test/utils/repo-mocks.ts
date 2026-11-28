import { vi } from 'vitest';
import type { DataSource, EntityManager, Repository } from 'typeorm';

/**
 * Mock TypeORM `Repository<T>` (không DB). Các method phổ biến là `vi.fn()`.
 * Dùng `getRepositoryToken` khi `@nestjs/testing` + `TypeOrmModule`.
 */
export function mockRepository<T = unknown>(
  overrides: Partial<Repository<T>> = {},
): MockedRepository<T> {
  return {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneOrFail: vi.fn(),
    findOneBy: vi.fn(),
    findAndCount: vi.fn(),
    count: vi.fn(),
    create: vi.fn((x?: Partial<T>) => x as T),
    save: vi.fn(async (x: T | T[]) => x),
    insert: vi.fn(),
    update: vi.fn(),
    upsert: vi.fn(),
    delete: vi.fn(),
    remove: vi.fn(async (x: T) => x),
    softDelete: vi.fn(),
    restore: vi.fn(),
    increment: vi.fn(),
    createQueryBuilder: vi.fn(),
    manager: mockEntityManager(),
    ...overrides,
  } as MockedRepository<T>;
}

export type MockedRepository<T> = Partial<Repository<T>> & {
  [K in keyof Repository<T>]: Repository<T>[K];
};

export function mockDataSource(
  overrides: Partial<DataSource> = {},
): Partial<DataSource> {
  const manager = mockEntityManager() as EntityManager;
  return {
    manager,
    getRepository: vi.fn(() => mockRepository() as Repository<unknown>),
    transaction: vi.fn(async (cb: (em: EntityManager) => unknown) =>
      cb(manager),
    ),
    query: vi.fn(),
    createQueryRunner: vi.fn(),
    initialize: vi.fn(),
    destroy: vi.fn(),
    ...overrides,
  };
}

export function mockEntityManager(
  overrides: Partial<EntityManager> = {},
): Partial<EntityManager> {
  return {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    findOneOrFail: vi.fn(),
    create: vi.fn((_entity: unknown, x?: unknown) => x),
    save: vi.fn(async (_e: unknown, x?: unknown) => x),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    softDelete: vi.fn(),
    restore: vi.fn(),
    transaction: vi.fn(async (cb: (em: EntityManager) => unknown) =>
      cb({} as EntityManager),
    ),
    ...overrides,
  };
}

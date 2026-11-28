import type { EntityManager } from 'typeorm';
import { Exercise } from '../../exercises/entities/exercise.entity';
import { SyncRejection } from '../sync-rejection';
import { SoftDeleteHandler } from './soft-delete.handler';
import type { PullChange } from './sync-handler';

class TestHandler extends SoftDeleteHandler<{ id: string; name?: string }> {
  readonly table = 'exercises' as const;
  protected readonly entity = Exercise;
  protected parse(raw: unknown): { id: string; name?: string } {
    return raw as { id: string; name?: string };
  }
  protected async columns(
    _m: EntityManager,
    _u: string,
    row: { id: string; name?: string },
  ) {
    return { name: row.name ?? null };
  }
  protected toData(entity: Record<string, unknown>) {
    return { id: entity.id, name: entity.name };
  }
}

function qb(overrides: Record<string, unknown> = {}) {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => null),
    getMany: vi.fn(async () => []),
    ...overrides,
  };
  return q;
}

function manager(existing: unknown = null) {
  const q = qb({
    getOne: vi.fn(async () => existing),
    getMany: vi.fn(async () =>
      Array.isArray(existing) ? existing : existing ? [existing] : [],
    ),
  });
  return {
    createQueryBuilder: vi.fn(() => q),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    q,
  };
}

const handler = new TestHandler();
const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';

describe('SoftDeleteHandler', () => {
  describe('upsert', () => {
    it('insert when not existing', async () => {
      const m = manager(null);
      await handler.upsert(m as unknown as EntityManager, userId, {
        id,
        name: 'x',
      });
      expect(m.insert).toHaveBeenCalledWith(
        Exercise,
        expect.objectContaining({ id, userId }),
      );
    });

    it('id taken by other user -> SyncRejection id_taken', async () => {
      const m = manager({
        id,
        userId: '00000000-0000-4000-8000-000000000099',
        deletedAt: null,
      });
      await expect(
        handler.upsert(m as unknown as EntityManager, userId, {
          id,
          name: 'x',
        }),
      ).rejects.toMatchObject({ code: 'id_taken' });
      expect(m.insert).not.toHaveBeenCalled();
      expect(m.update).not.toHaveBeenCalled();
    });

    it('update when changed + restore deleted', async () => {
      const m = manager({
        id,
        userId,
        name: 'old',
        deletedAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await handler.upsert(m as unknown as EntityManager, userId, {
        id,
        name: 'new',
      });
      expect(m.update).toHaveBeenCalledWith(
        Exercise,
        { id },
        expect.objectContaining({
          deletedAt: null,
          updatedAt: expect.any(Date),
        }),
      );
    });

    it('no update when unchanged', async () => {
      const m = manager({
        id,
        userId,
        name: 'x',
        deletedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      await handler.upsert(m as unknown as EntityManager, userId, {
        id,
        name: 'x',
      });
      expect(m.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('no-op if not existing', async () => {
      const m = manager(null);
      await handler.remove(m as unknown as EntityManager, userId, id);
      expect(m.softDelete).not.toHaveBeenCalled();
    });

    it('soft delete scoped to user', async () => {
      const m = manager({ id, userId, deletedAt: null });
      await handler.remove(m as unknown as EntityManager, userId, id);
      expect(m.softDelete).toHaveBeenCalledWith(Exercise, { id });
    });
  });

  describe('load', () => {
    it('empty ids -> empty', async () => {
      const m = manager(null);
      await expect(
        handler.load(m as unknown as EntityManager, userId, []),
      ).resolves.toEqual(new Map());
    });

    it('live -> upsert; deleted -> delete', async () => {
      const m = manager([
        {
          id,
          userId,
          name: 'x',
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'd',
          userId,
          name: 'y',
          deletedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      const out: Map<string, PullChange> = await handler.load(
        m as unknown as EntityManager,
        userId,
        [id, 'd'],
      );
      expect(out.get(id)).toMatchObject({ op: 'upsert' });
      expect(out.get('d')).toEqual({
        table: 'exercises',
        op: 'delete',
        id: 'd',
      });
    });
  });

  it('SyncRejection type', () => {
    expect(new SyncRejection('id_taken', 'x')).toBeInstanceOf(SyncRejection);
  });
});

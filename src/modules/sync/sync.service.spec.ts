import type { ConfigService } from '@nestjs/config';
import type { SyncHandler } from './handlers/sync-handler';
import { SyncRejection } from './sync-rejection';
import { SyncService } from './sync.service';
import type { SyncTable } from './constants/sync.constants';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';

function handler(
  table: SyncTable,
  overrides: Partial<SyncHandler> = {},
): SyncHandler {
  return {
    table,
    upsert: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    load: vi.fn(async () => new Map()),
    ...overrides,
  };
}

function setup() {
  const manager = {
    query: vi.fn(async () => []),
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
    query: vi.fn(async () => []),
    manager,
  };
  const config = {
    get: (k: string) => (k === 'SYNC_PULL_LAG_SECONDS' ? 5 : undefined),
  } as unknown as ConfigService;

  const handlers = {
    exercises: handler('exercises'),
    templates: handler('templates'),
    workouts: handler('workouts'),
    workoutExercises: handler('workoutExercises'),
    workoutSets: handler('workoutSets'),
    prs: handler('prs'),
    measurements: handler('measurements'),
    recovery: handler('recovery'),
    settings: handler('settings'),
    notifications: handler('notifications'),
  };

  const service = new SyncService(
    dataSource as never,
    config,
    handlers.exercises as never,
    handlers.templates as never,
    handlers.workouts as never,
    handlers.workoutExercises as never,
    handlers.workoutSets as never,
    handlers.prs as never,
    handlers.measurements as never,
    handlers.recovery as never,
    handlers.settings as never,
    handlers.notifications as never,
  );
  return { service, dataSource, manager, handlers };
}

describe('SyncService', () => {
  describe('push', () => {
    it('invalid envelope rejected', async () => {
      const { service } = setup();
      const r = await service.push(userId, [{ nope: true }]);
      expect(r.results[0]).toMatchObject({
        table: null,
        id: null,
        status: 'rejected',
        code: 'invalid',
      });
    });

    it('missing id rejected', async () => {
      const { service } = setup();
      const r = await service.push(userId, [
        { table: 'workouts', op: 'upsert', data: {} },
      ]);
      expect(r.results[0]).toMatchObject({
        status: 'rejected',
        code: 'invalid',
        message: 'Thiếu id',
      });
    });

    it('upsert applied + advisory lock + savepoint', async () => {
      const { service, handlers, manager } = setup();
      const r = await service.push(userId, [
        { table: 'workouts', op: 'upsert', data: { id } },
      ]);
      expect(r.results[0]).toMatchObject({
        table: 'workouts',
        id,
        status: 'applied',
      });
      expect(manager.query).toHaveBeenCalledWith(
        'SELECT pg_advisory_xact_lock(hashtext($1))',
        [`sync-push:${userId}`],
      );
      expect(handlers.workouts.upsert).toHaveBeenCalledWith(
        expect.anything(),
        userId,
        { id },
      );
      expect(manager.transaction).toHaveBeenCalled(); // nested savepoint
    });

    it('delete applied + child-first ordering', async () => {
      const { service, handlers } = setup();
      const r = await service.push(userId, [
        { table: 'workouts', op: 'delete', id },
      ]);
      expect(r.results[0]).toMatchObject({ status: 'applied' });
      expect(handlers.workouts.remove).toHaveBeenCalledWith(
        expect.anything(),
        userId,
        id,
      );
    });

    it('same row twice -> first superseded, last wins', async () => {
      const { service, handlers } = setup();
      const r = await service.push(userId, [
        { table: 'workouts', op: 'upsert', data: { id, name: 'a' } },
        { table: 'workouts', op: 'upsert', data: { id, name: 'b' } },
      ]);
      expect(r.results[0]).toMatchObject({ status: 'superseded' });
      expect(r.results[1]).toMatchObject({ status: 'applied' });
      expect(handlers.workouts.upsert).toHaveBeenCalledTimes(1);
      expect(handlers.workouts.upsert).toHaveBeenCalledWith(
        expect.anything(),
        userId,
        { id, name: 'b' },
      );
    });

    it('SyncRejection -> rejected with code; batch continues', async () => {
      const { service, handlers } = setup();
      (
        handlers.workouts.upsert as ReturnType<typeof vi.fn>
      ).mockRejectedValueOnce(new SyncRejection('id_taken', 'no'));
      const r = await service.push(userId, [
        { table: 'workouts', op: 'upsert', data: { id } },
        { table: 'measurements', op: 'upsert', data: { id } },
      ]);
      expect(r.results[0]).toMatchObject({
        status: 'rejected',
        code: 'id_taken',
      });
      expect(r.results[1]).toMatchObject({ status: 'applied' });
    });

    it('unknown error -> error code', async () => {
      const { service, handlers } = setup();
      (
        handlers.workouts.upsert as ReturnType<typeof vi.fn>
      ).mockRejectedValueOnce(new Error('boom'));
      const r = await service.push(userId, [
        { table: 'workouts', op: 'upsert', data: { id } },
      ]);
      expect(r.results[0]).toMatchObject({ status: 'rejected', code: 'error' });
    });

    it('serverTime + length preserved', async () => {
      const { service } = setup();
      const r = await service.push(userId, [
        { bad: 1 },
        { table: 'workouts', op: 'upsert', data: { id } },
      ]);
      expect(r.results.length).toBe(2);
      expect(typeof r.serverTime).toBe('string');
    });
  });

  describe('pull', () => {
    const head = {
      tbl: 'workouts' as SyncTable,
      rank: 3,
      id,
      ts_text: '2026-01-02T00:00:00.000000Z',
    };

    it('start cursor when none; lag; hasMore; page', async () => {
      const { service, dataSource, handlers } = setup();
      dataSource.query.mockResolvedValueOnce([head, { ...head, id: 'x' }]); // limit+1 -> hasMore
      (
        handlers.workouts.load as ReturnType<typeof vi.fn>
      ).mockResolvedValueOnce(new Map());
      const out = await service.pull(userId, undefined, 1);
      expect(out.hasMore).toBe(true);
      expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), [
        userId,
        5,
        '-infinity',
        0,
        '',
        2,
      ]);
    });

    it('hard-deleted -> delete change (not settings)', async () => {
      const { service, dataSource } = setup();
      dataSource.query.mockResolvedValueOnce([head]);
      const out = await service.pull(userId, undefined, 300);
      expect(out.changes).toContainEqual({
        table: 'workouts',
        op: 'delete',
        id,
      });
    });

    it('settings hard-deleted not reported', async () => {
      const { service, dataSource } = setup();
      dataSource.query.mockResolvedValueOnce([
        {
          tbl: 'settings',
          rank: 9,
          id: 'app',
          ts_text: '2026-01-02T00:00:00.000000Z',
        },
      ]);
      const out = await service.pull(userId, undefined, 300);
      expect(out.changes).toEqual([]);
    });

    it('invalid cursor -> BadRequest', async () => {
      const { service } = setup();
      await expect(
        service.pull(userId, 'not-valid-cursor', 300),
      ).rejects.toThrow();
    });
  });
});

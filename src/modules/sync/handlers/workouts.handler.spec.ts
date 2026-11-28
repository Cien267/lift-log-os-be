import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { WorkoutLocation } from '../../../common/enums/forge.enums';
import { Workout } from '../../workouts/entities/workout.entity';
import { WorkoutsHandler } from './workouts.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const templateId = '00000000-0000-4000-8000-0000000000aa';

function qb(existing: unknown = null) {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => existing),
    getExists: vi.fn(async () => true),
    getMany: vi.fn(async () => []),
    ...(existing && (existing as { _exists?: boolean })._exists
      ? { getExists: vi.fn(async () => false) }
      : {}),
  };
  return q;
}

function manager() {
  const q = qb(null);
  return {
    createQueryBuilder: vi.fn(() => q),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
    findOne: vi.fn(),
    q,
  };
}

const row = {
  id,
  date: '2026-01-02',
  startTime: Date.now(),
  location: WorkoutLocation.Gym,
};

describe('WorkoutsHandler', () => {
  const handler = new WorkoutsHandler();

  it('table', () => expect(handler.table).toBe('workouts'));

  it('upsert inserts + columns + totals + duration', async () => {
    const m = manager();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      name: '',
      totalVolume: 1.236,
      endTime: row.startTime + 60_000,
    });
    expect(m.insert).toHaveBeenCalledWith(
      Workout,
      expect.objectContaining({
        id,
        userId,
        name: null,
        totalVolume: 1.24,
        totalCardioMin: 0,
        location: WorkoutLocation.Gym,
      }),
    );
  });

  it('template owned check + reference_missing', async () => {
    const m = manager();
    (m.q.getExists as ReturnType<typeof vi.fn>).mockResolvedValueOnce(false);
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        templateId,
      }),
    ).rejects.toMatchObject({ code: 'reference_missing' });
  });

  it('invalid date/time -> BadRequest (mapped to invalid by SyncService)', async () => {
    const m = manager();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        date: '2026-02-30',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cascadeDelete clears children', async () => {
    const m = manager();
    (m.q.getOne as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      id,
      userId,
    });
    await handler.remove(m as unknown as EntityManager, userId, id);
    expect(m.softDelete).toHaveBeenCalledWith(Workout, { id });
    expect(m.query).toHaveBeenCalledTimes(2);
  });

  it('toData compact + epoch', () => {
    const h = handler as unknown as {
      toData(w: unknown): Record<string, unknown>;
    };
    const out = h.toData({
      id,
      startTime: new Date(1000),
      endTime: null,
      name: null,
      date: '2026-01-02',
      location: WorkoutLocation.Gym,
      totalVolume: 0,
      totalCardioMin: 0,
    });
    expect(out.startTime).toBe(1000);
    expect(out.endTime).toBeUndefined(); // compact removes null/undefined
    expect(out.name).toBeUndefined();
  });
});

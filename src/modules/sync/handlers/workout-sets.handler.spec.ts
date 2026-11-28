import type { EntityManager } from 'typeorm';
import { WorkoutSet } from '../../workouts/entities/workout-set.entity';
import { WorkoutSetsHandler } from './workout-sets.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const entryId = '00000000-0000-4000-8000-0000000000e1';
const exerciseId = '00000000-0000-4000-8000-000000000020';

function manager(entry: unknown = { id: entryId, userId, exerciseId }) {
  return {
    findOne: vi.fn(async () => entry),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    createQueryBuilder: vi.fn(() => qb()),
  };
}
function qb() {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => null),
    getMany: vi.fn(async () => []),
  };
  return q;
}

const row = {
  id,
  exerciseEntryId: entryId,
  weight: 100.006,
  reps: 5.4,
  completed: true,
  timestamp: Date.now(),
};

describe('WorkoutSetsHandler', () => {
  const handler = new WorkoutSetsHandler();
  it('table', () => expect(handler.table).toBe('workoutSets'));

  it('parent_missing', async () => {
    const m = manager(null);
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, row),
    ).rejects.toMatchObject({ code: 'parent_missing' });
  });

  it('rounds + forces exerciseId from parent + timestamp', async () => {
    const m = manager();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      rir: 1.6,
      rpe: 8.5,
      durationMin: 10.006,
      restTime: 90.6,
      isWarmup: null,
    });
    expect(m.insert).toHaveBeenCalledWith(
      WorkoutSet,
      expect.objectContaining({
        workoutExerciseId: entryId,
        exerciseId,
        weight: 100.01,
        reps: 5,
        rir: 2,
        rpe: 8.5,
        durationMin: 10.01,
        restTime: 91,
        isWarmup: false,
        performedAt: expect.any(Date),
      }),
    );
  });

  it('invalid timestamp -> SyncRejection invalid', async () => {
    const m = manager();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        timestamp: 0,
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('toData', () => {
    const h = handler as unknown as {
      toData(s: unknown): Record<string, unknown>;
    };
    expect(
      h.toData({
        id,
        workoutExerciseId: entryId,
        weight: 1,
        reps: 1,
        completed: true,
        performedAt: new Date(1000),
        isWarmup: null,
        notes: null,
      }),
    ).toMatchObject({ id, exerciseEntryId: entryId, timestamp: 1000 });
  });
});

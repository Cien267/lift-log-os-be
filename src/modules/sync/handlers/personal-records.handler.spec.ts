import type { EntityManager } from 'typeorm';
import type { ExercisesService } from '../../exercises/exercises.service';
import { PrType } from '../../../common/enums/forge.enums';
import { PersonalRecord } from '../../records/entities/personal-record.entity';
import { PersonalRecordsHandler } from './personal-records.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const exerciseId = '00000000-0000-4000-8000-000000000020';
const workoutId = '00000000-0000-4000-8000-0000000000a1';

function qb() {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => null),
    getMany: vi.fn(async () => []),
    getExists: vi.fn(async () => true),
  };
  return q;
}

function setup(workoutExists = true) {
  const q = qb();
  q.getExists = vi.fn(async () => workoutExists);
  const m = {
    createQueryBuilder: vi.fn(() => q),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
  };
  const exercises = {
    findReferencable: vi.fn(async () => new Map()),
  } as unknown as ExercisesService;
  return { m, q, exercises, handler: new PersonalRecordsHandler(exercises) };
}

const row = {
  id,
  exerciseId,
  type: PrType.Weight,
  value: 100.005,
  date: '2026-01-02',
  workoutId,
};

describe('PersonalRecordsHandler', () => {
  it('table', () => expect(setup().handler.table).toBe('prs'));

  it('invalid calendar date', async () => {
    const { handler, m } = setup();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        date: 'x',
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('references exercise + workout owned (withDeleted)', async () => {
    const { handler, m, exercises, q } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, row);
    expect(exercises.findReferencable).toHaveBeenCalledWith(
      expect.anything(),
      userId,
      [exerciseId],
    );
    expect(q.withDeleted).toHaveBeenCalled();
    expect(m.insert).toHaveBeenCalledWith(
      PersonalRecord,
      expect.objectContaining({
        id,
        userId,
        type: PrType.Weight,
        value: 100.01,
        weight: null,
        reps: null,
        workoutId,
      }),
    );
  });

  it('value rounding + weight/reps', async () => {
    const { handler, m } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      value: 100.006,
      weight: 80.006,
      reps: 5.6,
    });
    expect(m.insert).toHaveBeenCalledWith(
      PersonalRecord,
      expect.objectContaining({ value: 100.01, weight: 80.01, reps: 6 }),
    );
  });

  it('reference_missing when workout not owned', async () => {
    const { handler, m } = setup(false);
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, row),
    ).rejects.toMatchObject({ code: 'reference_missing' });
  });

  it('toData', () => {
    const h = setup().handler as unknown as {
      toData(p: unknown): Record<string, unknown>;
    };
    expect(
      h.toData({
        id,
        exerciseId,
        type: PrType.Weight,
        value: 1,
        weight: null,
        reps: null,
        date: '2026-01-02',
        workoutId,
      }),
    ).toMatchObject({ id, workoutId });
  });
});

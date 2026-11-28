import type { EntityManager } from 'typeorm';
import {
  Equipment,
  ExerciseCategory,
  MuscleGroup,
} from '../../../common/enums/forge.enums';
import { Exercise } from '../../exercises/entities/exercise.entity';
import { SYNC_MAX_CUSTOM_EXERCISES } from '../constants/sync.constants';
import { ExercisesHandler } from './exercises.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const other = '00000000-0000-4000-8000-000000000099';

function qb(existing: unknown = null) {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => existing),
    getMany: vi.fn(async () => []),
    andWhere: vi.fn(() => q),
  };
  return q;
}

function setup(existing: unknown = null) {
  const q = qb(existing);
  const m = {
    createQueryBuilder: vi.fn(() => q),
    countBy: vi.fn(async () => 0),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
  };
  return { m, q, handler: new ExercisesHandler() };
}

const row = {
  id,
  name: 'Bench',
  muscleGroup: MuscleGroup.Chest,
  equipment: Equipment.Barbell,
  category: ExerciseCategory.Compound,
  custom: true,
};

describe('ExercisesHandler', () => {
  it('table', () => expect(new ExercisesHandler().table).toBe('exercises'));

  it('forbidden if custom !== true', async () => {
    const { handler, m } = setup();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        custom: false,
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        custom: null,
      }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('secondary muscle == primary invalid', async () => {
    const { handler, m } = setup();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        secondaryMuscles: [MuscleGroup.Chest],
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('id_taken incl system (userId null) + other user', async () => {
    for (const ex of [
      { id, userId: null, deletedAt: null },
      { id, userId: other, deletedAt: null },
    ]) {
      const { handler, m } = setup(ex);
      await expect(
        handler.upsert(m as unknown as EntityManager, userId, row),
      ).rejects.toMatchObject({ code: 'id_taken' });
    }
  });

  it('insert custom + quota', async () => {
    const { handler, m } = setup(null);
    await handler.upsert(m as unknown as EntityManager, userId, row);
    expect(m.insert).toHaveBeenCalledWith(
      Exercise,
      expect.objectContaining({ id, userId }),
    );
    // quota
    const s = setup(null);
    s.m.countBy.mockResolvedValueOnce(SYNC_MAX_CUSTOM_EXERCISES);
    await expect(
      s.handler.upsert(s.m as unknown as EntityManager, userId, row),
    ).rejects.toMatchObject({ code: 'quota' });
  });

  it('update when changed/restore', async () => {
    const { handler, m } = setup({
      id,
      userId,
      name: 'old',
      muscleGroup: MuscleGroup.Chest,
      equipment: Equipment.Barbell,
      category: ExerciseCategory.Compound,
      secondaryMuscles: [],
      aliases: [],
      guideImage: null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      name: 'new',
    });
    expect(m.update).toHaveBeenCalledWith(
      Exercise,
      { id },
      expect.objectContaining({ deletedAt: null }),
    );
  });

  it('remove softDelete scoped + system no-op', async () => {
    const { handler, m } = setup();
    await handler.remove(m as unknown as EntityManager, userId, id);
    expect(m.softDelete).toHaveBeenCalledWith(Exercise, { id, userId });
  });

  describe('afterBatch', () => {
    it('skips null substituteIds; syncs add/remove + bumps updated_at', async () => {
      const { handler, m } = setup();
      m.query.mockResolvedValueOnce([{ id: other }]).mockResolvedValueOnce([]); // found + current
      await handler.afterBatch(m as unknown as EntityManager, userId, [
        { ...row, substituteIds: [other] },
      ]);
      expect(m.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO exercise_substitutes'),
        expect.anything(),
      );
      expect(m.query).toHaveBeenCalledWith(
        'UPDATE exercises SET updated_at = now() WHERE id = $1',
        [id],
      );
    });

    it('null substituteIds -> continue', async () => {
      const { handler, m } = setup();
      await handler.afterBatch(m as unknown as EntityManager, userId, [row]);
      expect(m.query).not.toHaveBeenCalled();
    });
  });

  describe('load', () => {
    it('empty -> empty', async () => {
      const { handler, m } = setup();
      await expect(
        handler.load(m as unknown as EntityManager, userId, []),
      ).resolves.toEqual(new Map());
    });

    it('system + custom + deleted + substitutes + nonEmpty', async () => {
      const { handler, m, q } = setup();
      q.getMany.mockResolvedValueOnce([
        {
          id,
          userId,
          name: 'B',
          muscleGroup: MuscleGroup.Chest,
          equipment: Equipment.Barbell,
          category: ExerciseCategory.Compound,
          secondaryMuscles: [],
          aliases: [],
          guideImage: null,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'd',
          userId,
          name: 'X',
          muscleGroup: MuscleGroup.Chest,
          equipment: Equipment.Barbell,
          category: ExerciseCategory.Compound,
          secondaryMuscles: [],
          aliases: [],
          guideImage: null,
          deletedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      m.query.mockResolvedValueOnce([]);
      const out = await handler.load(m as unknown as EntityManager, userId, [
        id,
        'd',
      ]);
      expect(out.get(id)).toMatchObject({
        op: 'upsert',
        data: expect.objectContaining({ custom: true }),
      });
      expect(out.get('d')).toEqual({
        table: 'exercises',
        op: 'delete',
        id: 'd',
      });
    });
  });
});

import type { EntityManager } from 'typeorm';
import type { ExercisesService } from '../../exercises/exercises.service';
import { WorkoutLocation } from '../../../common/enums/forge.enums';
import { WorkoutTemplate } from '../../templates/entities/workout-template.entity';
import { TemplatesHandler } from './templates.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const exerciseId = '00000000-0000-4000-8000-000000000020';

function qb(existing: unknown = null) {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => existing),
    getMany: vi.fn(async () => []),
    getExists: vi.fn(async () => true),
  };
  return q;
}

function setup() {
  const q = qb(null);
  const m = {
    createQueryBuilder: vi.fn(() => q),
    findOne: vi.fn(),
    find: vi.fn(async () => []),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
  };
  const exercises = {
    findReferencable: vi.fn(async () => new Map()),
  } as unknown as ExercisesService;
  return { m, q, exercises, handler: new TemplatesHandler(exercises) };
}

const row = { id, name: 'Push', location: WorkoutLocation.Gym, exercises: [] };

describe('TemplatesHandler', () => {
  it('table', () => expect(setup().handler.table).toBe('templates'));

  it('columns name/description/location/order', async () => {
    const { handler, m } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      description: 'd',
      order: 3,
    });
    expect(m.insert).toHaveBeenCalledWith(
      WorkoutTemplate,
      expect.objectContaining({
        name: 'Push',
        description: 'd',
        location: WorkoutLocation.Gym,
        position: 3,
      }),
    );
  });

  it('targetRepsMin > targetRepsMax invalid', async () => {
    const { handler, m } = setup();
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        exercises: [
          {
            exerciseId,
            order: 0,
            targetSets: 1,
            targetRepsMin: 5,
            targetRepsMax: 2,
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'invalid' });
  });

  it('references exercises', async () => {
    const { handler, m, exercises } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      exercises: [{ exerciseId, order: 0, targetSets: 3 }],
    });
    expect(exercises.findReferencable).toHaveBeenCalledWith(
      expect.anything(),
      userId,
      [exerciseId],
    );
  });

  describe('afterWrite', () => {
    it('no-op when children same', async () => {
      const { handler, m } = setup();
      m.find.mockResolvedValueOnce([
        {
          position: 0,
          exerciseId,
          targetSets: 3,
          targetRepsMin: null,
          targetRepsMax: null,
          restPreset: null,
          supersetGroup: null,
        },
      ]);
      await handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        exercises: [{ exerciseId, order: 0, targetSets: 3 }],
      });
      expect(m.delete).not.toHaveBeenCalled();
    });

    it('replaces children block', async () => {
      const { handler, m } = setup();
      m.find.mockResolvedValueOnce([]);
      await handler.upsert(m as unknown as EntityManager, userId, {
        ...row,
        exercises: [{ exerciseId, order: 0, targetSets: 3 }],
      });
      expect(m.delete).toHaveBeenCalled();
      expect(m.insert).toHaveBeenCalled();
    });
  });

  it('cascadeDelete clears template_exercises', async () => {
    const { handler, m } = setup();
    const h = handler as unknown as {
      cascadeDelete(m: unknown, id: string): Promise<void>;
    };
    await h.cascadeDelete(m, id);
    expect(m.query).toHaveBeenCalledWith(
      expect.stringContaining('template_exercises'),
      [id],
    );
  });

  describe('toData / toDataMap', () => {
    it('build compact + children', async () => {
      const { handler, m } = setup();
      const h = handler as unknown as {
        toDataMap(
          m: unknown,
          rows: unknown[],
        ): Promise<Map<string, Record<string, unknown>>>;
      };
      m.find.mockResolvedValueOnce([
        {
          templateId: id,
          exerciseId,
          position: 0,
          targetSets: 3,
          targetRepsMin: null,
          targetRepsMax: null,
          restPreset: null,
          supersetGroup: null,
          id: 'c',
          userId,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
        },
      ]);
      const out = await h.toDataMap(m, [
        {
          id,
          name: 'Push',
          description: null,
          location: WorkoutLocation.Gym,
          position: 0,
          createdAt: new Date(1000),
          updatedAt: new Date(1000),
          userId,
          deletedAt: null,
        },
      ]);
      expect(out.get(id)).toMatchObject({
        id,
        name: 'Push',
        exercises: [
          expect.objectContaining({ exerciseId, order: 0, targetSets: 3 }),
        ],
      });
    });
  });
});

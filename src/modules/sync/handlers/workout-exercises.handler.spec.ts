import { BadRequestException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { ExercisesService } from '../../exercises/exercises.service';
import { WorkoutExercise } from '../../workouts/entities/workout-exercise.entity';
import { WorkoutExercisesHandler } from './workout-exercises.handler';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const workoutId = '00000000-0000-4000-8000-0000000000w1'.replace('w', 'a');
const exerciseId = '00000000-0000-4000-8000-000000000020';

function qb() {
  const q: Record<string, unknown> = {
    where: vi.fn(() => q),
    withDeleted: vi.fn(() => q),
    getOne: vi.fn(async () => null),
    getMany: vi.fn(async () => []),
  };
  return q;
}

function setup(parent: unknown = { id: workoutId, userId }) {
  const m = {
    findOne: vi.fn(async () => parent),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
    createQueryBuilder: vi.fn(() => qb()),
  };
  const exercises = {
    findReferencable: vi.fn(async () => new Map()),
  } as unknown as ExercisesService;
  return { m, exercises, handler: new WorkoutExercisesHandler(exercises) };
}

const row = { id, workoutId, exerciseId, order: 2 };

describe('WorkoutExercisesHandler', () => {
  it('table', () => expect(setup().handler.table).toBe('workoutExercises'));

  it('parent_missing', async () => {
    const { handler, m } = setup(null);
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, row),
    ).rejects.toMatchObject({ code: 'parent_missing' });
  });

  it('references exercise + keeps order + columns', async () => {
    const { handler, m, exercises } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      restPreset: null,
      notes: 'n',
      supersetGroup: 1,
      targetSets: 3,
    });
    expect(exercises.findReferencable).toHaveBeenCalledWith(
      expect.anything(),
      userId,
      [exerciseId],
    );
    expect(m.insert).toHaveBeenCalledWith(
      WorkoutExercise,
      expect.objectContaining({
        workoutId,
        exerciseId,
        position: 2,
        notes: 'n',
        supersetGroup: 1,
        targetSets: 3,
      }),
    );
  });

  it('reference_missing when exercise not found', async () => {
    const { handler, m, exercises } = setup();
    (
      exercises.findReferencable as ReturnType<typeof vi.fn>
    ).mockRejectedValueOnce(new BadRequestException('x'));
    await expect(
      handler.upsert(m as unknown as EntityManager, userId, row),
    ).rejects.toMatchObject({ code: 'reference_missing' });
  });

  it('afterWrite syncs sets exercise_id', async () => {
    const { handler, m } = setup();
    await handler.upsert(m as unknown as EntityManager, userId, row);
    expect(m.query).toHaveBeenCalledWith(
      expect.stringContaining('workout_sets'),
      [id, exerciseId],
    );
  });

  it('cascadeDelete clears sets', async () => {
    const { handler, m } = setup();
    const h = handler as unknown as {
      cascadeDelete(m: unknown, id: string): Promise<void>;
    };
    await h.cascadeDelete(m, id);
    expect(m.query).toHaveBeenCalledWith(
      expect.stringContaining('workout_sets'),
      [id],
    );
  });

  it('toData', () => {
    const h = setup().handler as unknown as {
      toData(e: unknown): Record<string, unknown>;
    };
    expect(
      h.toData({
        id,
        workoutId,
        exerciseId,
        position: 2,
        restPreset: null,
        notes: null,
        supersetGroup: null,
        targetSets: null,
      }),
    ).toMatchObject({ id, order: 2 });
  });
});

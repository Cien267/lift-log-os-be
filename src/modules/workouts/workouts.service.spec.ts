import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { WorkoutLocation } from '../../common/enums/forge.enums';
import type { ExercisesService } from '../exercises/exercises.service';
import { WorkoutStatus } from './dto/list-workouts-query.dto';
import { Workout } from './entities/workout.entity';
import { WorkoutsService } from './workouts.service';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000010';
const exId = '00000000-0000-4000-8000-000000000020';

function qbMock(overrides: Record<string, unknown> = {}) {
  const qb: Record<string, unknown> = {
    where: vi.fn(() => qb),
    andWhere: vi.fn(() => qb),
    orderBy: vi.fn(() => qb),
    addOrderBy: vi.fn(() => qb),
    offset: vi.fn(() => qb),
    limit: vi.fn(() => qb),
    getCount: vi.fn(async () => 0),
    getMany: vi.fn(async () => []),
    withDeleted: vi.fn(() => qb),
    select: vi.fn(() => qb),
    getExists: vi.fn(async () => false),
    getOne: vi.fn(async () => null),
    ...overrides,
  };
  return qb;
}

function makeWorkout(overrides: Partial<Workout> = {}): Workout {
  return {
    id,
    userId,
    templateId: null,
    name: 'Push',
    date: '2026-01-02',
    startTime: new Date('2026-01-02T10:00:00Z'),
    endTime: null,
    durationSec: null,
    location: WorkoutLocation.Gym,
    notes: null,
    mood: null,
    energyLevel: null,
    totalVolume: 0,
    totalCardioMin: 0,
    estimatedCalories: null,
    insight: null,
    createdAt: new Date('2026-01-02T10:00:00Z'),
    updatedAt: new Date('2026-01-02T10:00:00Z'),
    deletedAt: null,
    ...overrides,
  } as Workout;
}

function setup() {
  const manager: Record<string, ReturnType<typeof vi.fn>> = {
    findOne: vi.fn(),
    findOneBy: vi.fn(),
    find: vi.fn(async () => []),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => ({ affected: 1 })),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
    createQueryBuilder: vi.fn(() => qbMock()),
  };
  const repo: Record<string, unknown> = {
    findOneBy: vi.fn(),
    manager,
    createQueryBuilder: vi.fn(() => qbMock()),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  const exercises = {
    findReferencable: vi.fn(async () => new Map()),
  } as unknown as ExercisesService;

  const service = new WorkoutsService(
    repo as never,
    dataSource as never,
    exercises,
    {} as never, // AnalyticsService
    {} as never, // InsightService
  );
  return { service, repo, manager, dataSource, exercises };
}

function dto(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Push',
    date: '2026-01-02',
    startTime: new Date('2026-01-02T10:00:00Z'),
    endTime: null,
    durationSec: null,
    location: WorkoutLocation.Gym,
    templateId: null,
    notes: null,
    mood: null,
    energyLevel: null,
    estimatedCalories: null,
    insight: null,
    exercises: [],
    ...overrides,
  };
}

describe('WorkoutsService', () => {
  describe('get', () => {
    it('not found', async () => {
      const { service, repo } = setup();
      (repo.findOneBy as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(service.get(userId, id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('scopes by userId + id; empty exercises', async () => {
      const { service, repo, manager } = setup();
      (repo.findOneBy as ReturnType<typeof vi.fn>).mockResolvedValue(
        makeWorkout(),
      );
      manager.find.mockResolvedValue([]);
      const view = await service.get(userId, id);
      expect(repo.findOneBy).toHaveBeenCalledWith({ id, userId });
      expect(view.exercises).toEqual([]);
      expect(view.id).toBe(id);
    });
  });

  describe('list', () => {
    it('rejects invalid from/to + from>to', async () => {
      const { service } = setup();
      await expect(
        service.list(userId, {
          page: 1,
          limit: 20,
          from: '2026-02-30',
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.list(userId, { page: 1, limit: 20, to: 'x' } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.list(userId, {
          page: 1,
          limit: 20,
          from: '2026-02-02',
          to: '2026-01-01',
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('userId scoped + paginated + filters', async () => {
      const { service, repo, manager } = setup();
      const qb = qbMock({
        getCount: vi.fn(async () => 1),
        getMany: vi.fn(async () => [makeWorkout()]),
      });
      (repo.createQueryBuilder as ReturnType<typeof vi.fn>).mockReturnValue(qb);
      manager.query.mockResolvedValue([]);
      const out = await service.list(userId, {
        page: 1,
        limit: 20,
        location: WorkoutLocation.Gym,
        status: WorkoutStatus.Active,
      } as never);
      expect(qb.where).toHaveBeenCalledWith('w.userId = :userId', { userId });
      expect(out.meta.total).toBe(1);
      expect(out.items[0].id).toBe(id);
    });
  });

  describe('lastPerformance', () => {
    it('empty -> workout null', async () => {
      const { service, manager } = setup();
      manager.query.mockResolvedValue([]);
      await expect(service.lastPerformance(userId, exId)).resolves.toEqual({
        workout: null,
        sets: [],
      });
    });
  });

  describe('create', () => {
    it('inserts in transaction + returns get', async () => {
      const { service, manager, dataSource } = setup();
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await service.create(userId, dto() as never);
      expect(dataSource.transaction).toHaveBeenCalled();
      expect(manager.insert).toHaveBeenCalled();
      expect(service.get).toHaveBeenCalledWith(userId, expect.any(String));
    });

    it('rejects invalid date + duplicate payload ids', async () => {
      const { service } = setup();
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await expect(
        service.create(userId, dto({ date: '2026-02-30' }) as never),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.create(
          userId,
          dto({
            exercises: [
              { exerciseId: exId, id: 'dup', sets: [] },
              { exerciseId: exId, id: 'dup', sets: [] },
            ],
          }) as never,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('maps unique violation -> ConflictException', async () => {
      const { service, manager } = setup();
      const err = new QueryFailedError('q', [], new Error('x'));
      (err as unknown as { driverError: { code: string } }).driverError = {
        code: '23505',
      };
      manager.insert.mockRejectedValueOnce(err);
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await expect(
        service.create(userId, dto() as never),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('update', () => {
    it('rejects empty', async () => {
      const { service } = setup();
      await expect(
        service.update(userId, id, {} as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('not found', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(null);
      await expect(
        service.update(userId, id, { name: 'x' } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('updates + locks + returns get', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(makeWorkout());
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await service.update(userId, id, { name: 'New' } as never);
      expect(manager.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          where: { id, userId },
          lock: { mode: 'pessimistic_write' },
        }),
      );
      expect(manager.update).toHaveBeenCalled();
    });
  });

  describe('replace', () => {
    it('not found', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(null);
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await expect(
        service.replace(userId, id, dto() as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('not found', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(null);
      await expect(service.remove(userId, id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('soft delete parent + children', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(makeWorkout());
      await service.remove(userId, id);
      expect(manager.softDelete).toHaveBeenCalledWith(Workout, { id });
      expect(manager.query).toHaveBeenCalledTimes(2);
    });
  });
});

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { WorkoutLocation } from '../../common/enums/forge.enums';
import type { ExercisesService } from '../exercises/exercises.service';
import { WorkoutTemplate } from './entities/workout-template.entity';
import { TemplatesService } from './templates.service';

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
    ...overrides,
  };
  return qb;
}

function setup() {
  const manager: Record<string, ReturnType<typeof vi.fn>> = {
    findOne: vi.fn(),
    find: vi.fn(async () => []),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    countBy: vi.fn(async () => 0),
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
  const service = new TemplatesService(
    repo as never,
    dataSource as never,
    exercises,
  );
  return { service, repo, manager, dataSource };
}

const template = {
  id,
  userId,
  name: 'Push',
  description: null,
  location: WorkoutLocation.Gym,
  position: 0,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  deletedAt: null,
} as WorkoutTemplate;

const dto = {
  name: 'Push',
  location: WorkoutLocation.Gym,
  exercises: [{ exerciseId: exId, targetSets: 3 }],
};

describe('TemplatesService', () => {
  describe('get', () => {
    it('not found', async () => {
      const { service, repo } = setup();
      (repo.findOneBy as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      await expect(service.get(userId, id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('scoped + exercises', async () => {
      const { service, repo } = setup();
      (repo.findOneBy as ReturnType<typeof vi.fn>).mockResolvedValue(template);
      const v = await service.get(userId, id);
      expect(repo.findOneBy).toHaveBeenCalledWith({ id, userId });
      expect(v.exercises).toEqual([]);
    });
  });

  describe('create', () => {
    it('rejects targetRepsMin > targetRepsMax', async () => {
      const { service } = setup();
      await expect(
        service.create(userId, {
          ...dto,
          exercises: [
            {
              exerciseId: exId,
              targetSets: 1,
              targetRepsMin: 5,
              targetRepsMax: 2,
            },
          ],
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('inserts + returns get', async () => {
      const { service, manager } = setup();
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await service.create(userId, dto as never);
      expect(manager.insert).toHaveBeenCalled();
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

    it('replaces exercises block', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(template);
      vi.spyOn(service, 'get').mockResolvedValue({ id } as never);
      await service.update(userId, id, { exercises: [] } as never);
      expect(manager.delete).toHaveBeenCalled();
      expect(manager.update).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('soft delete + cascade', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(template);
      await service.remove(userId, id);
      expect(manager.softDelete).toHaveBeenCalledWith(WorkoutTemplate, { id });
      expect(manager.query).toHaveBeenCalled();
    });

    it('not found', async () => {
      const { service, manager } = setup();
      manager.findOne.mockResolvedValue(null);
      await expect(service.remove(userId, id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});

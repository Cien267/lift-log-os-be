import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  Equipment,
  ExerciseCategory,
  MuscleGroup,
} from '../../common/enums/forge.enums';
import { Exercise } from './entities/exercise.entity';
import { ExerciseScope } from './dto/list-exercises-query.dto';
import { ExercisesService } from './exercises.service';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000020';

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
    getOne: vi.fn(async () => null),
    getExists: vi.fn(async () => false),
    withDeleted: vi.fn(() => qb),
    select: vi.fn(() => qb),
    relation: vi.fn(() => qb),
    of: vi.fn(() => qb),
    addAndRemove: vi.fn(async () => undefined),
    ...overrides,
  };
  return qb;
}

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id,
    userId,
    name: 'Bench',
    muscleGroup: MuscleGroup.Chest,
    secondaryMuscles: [],
    equipment: Equipment.Barbell,
    category: ExerciseCategory.Compound,
    aliases: [],
    guideImage: null,
    substitutes: [],
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    deletedAt: null,
    ...overrides,
  } as Exercise;
}

function setup() {
  const manager: Record<string, ReturnType<typeof vi.fn>> = {
    findOneBy: vi.fn(),
    findOneByOrFail: vi.fn(),
    countBy: vi.fn(async () => 0),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
    query: vi.fn(async () => []),
    createQueryBuilder: vi.fn(() => qbMock()),
  };
  const repo: Record<string, unknown> = {
    findOneBy: vi.fn(),
    findOneByOrFail: vi.fn(),
    manager,
    createQueryBuilder: vi.fn(() => qbMock()),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  const service = new ExercisesService(repo as never, dataSource as never);
  return { service, repo, manager, dataSource };
}

const fields = {
  name: 'Bench',
  muscleGroup: MuscleGroup.Chest,
  equipment: Equipment.Barbell,
  category: ExerciseCategory.Compound,
};

describe('ExercisesService', () => {
  describe('list', () => {
    it('scope filter + userId', async () => {
      const { service, repo } = setup();
      const qb = qbMock({
        getCount: vi.fn(async () => 0),
        getMany: vi.fn(async () => []),
      });
      (repo.createQueryBuilder as ReturnType<typeof vi.fn>).mockReturnValue(qb);
      await service.list(userId, {
        scope: ExerciseScope.System,
        page: 1,
        limit: 20,
      } as never);
      expect(qb.where).toHaveBeenCalledWith('e.userId IS NULL');
    });
  });

  describe('get', () => {
    it('not found', async () => {
      const { service, repo } = setup();
      (repo.createQueryBuilder as ReturnType<typeof vi.fn>).mockReturnValue(
        qbMock({ getOne: vi.fn(async () => null) }),
      );
      await expect(service.get(userId, id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('system or own', async () => {
      const { service, repo, manager } = setup();
      (repo.createQueryBuilder as ReturnType<typeof vi.fn>).mockReturnValue(
        qbMock({ getOne: vi.fn(async () => makeExercise()) }),
      );
      manager.query.mockResolvedValue([]);
      const v = await service.get(userId, id);
      expect(v.custom).toBe(true);
    });
  });

  describe('create', () => {
    it('rejects secondary muscle == primary', async () => {
      const { service } = setup();
      await expect(
        service.create(userId, {
          ...fields,
          secondaryMuscles: [MuscleGroup.Chest],
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('inserts in transaction + custom=true', async () => {
      const { service, manager, repo } = setup();
      manager.createQueryBuilder.mockReturnValue(qbMock());
      manager.query.mockResolvedValue([]);
      repo.findOneByOrFail = vi.fn(async () => makeExercise());
      const v = await service.create(userId, { ...fields, id } as never);
      expect(manager.insert).toHaveBeenCalled();
      expect(v.custom).toBe(true);
    });

    it('rejects self substitute', async () => {
      const { service, manager } = setup();
      manager.createQueryBuilder.mockReturnValue(qbMock());
      await expect(
        service.create(userId, { ...fields, id, substituteIds: [id] } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('update', () => {
    it('rejects empty', async () => {
      const { service } = setup();
      await expect(
        service.update(userId, id, {} as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('forbidden on system exercise for user', async () => {
      const { service, manager } = setup();
      manager.findOneBy.mockResolvedValue(makeExercise({ userId: null }));
      await expect(
        service.update(userId, id, { name: 'x' } as never),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('not found for other user', async () => {
      const { service, manager } = setup();
      manager.findOneBy.mockResolvedValue(
        makeExercise({ userId: '00000000-0000-4000-8000-000000000099' }),
      );
      await expect(
        service.update(userId, id, { name: 'x' } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('soft delete', async () => {
      const { service, manager } = setup();
      manager.findOneBy.mockResolvedValue(makeExercise());
      await service.remove(userId, id);
      expect(manager.softDelete).toHaveBeenCalledWith(Exercise, { id });
    });
  });

  describe('admin system scope', () => {
    it('createSystem uses null userId', async () => {
      const { service, manager, repo } = setup();
      manager.createQueryBuilder.mockReturnValue(qbMock());
      manager.query.mockResolvedValue([]);
      repo.findOneByOrFail = vi.fn(async () => makeExercise({ userId: null }));
      const v = await service.createSystem(userId, { ...fields, id } as never);
      expect(manager.insert).toHaveBeenCalledWith(
        Exercise,
        expect.objectContaining({ userId: null }),
      );
      expect(v.custom).toBe(false);
    });

    it('admin cannot edit user exercise', async () => {
      const { service, manager } = setup();
      manager.findOneBy.mockResolvedValue(makeExercise({ userId }));
      await expect(
        service.updateSystem(userId, id, { name: 'x' } as never),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('findReferencable', () => {
    it('empty -> empty map', async () => {
      const { service, manager } = setup();
      await expect(
        service.findReferencable(manager as never, userId, []),
      ).resolves.toEqual(new Map());
    });

    it('throws if missing', async () => {
      const { service, manager } = setup();
      manager.createQueryBuilder.mockReturnValue(
        qbMock({ getMany: vi.fn(async () => []) }),
      );
      await expect(
        service.findReferencable(manager as never, userId, [id]),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});

import { ConflictException, NotFoundException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { BodyMeasurement } from './entities/body-measurement.entity';
import { BodyService } from './body.service';

const userId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000030';

const row = {
  id,
  userId,
  weight: 80,
  height: 180,
  bodyFat: 15,
  chest: null,
  waist: null,
  arm: null,
  thigh: null,
  shoulder: null,
  hip: null,
  notes: null,
  date: '2026-01-02',
  createdAt: new Date('2026-01-02T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
  deletedAt: null,
} as BodyMeasurement;

function setup() {
  const repo = {
    findOneBy: vi.fn(),
    find: vi.fn(async () => []),
    insert: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
    softDelete: vi.fn(async () => undefined),
  };
  return { service: new BodyService(repo as never), repo };
}

function unique(): QueryFailedError {
  const e = new QueryFailedError('q', [], new Error('x'));
  (e as unknown as { driverError: { code: string } }).driverError = {
    code: '23505',
  };
  return e;
}

describe('BodyService', () => {
  it('getMeasurement by id scoped + view', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(row);
    const v = await service.getMeasurement(userId, id);
    expect(repo.findOneBy).toHaveBeenCalledWith({ userId, id });
    expect(v.weight).toBe(80);
    expect(v.userId).toBe(userId);
  });

  it('not found', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.getMeasurement(userId, id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('create inserts + returns', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(row);
    await service.createMeasurement(userId, {
      id,
      date: '2026-01-02',
    } as never);
    expect(repo.insert).toHaveBeenCalledWith(
      expect.objectContaining({ id, userId }),
    );
  });

  it('create maps unique -> Conflict', async () => {
    const { service, repo } = setup();
    repo.insert.mockRejectedValueOnce(unique());
    await expect(
      service.createMeasurement(userId, { id, date: '2026-01-02' } as never),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('update not found + update', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValueOnce(null);
    await expect(
      service.updateMeasurement(userId, id, {} as never),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.findOneBy.mockResolvedValue(row);
    await service.updateMeasurement(userId, id, { weight: 81 } as never);
    expect(repo.update).toHaveBeenCalledWith({ userId, id }, { weight: 81 });
  });

  it('delete scoped + not found', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValueOnce(null);
    await expect(service.deleteMeasurement(userId, id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    repo.findOneBy.mockResolvedValue(row);
    await service.deleteMeasurement(userId, id);
    expect(repo.softDelete).toHaveBeenCalledWith({ userId, id });
  });
});

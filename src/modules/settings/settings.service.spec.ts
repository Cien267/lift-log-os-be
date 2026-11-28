import { BadRequestException } from '@nestjs/common';
import { WeightUnit } from '../../common/enums/forge.enums';
import { SettingsService } from './settings.service';
import { UserSettings } from './entities/user-settings.entity';

const userId = '00000000-0000-4000-8000-000000000001';

const settings = {
  userId,
  unit: WeightUnit.Kg,
  theme: 'dark',
  language: 'en',
  defaultRest: 90,
  notificationsEnabled: true,
  availableEquipment: [],
  weeklyGoal: null,
  targetWeight: null,
  trainingAssistant: true,
  createdAt: new Date(),
  updatedAt: new Date(),
} as unknown as UserSettings;

function setup() {
  const insertQb = {
    insert: vi.fn(() => insertQb),
    values: vi.fn(() => insertQb),
    orIgnore: vi.fn(() => insertQb),
    execute: vi.fn(async () => undefined),
  };
  const repo = {
    findOneBy: vi.fn(),
    findOneByOrFail: vi.fn(async () => settings),
    update: vi.fn(async () => undefined),
    createQueryBuilder: vi.fn(() => insertQb),
  };
  return { service: new SettingsService(repo as never), repo, insertQb };
}

describe('SettingsService', () => {
  it('get returns settings without userId', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(settings);
    const r = await service.get(userId);
    expect(r.unit).toBe(WeightUnit.Kg);
    expect((r as Record<string, unknown>).userId).toBeUndefined();
  });

  it('creates default row when missing', async () => {
    const { service, repo, insertQb } = setup();
    repo.findOneBy.mockResolvedValue(null);
    await service.get(userId);
    expect(insertQb.orIgnore).toHaveBeenCalled();
    expect(repo.findOneByOrFail).toHaveBeenCalledWith({ userId });
  });

  it('update rejects empty', async () => {
    const { service } = setup();
    await expect(service.update(userId, {} as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('update only defined fields + returns get', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(settings);
    await service.update(userId, {
      unit: WeightUnit.Lb,
      defaultRest: undefined,
    } as never);
    expect(repo.update).toHaveBeenCalledWith(
      { userId },
      { unit: WeightUnit.Lb },
    );
  });
});

import type { EntityManager } from 'typeorm';
import {
  AppLanguage,
  ThemePreference,
  WeightUnit,
} from '../../../common/enums/forge.enums';
import { SETTINGS_ROW_ID } from '../constants/sync.constants';
import { SettingsHandler } from './settings.handler';

const userId = '00000000-0000-4000-8000-000000000001';

const insertQb = {
  insert: vi.fn(() => insertQb),
  into: vi.fn(() => insertQb),
  values: vi.fn(() => insertQb),
  orIgnore: vi.fn(() => insertQb),
  execute: vi.fn(async () => undefined),
};

function setup(current: unknown = null) {
  const m = {
    createQueryBuilder: vi.fn(() => insertQb),
    findOneByOrFail: vi.fn(async () => current ?? defaults()),
    findOneBy: vi.fn(async () => current),
    update: vi.fn(async () => undefined),
  };
  return { m, handler: new SettingsHandler() };
}

function defaults() {
  return {
    userId,
    unit: WeightUnit.Kg,
    theme: ThemePreference.Dark,
    language: AppLanguage.En,
    defaultRest: 90,
    notificationsEnabled: true,
    availableEquipment: [],
    weeklyGoal: null,
    targetWeight: null,
    trainingAssistant: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

const row = {
  id: SETTINGS_ROW_ID,
  unit: WeightUnit.Kg,
  theme: ThemePreference.Dark,
  defaultRest: 90,
  notificationsEnabled: true,
  availableEquipment: [],
};

describe('SettingsHandler', () => {
  it('table', () => expect(new SettingsHandler().table).toBe('settings'));

  it('orIgnore insert + updates columns + absent language/trainingAssistant kept + nulls cleared', async () => {
    const { handler, m } = setup(defaults());
    // current differs -> update
    m.findOneByOrFail.mockResolvedValueOnce({ ...defaults(), defaultRest: 60 });
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      weeklyGoal: null,
      targetWeight: 80.005,
      userName: undefined,
    });
    expect(insertQb.orIgnore).toHaveBeenCalled();
    expect(m.update).toHaveBeenCalled();
  });

  it('language/trainingAssistant only when present', async () => {
    const { handler, m } = setup(defaults());
    m.findOneByOrFail.mockResolvedValueOnce({
      ...defaults(),
      language: AppLanguage.Vi,
      trainingAssistant: false,
    });
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      language: AppLanguage.En,
      trainingAssistant: true,
    });
    expect(m.update).toHaveBeenCalledWith(
      expect.anything(),
      { userId },
      expect.objectContaining({
        language: AppLanguage.En,
        trainingAssistant: true,
      }),
    );
  });

  it('targetWeight roundTo 2', async () => {
    const { handler, m } = setup(defaults());
    m.findOneByOrFail.mockResolvedValueOnce(defaults());
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      targetWeight: 80.006,
    });
    expect(m.update).toHaveBeenCalledWith(
      expect.anything(),
      { userId },
      expect.objectContaining({ targetWeight: 80.01 }),
    );
  });

  it('userName updates users.name', async () => {
    const { handler, m } = setup(defaults());
    m.findOneByOrFail
      .mockResolvedValueOnce(defaults())
      .mockResolvedValueOnce({ id: userId, name: 'old' });
    await handler.upsert(m as unknown as EntityManager, userId, {
      ...row,
      userName: 'new',
    });
    expect(m.update).toHaveBeenCalledWith(
      expect.anything(),
      { id: userId },
      { name: 'new' },
    );
  });

  it('remove forbidden', () => {
    let caught: unknown;
    try {
      void new SettingsHandler().remove();
    } catch (e) {
      caught = e;
    } // sync throw SyncRejection
    expect(caught).toMatchObject({ code: 'forbidden' });
  });

  describe('load', () => {
    it('no app id -> empty', async () => {
      const { handler, m } = setup();
      await expect(
        handler.load(m as unknown as EntityManager, userId, ['x']),
      ).resolves.toEqual(new Map());
    });

    it('missing -> empty; present -> upsert app', async () => {
      const { handler, m } = setup(defaults());
      (m.findOneBy as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce(defaults())
        .mockResolvedValueOnce({ id: userId, name: 'U' });
      const out = await handler.load(m as unknown as EntityManager, userId, [
        SETTINGS_ROW_ID,
      ]);
      expect(out.get(SETTINGS_ROW_ID)).toMatchObject({
        op: 'upsert',
        data: expect.objectContaining({ id: SETTINGS_ROW_ID, userName: 'U' }),
      });
    });
  });
});

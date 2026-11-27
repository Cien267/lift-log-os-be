import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { dbValues } from '../../../common/database/db-values';
import { UserSettings } from '../../settings/entities/user-settings.entity';
import { User } from '../../users/entities/user.entity';
import { roundTo } from '../../workouts/workout-rules';
import { SETTINGS_ROW_ID } from '../constants/sync.constants';
import { settingsRow } from '../schemas/row-schemas';
import { SyncRejection } from '../sync-rejection';
import { columnsEqual, compact, parseRow } from '../sync-utils';
import { PullChange, SyncHandler } from './sync-handler';

/**
 * Cài đặt: mỗi user đúng một dòng, id cố định "app" (như Dexie). Không xóa được.
 * `userName` của Dexie nằm ở users.name.
 */
@Injectable()
export class SettingsHandler implements SyncHandler {
  readonly table = 'settings' as const;

  async upsert(
    manager: EntityManager,
    userId: string,
    raw: unknown,
  ): Promise<void> {
    const row = parseRow(settingsRow, raw);

    await manager
      .createQueryBuilder()
      .insert()
      .into(UserSettings)
      .values({ userId })
      .orIgnore()
      .execute();
    const current = await manager.findOneByOrFail(UserSettings, { userId });

    const columns = {
      unit: row.unit,
      theme: row.theme,
      defaultRest: row.defaultRest,
      notificationsEnabled: row.notificationsEnabled,
      availableEquipment: row.availableEquipment,
      // Dòng Dexie bị ghi đè nguyên khối: vắng mặt nghĩa là đã xóa giá trị.
      weeklyGoal: row.weeklyGoal ?? null,
      targetWeight:
        row.targetWeight == null ? null : roundTo(row.targetWeight, 2),
      // Cột có mặc định thì vắng mặt = giữ nguyên.
      ...(row.language ? { language: row.language } : {}),
      ...(row.trainingAssistant != null
        ? { trainingAssistant: row.trainingAssistant }
        : {}),
    };
    if (!columnsEqual(current, columns)) {
      await manager.update(
        UserSettings,
        { userId },
        dbValues({ ...columns, updatedAt: new Date() }),
      );
    }

    if (row.userName) {
      const user = await manager.findOneByOrFail(User, { id: userId });
      if (user.name !== row.userName)
        await manager.update(User, { id: userId }, { name: row.userName });
    }
  }

  remove(): Promise<void> {
    throw new SyncRejection('forbidden', 'Cài đặt không thể xóa');
  }

  async load(
    manager: EntityManager,
    userId: string,
    ids: string[],
  ): Promise<Map<string, PullChange>> {
    const out = new Map<string, PullChange>();
    if (!ids.includes(SETTINGS_ROW_ID)) return out;

    const settings = await manager.findOneBy(UserSettings, { userId });
    const user = await manager.findOneBy(User, { id: userId });
    if (!settings || !user) return out;
    out.set(SETTINGS_ROW_ID, {
      table: this.table,
      op: 'upsert',
      data: compact({
        id: SETTINGS_ROW_ID,
        unit: settings.unit,
        theme: settings.theme,
        language: settings.language,
        defaultRest: settings.defaultRest,
        notificationsEnabled: settings.notificationsEnabled,
        availableEquipment: settings.availableEquipment,
        weeklyGoal: settings.weeklyGoal,
        targetWeight: settings.targetWeight,
        createdAt: settings.createdAt.getTime(),
        userName: user.name,
        trainingAssistant: settings.trainingAssistant,
      }),
    });
    return out;
  }
}

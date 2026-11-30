import { Injectable } from '@nestjs/common';
import { EntityManager, ObjectLiteral } from 'typeorm';
import { z } from 'zod';
import { Notification } from '../../notifications/entities/notification.entity';
import { notificationRow } from '../schemas/row-schemas';
import { compact, parseRow } from '../sync-utils';
import { SoftDeleteHandler } from './soft-delete.handler';

type Row = z.infer<typeof notificationRow>;

/** Notifications sync (Dexie `read` ↔ db `is_read`; `createdAt` ms). */
@Injectable()
export class NotificationsHandler extends SoftDeleteHandler<Row> {
  readonly table = 'notifications' as const;
  protected readonly entity = Notification;

  protected parse(raw: unknown): Row {
    return parseRow(notificationRow, raw);
  }

  protected columns(_manager: EntityManager, _userId: string, row: Row) {
    return Promise.resolve({
      type: row.type,
      key: row.key ?? null,
      title: row.title,
      subtitle: row.subtitle ?? null,
      payload: row.payload ?? null,
      isRead: row.read ?? false,
      ...(row.createdAt != null ? { createdAt: new Date(row.createdAt) } : {}),
    });
  }

  protected toData(n: ObjectLiteral): Record<string, unknown> {
    return compact({
      id: n.id,
      type: n.type,
      key: n.key,
      title: n.title,
      subtitle: n.subtitle,
      payload: n.payload,
      read: n.isRead,
      createdAt: n.createdAt ? (n.createdAt as Date).getTime() : undefined,
    });
  }
}

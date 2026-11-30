import { NotificationType } from '../../../common/enums/forge.enums';
import { NotificationsHandler } from './notifications.handler';

const USER = '00000000-0000-4000-8000-000000000001';
const ID = '00000000-0000-4000-8000-0000000000aa';

describe('NotificationsHandler (sync)', () => {
  const h = new NotificationsHandler();
  const manager = {} as never;

  it('table = notifications', () => {
    expect(h.table).toBe('notifications');
  });

  it('parses Dexie-shaped notification row; `read` ↔ `is_read`', async () => {
    const row = {
      id: ID,
      type: NotificationType.WhatsNew,
      key: 'whats_new:1.1.0',
      title: 'Notifications are here',
      subtitle: 'A quieter way',
      payload: { version: '1.1.0' },
      read: true,
      createdAt: 1_700_000_000_000,
    };
    // @ts-expect-error access protected parse for test
    const parsed = h.parse(row);
    expect(parsed.read).toBe(true);
    const cols = await h['columns'](manager, USER, parsed);
    expect(cols).toMatchObject({
      type: NotificationType.WhatsNew,
      key: 'whats_new:1.1.0',
      title: 'Notifications are here',
      subtitle: 'A quieter way',
      payload: { version: '1.1.0' },
      isRead: true,
    });
    expect((cols as { createdAt?: Date }).createdAt).toBeInstanceOf(Date);
  });

  it('read defaults false; subtitle/payload/key nullable', async () => {
    const parsed = h['parse']({
      id: ID,
      type: NotificationType.WeeklySummary,
      title: 'Last week in review',
    });
    const cols = await h['columns'](manager, USER, parsed);
    expect(cols).toMatchObject({ isRead: false, key: null, subtitle: null, payload: null });
    expect((cols as { createdAt?: Date }).createdAt).toBeUndefined();
  });

  it('rejects invalid type / missing title', () => {
    expect(() => h['parse']({ id: ID, type: 'nope', title: 'x' })).toThrow();
    expect(() => h['parse']({ id: ID, type: NotificationType.WhatsNew })).toThrow();
    expect(() => h['parse']({ id: 'not-a-uuid', type: NotificationType.WhatsNew, title: 'x' })).toThrow();
  });

  it('toData maps `is_read` → `read`, createdAt ms, compact drops nulls', () => {
    const data = h['toData']({
      id: ID,
      type: NotificationType.WhatsNew,
      key: null,
      title: 'T',
      subtitle: null,
      payload: null,
      isRead: false,
      createdAt: new Date(1_700_000_000_000),
    });
    expect(data).toMatchObject({ id: ID, read: false, createdAt: 1_700_000_000_000 });
    expect(data).not.toHaveProperty('key');
    expect(data).not.toHaveProperty('subtitle');
    expect(data).not.toHaveProperty('payload');
    expect(data).not.toHaveProperty('isRead');
  });
});

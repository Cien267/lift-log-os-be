import type { NestExpressApplication } from '@nestjs/platform-express';
import { api, createE2EApp, createUser, resetDb, E2E_PASSWORD, login } from './utils/e2e-app';

describe('Notifications (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;

  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const u = await createUser(app, { email: 'notify@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/notifications sinh What\'s New, dedupe, isRead; unread-count; read-all; delete', async () => {
    const first = await api(app, token).get('/notifications').expect(200);
    const items = first.body as Array<{ id: string; type: string; key?: string; isRead: boolean }>;
    expect(items.length).toBeGreaterThan(0);
    const whatsNew = items.filter((n) => n.type === 'whats_new');
    expect(whatsNew.length).toBeGreaterThan(0);
    expect(whatsNew.every((n) => n.isRead === false)).toBe(true);
    // no duplicate keys
    const keys = items.map((n) => n.key).filter(Boolean);
    expect(new Set(keys).size).toBe(keys.length);

    // second call idempotent (no duplicates)
    const second = await api(app, token).get('/notifications').expect(200);
    expect((second.body as unknown[]).length).toBe(items.length);

    const count1 = await api(app, token).get('/notifications/unread-count').expect(200);
    expect((count1.body as { count: number }).count).toBe(items.length);

    // POST refresh idempotent
    await api(app, token).post('/notifications/refresh').expect(200);
    const afterRefresh = await api(app, token).get('/notifications').expect(200);
    expect((afterRefresh.body as unknown[]).length).toBe(items.length);

    // mark one read
    const one = whatsNew[0];
    await api(app, token).patch(`/notifications/${one.id}/read`).expect(200);
    const afterRead = await api(app, token).get('/notifications').expect(200);
    const found = (afterRead.body as Array<{ id: string; isRead: boolean }>).find(
      (n) => n.id === one.id,
    );
    expect(found?.isRead).toBe(true);

    // read-all
    await api(app, token).post('/notifications/read-all').expect(200);
    const count2 = await api(app, token).get('/notifications/unread-count').expect(200);
    expect((count2.body as { count: number }).count).toBe(0);

    // delete
    await api(app, token).delete(`/notifications/${one.id}`).expect(204);
    const afterDelete = await api(app, token).get('/notifications').expect(200);
    expect((afterDelete.body as Array<{ id: string }>).some((n) => n.id === one.id)).toBe(false);
  });

  it('401 when unauthenticated', async () => {
    await api(app, '').get('/notifications').expect(401);
  });
});

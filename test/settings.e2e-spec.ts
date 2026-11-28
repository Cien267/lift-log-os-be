import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';

describe('Settings (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const u = await createUser(app, { email: 's@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('get defaults + patch defined-only + invalid', async () => {
    const got = await api(app, token).get('/settings').expect(200);
    expect(got.body.unit).toBe('kg');
    await api(app, token)
      .patch('/settings', { unit: 'lb', defaultRest: 120 })
      .expect(200);
    const after = await api(app, token).get('/settings').expect(200);
    expect(after.body.unit).toBe('lb');
    expect(after.body.defaultRest).toBe(120);
    await api(app, token).patch('/settings', { unit: null }).expect(400); // NOT NULL
    await api(app, token).patch('/settings', {}).expect(400); // empty
    await api(app, token).patch('/settings', { weeklyGoal: null }).expect(200); // nullable
  });
});

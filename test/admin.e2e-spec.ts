import type { NestExpressApplication } from '@nestjs/platform-express';
import { UserRole } from '../src/common/enums/forge.enums';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
} from './utils/e2e-app';

describe('Admin (e2e)', () => {
  let app: NestExpressApplication;
  beforeAll(async () => {
    app = await createE2EApp();
  });
  beforeEach(async () => {
    await resetDb(app);
  });
  afterAll(async () => {
    await app?.close();
  });

  async function tokenFor(email: string, role = UserRole.User) {
    const user = await createUser(app, { email, role, emailVerified: true });
    const res = await api(app)
      .post('/auth/login', { email, password: E2E_PASSWORD })
      .expect(200);
    return { user, token: res.body.accessToken as string };
  }

  it('admin/users requires admin + verified (403 for user)', async () => {
    const { token } = await tokenFor('user@example.com', UserRole.User);
    await api(app, token).get('/admin/users').expect(403);
  });

  it('admin list + changeRole', async () => {
    const admin = await tokenFor('admin@example.com', UserRole.Admin);
    const target = await tokenFor('target@example.com', UserRole.User);
    const list = await api(app, admin.token).get('/admin/users').expect(200);
    expect(
      list.body.items.some(
        (u: { email: string }) => u.email === 'target@example.com',
      ),
    ).toBe(true);

    await api(app, admin.token)
      .patch(`/admin/users/${target.user.id}/role`, { role: 'admin' })
      .expect(200);
    // target now admin + sessions revoked
    const after = await api(app, admin.token)
      .get(`/admin/users/${target.user.id}`)
      .expect(200);
    expect(after.body.role).toBe('admin');
  });

  it('cannot change own role / last admin', async () => {
    const admin = await tokenFor('admin@example.com', UserRole.Admin);
    await api(app, admin.token)
      .patch(`/admin/users/${admin.user.id}/role`, { role: 'user' })
      .expect(403);
  });
});

import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';
import { UserRole } from '../src/common/enums/forge.enums';

describe('Exercises (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const u = await createUser(app, { email: 'ex@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('custom CRUD + validation + isolation + system protected', async () => {
    const created = await api(app, token)
      .post('/exercises', {
        name: 'My Lift',
        muscleGroup: 'chest',
        equipment: 'dumbbell',
        category: 'compound',
      })
      .expect(201);
    const id = created.body.id;
    expect(created.body.custom).toBe(true);
    await api(app, token).get(`/exercises/${id}`).expect(200);
    await api(app, token)
      .patch(`/exercises/${id}`, { name: 'My Lift 2' })
      .expect(200);
    // invalid enum -> 400
    await api(app, token)
      .post('/exercises', {
        name: 'X',
        muscleGroup: 'nope',
        equipment: 'barbell',
        category: 'compound',
      })
      .expect(400);
    // unknown prop -> 400
    await api(app, token)
      .post('/exercises', {
        name: 'X',
        muscleGroup: 'chest',
        equipment: 'barbell',
        category: 'compound',
        evil: 1,
      })
      .expect(400);
    await api(app, token).delete(`/exercises/${id}`).expect(204);
    await api(app, token).get(`/exercises/${id}`).expect(404);
  });

  it('admin system exercises require admin + verified', async () => {
    await api(app, token)
      .post('/admin/exercises', {
        name: 'Sys',
        muscleGroup: 'chest',
        equipment: 'barbell',
        category: 'compound',
      })
      .expect(403);
    const admin = await createUser(app, {
      email: 'a@example.com',
      role: UserRole.Admin,
      emailVerified: true,
    });
    const adminToken = await login(app, admin.email, E2E_PASSWORD);
    await api(app, adminToken)
      .post('/admin/exercises', {
        name: 'Sys',
        muscleGroup: 'chest',
        equipment: 'barbell',
        category: 'compound',
      })
      .expect(201);
  });
});

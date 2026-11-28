import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';

describe('Templates (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  let exerciseId: string;
  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const u = await createUser(app, { email: 't@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
    const ex = await api(app, token)
      .post('/exercises', {
        name: 'Bench',
        muscleGroup: 'chest',
        equipment: 'barbell',
        category: 'compound',
      })
      .expect(201);
    exerciseId = ex.body.id;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('create -> get -> update -> delete + nested exercises', async () => {
    const created = await api(app, token)
      .post('/templates', {
        name: 'Push',
        location: 'gym',
        exercises: [{ exerciseId, targetSets: 3 }],
      })
      .expect(201);
    const id = created.body.id;
    expect(created.body.exercises.length).toBe(1);
    await api(app, token).get(`/templates/${id}`).expect(200);
    await api(app, token)
      .patch(`/templates/${id}`, { name: 'Push2', exercises: [] })
      .expect(200);
    const after = await api(app, token).get(`/templates/${id}`).expect(200);
    expect(after.body.exercises).toEqual([]);
    await api(app, token).delete(`/templates/${id}`).expect(204);
    await api(app, token).get(`/templates/${id}`).expect(404);
  });
});

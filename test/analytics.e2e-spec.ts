import type { NestExpressApplication } from '@nestjs/platform-express';
import { WorkoutLocation } from '../src/common/enums/forge.enums';
import { api, createE2EApp, createUser, resetDb, E2E_PASSWORD, login } from './utils/e2e-app';

describe('Analytics (e2e, B6)', () => {
  let app: NestExpressApplication;
  let token: string;
  let exerciseId: string;

  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const user = await createUser(app, { email: 'an@example.com' });
    token = await login(app, user.email, E2E_PASSWORD);
    const ex = await api(app, token)
      .post('/exercises', { name: 'Squat', muscleGroup: 'quads', equipment: 'barbell', category: 'compound' })
      .expect(201);
    exerciseId = ex.body.id;
    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    await api(app, token)
      .post('/workouts', {
        date: today,
        startTime: new Date(now - 60_000).toISOString(),
        endTime: new Date(now).toISOString(),
        location: WorkoutLocation.Gym,
        exercises: [{ exerciseId, sets: [{ weight: 100, reps: 5, performedAt: new Date(now - 30_000).toISOString(), completed: true }] }],
      })
      .expect(201)
      .then((r) => api(app, token).post(`/workouts/${r.body.id}/finish`).expect(200));
  });
  afterAll(async () => { await app?.close(); });

  it('GET /api/analytics/*', async () => {
    await api(app, token).get('/analytics/overview').expect(200);
    const wv = await api(app, token).get('/analytics/weekly-volume').expect(200);
    expect(Array.isArray(wv.body)).toBe(true);
    const mv = await api(app, token).get('/analytics/muscle-volume').expect(200);
    expect(Array.isArray(mv.body)).toBe(true);
    const tl = await api(app, token).get('/analytics/top-lifts').expect(200);
    expect(Array.isArray(tl.body)).toBe(true);
    const hm = await api(app, token).get('/analytics/heatmap').expect(200);
    expect(Array.isArray(hm.body)).toBe(true);
    const md = await api(app, token).get('/analytics/muscle-distribution').expect(200);
    expect(Array.isArray(md.body)).toBe(true);
  });

  it('401 unauthenticated', async () => { await api(app, '').get('/analytics/overview').expect(401); });
});

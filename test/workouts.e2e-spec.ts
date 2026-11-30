import type { NestExpressApplication } from '@nestjs/platform-express';
import { WorkoutLocation } from '../src/common/enums/forge.enums';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';

const start = '2026-01-02T10:00:00.000Z';

describe('Workouts (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  let exerciseId: string;

  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const user = await createUser(app, { email: 'w@example.com' });
    token = await login(app, user.email, E2E_PASSWORD);
    const ex = await api(app, token)
      .post('/exercises', {
        name: 'Bench Press',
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

  it('create -> get -> totals -> update -> replace -> delete + userId isolation + validation', async () => {
    const create = await api(app, token)
      .post('/workouts', {
        name: 'Push',
        date: '2026-01-02',
        startTime: start,
        endTime: '2026-01-02T11:00:00.000Z',
        location: WorkoutLocation.Gym,
        exercises: [
          {
            exerciseId,
            sets: [
              { weight: 100, reps: 5, performedAt: start, completed: true },
            ],
          },
        ],
      })
      .expect(201);

    expect(create.body.totalVolume).toBe(500);
    expect(create.body.exercises[0].exerciseName).toBe('Bench Press');
    const id = create.body.id;

    await api(app, token).get(`/workouts/${id}`).expect(200);
    await api(app, token)
      .get(`/workouts/${id}`)
      .set('Authorization', 'Bearer invalid')
      .expect(401);

    // PATCH general only
    await api(app, token).patch(`/workouts/${id}`, { mood: 5 }).expect(200);
    // PUT replace
    await api(app, token)
      .put(`/workouts/${id}`, {
        name: 'Push2',
        date: '2026-01-02',
        startTime: start,
        location: WorkoutLocation.Gym,
        exercises: [],
      })
      .expect(200);
    // last-performance
    await api(app, token)
      .get(`/exercises/${exerciseId}/last-performance`)
      .expect(200);
    // validation 400
    await api(app, token)
      .post('/workouts', {
        date: 'bad',
        startTime: start,
        location: 'gym',
        exercises: [],
      })
      .expect(400);
    // soft delete
    await api(app, token).delete(`/workouts/${id}`).expect(204);
    await api(app, token).get(`/workouts/${id}`).expect(404);
  });

  it('userId isolation', async () => {
    const other = await createUser(app, { email: 'other@example.com' });
    const otherToken = await login(app, other.email, E2E_PASSWORD);
    // list empty for other user
    const list = await api(app, otherToken).get('/workouts').expect(200);
    expect(list.body.items).toEqual([]);
  });

  it('POST /workouts/:id/finish (B17 + B3 PR + B4 insight + B7 aggregate)', async () => {
    const now = Date.now();
    const startTime = new Date(now - 60_000).toISOString();
    const performedAt = new Date(now - 30_000).toISOString();
    const today = new Date(now).toISOString().slice(0, 10);
    const create = await api(app, token)
      .post('/workouts', {
        date: today,
        startTime,
        location: WorkoutLocation.Gym,
        exercises: [
          { exerciseId, sets: [{ weight: 100, reps: 5, performedAt, completed: true }] },
        ],
      })
      .expect(201);
    const id = create.body.id;

    const fin = await api(app, token).post(`/workouts/${id}/finish`).expect(200);
    expect(fin.body.totalVolume).toBe(500);
    expect(fin.body.totalCardioMin).toBe(0);
    expect(fin.body.endTime).toBeTruthy();
    expect(fin.body.durationSec).not.toBeNull();
    expect(typeof fin.body.estimatedCalories).toBe('number');
    expect(typeof fin.body.prCount).toBe('number');
    // insight null unless templateId + previous finished same-template (B4)
    expect(fin.body.insight).toBeNull();

    // re-get: stored
    const got = await api(app, token).get(`/workouts/${id}`).expect(200);
    expect(got.body.endTime).toBeTruthy();
  });

  it('GET /exercises/:id/progression (B5 Training Assistant server)', async () => {
    const r = await api(app, token)
      .get(`/exercises/${exerciseId}/progression`)
      .query({ excludeWorkoutId: '00000000-0000-4000-8000-0000000000ff', targetSets: 3, lang: 'vi' })
      .expect(200);
    // history may exist from prior tests; just assert shape
    expect(['increase', 'hold', 'deload', 'new']).toContain(r.body.verdict);
    expect(typeof r.body.weight).toBe('number');
    expect(typeof r.body.reps).toBe('number');
    expect(typeof r.body.sets).toBe('number');
    expect(typeof r.body.reason).toBe('string');
    expect(typeof r.body.sessionsAnalyzed).toBe('number');
  });
});

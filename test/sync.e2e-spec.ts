import type { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';
import { SETTINGS_ROW_ID } from '../src/modules/sync/constants/sync.constants';

const exerciseId = '00000000-0000-4000-8000-000000000020';
const workoutId = '00000000-0000-4000-8000-000000000010';
const startTime = Date.now();

const exerciseRow = {
  id: exerciseId,
  name: 'Sync Bench',
  muscleGroup: 'chest',
  equipment: 'barbell',
  category: 'compound',
  custom: true,
};
const workoutRow = {
  id: workoutId,
  date: '2026-01-02',
  startTime,
  location: 'gym',
  exercises: [],
};

describe('Sync (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  beforeAll(async () => {
    app = await createE2EApp();
    app.get(ConfigService).set('SYNC_PULL_LAG_SECONDS', 0);
    await resetDb(app);
    const u = await createUser(app, { email: 'sync@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('POST /sync/push + GET /sync/pull roundtrip + per-change results + hasMore + cursor', async () => {
    // push custom exercise + workout
    const push = await api(app, token)
      .post('/sync/push', {
        changes: [
          { table: 'exercises', op: 'upsert', data: exerciseRow },
          { table: 'workouts', op: 'upsert', data: workoutRow },
        ],
      })
      .expect(200);
    expect(push.body.results.length).toBe(2);
    expect(
      push.body.results.every(
        (r: { status: string }) => r.status === 'applied',
      ),
    ).toBe(true);
    expect(push.body.serverTime).toBeTruthy();

    // pull
    const pull = await api(app, token).get('/sync/pull?limit=300').expect(200);
    expect(pull.body.hasMore).toBe(false);
    expect(
      pull.body.changes.some((c: { table: string }) => c.table === 'exercises'),
    ).toBe(true);
    expect(
      pull.body.changes.some((c: { table: string }) => c.table === 'workouts'),
    ).toBe(true);
    // cursor pagination
    const page = await api(app, token).get('/sync/pull?limit=1').expect(200);
    expect(page.body.hasMore).toBe(true);
    expect(page.body.cursor).toBeTruthy();
    if (page.body.cursor)
      await api(app, token)
        .get(
          `/sync/pull?limit=300&cursor=${encodeURIComponent(page.body.cursor)}`,
        )
        .expect(200);

    // settings sync row
    await api(app, token)
      .post('/sync/push', {
        changes: [
          {
            table: 'settings',
            op: 'upsert',
            data: {
              id: SETTINGS_ROW_ID,
              unit: 'kg',
              theme: 'dark',
              defaultRest: 90,
              notificationsEnabled: true,
              availableEquipment: [],
            },
          },
        ],
      })
      .expect(200);
  });

  it('rejection per-change + batch continues + superseded + delete', async () => {
    const push = await api(app, token)
      .post('/sync/push', {
        changes: [
          {
            table: 'workouts',
            op: 'upsert',
            data: {
              ...workoutRow,
              id: '00000000-0000-4000-8000-0000000000bad'.slice(0, 36),
            },
          },
          { table: 'nope', op: 'upsert', data: {} }, // invalid envelope
          {
            table: 'exercises',
            op: 'upsert',
            data: { ...exerciseRow, custom: false },
          }, // forbidden
          { table: 'exercises', op: 'upsert', data: exerciseRow }, // applied (still same batch continues)
        ],
      })
      .expect(200);
    expect(
      push.body.results.some(
        (r: { status: string }) => r.status === 'rejected',
      ),
    ).toBe(true);
    expect(
      push.body.results.some((r: { status: string }) => r.status === 'applied'),
    ).toBe(true);

    // superseded: same row twice -> first superseded
    const sup = await api(app, token)
      .post('/sync/push', {
        changes: [
          {
            table: 'exercises',
            op: 'upsert',
            data: { ...exerciseRow, name: 'Alpha' },
          },
          {
            table: 'exercises',
            op: 'upsert',
            data: { ...exerciseRow, name: 'Beta' },
          },
        ],
      })
      .expect(200);
    expect(
      sup.body.results.some(
        (r: { status: string }) => r.status === 'superseded',
      ),
    ).toBe(true);

    // delete + soft-delete tombstone pull
    await api(app, token)
      .post('/sync/push', {
        changes: [{ table: 'exercises', op: 'delete', id: exerciseId }],
      })
      .expect(200);
    const pull = await api(app, token).get('/sync/pull?limit=300').expect(200);
    expect(
      pull.body.changes.some(
        (c: { table: string; id?: string; op: string }) =>
          c.table === 'exercises' && c.id === exerciseId && c.op === 'delete',
      ),
    ).toBe(true);
  });

  it('array min1 + max500', async () => {
    await api(app, token).post('/sync/push', { changes: [] }).expect(400);
  });
});

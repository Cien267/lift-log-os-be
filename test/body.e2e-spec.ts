import type { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  api,
  createE2EApp,
  createUser,
  resetDb,
  E2E_PASSWORD,
  login,
} from './utils/e2e-app';
import { BodyMeasurement } from '../src/modules/body/entities/body-measurement.entity';

describe('Body measurements (e2e)', () => {
  let app: NestExpressApplication;
  let token: string;
  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
    const u = await createUser(app, { email: 'body@example.com' });
    token = await login(app, u.email, E2E_PASSWORD);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('POST /api/body/measurements: `date` `@IsDateString` + `weight` `@IsNumber` (known finding fixed); invalid `date` rejected', async () => {
    // Was: `@ApiProperty` only on `date`, no class-validator → `whitelist+forbidNonWhitelisted` rejected `date`.
    // Now `date` `@IsDateString` (required) + `weight` `@IsNumber`, so valid payload is accepted.
    await api(app, token).post('/body/measurements', { date: '2026-01-02', weight: 80 }).expect(201);
    // invalid `date` format still rejected
    await api(app, token).post('/body/measurements', { date: 'nope', weight: 80 }).expect(400);
    // missing required `date` rejected
    await api(app, token).post('/body/measurements', { weight: 80 }).expect(400);
  });

  it('GET/PATCH/DELETE with measurement inserted via repo', async () => {
    const repo = app.get(getRepositoryToken(BodyMeasurement));
    const user = await app.get(
      (await import('@nestjs/typeorm')).getRepositoryToken(
        (await import('../src/modules/users/entities/user.entity')).User,
      ),
    );
    const u = await user.findOneByOrFail({ email: 'body@example.com' });
    const id = crypto.randomUUID();
    await repo.insert({ id, userId: u.id, date: '2026-01-02', weight: 80 });
    await api(app, token).get('/body/measurements').expect(200);
    await api(app, token)
      .patch(`/body/measurements/${id}`, { weight: 81 })
      .expect(200);
    await api(app, token).delete(`/body/measurements/${id}`).expect(204);
  });
});

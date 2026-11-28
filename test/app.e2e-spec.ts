import type { NestExpressApplication } from '@nestjs/platform-express';
import { api, createE2EApp, resetDb } from './utils/e2e-app';

describe('AppController (e2e)', () => {
  let app: NestExpressApplication | undefined;

  beforeAll(async () => {
    app = await createE2EApp();
    await resetDb(app);
  });

  afterAll(async () => {
    await app?.close();
    app = undefined;
  });

  it('GET /api returns Hello World! (public, no JWT, /api prefix, main parity)', async () => {
    await api(app!).get('').expect(200).expect('Hello World!');
  });

  it('unknown route -> 404', async () => {
    await api(app!).get('/nope-nope').expect(404);
  });
});

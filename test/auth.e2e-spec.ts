import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import {
  api,
  createE2EApp,
  createUser,
  E2E_PASSWORD,
  resetDb,
} from './utils/e2e-app';
import { AuthTokenType } from '../src/modules/auth/entities/auth-token.entity';
import { OneTimeTokensService } from '../src/modules/auth/one-time-tokens.service';
import { REFRESH_COOKIE_NAME } from '../src/modules/auth/constants/auth.constants';

describe('Auth (e2e)', () => {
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

  it('register -> verify -> login -> me -> 401 no-token', async () => {
    const email = 'new@example.com';
    await api(app)
      .post('/auth/register', { email, name: 'New', password: E2E_PASSWORD })
      .expect(201);
    // unverified user exists
    await api(app)
      .post('/auth/login', { email, password: E2E_PASSWORD })
      .expect(200); // login not blocked by verified
    // create verification token + verify
    const { getRepositoryToken } = await import('@nestjs/typeorm');
    const { User } = await import('../src/modules/users/entities/user.entity');
    const repo = app.get(getRepositoryToken(User));
    const user = await repo.findOneByOrFail({ email });
    const ds = app.get(DataSource);
    // `register` fires background `sendVerificationEmail`; avoid 60s one-time cooldown + then issue.
    await ds.query(
      "UPDATE auth_tokens SET created_at = now() - interval '2 minutes', consumed_at = NULL WHERE type = 'email_verification'",
    );
    const raw = await app
      .get(OneTimeTokensService)
      .issue(user.id, AuthTokenType.EmailVerification);
    expect(raw).toBeTruthy();
    await api(app).post('/auth/verify-email', { token: raw }).expect(204);

    const login = await api(app)
      .post('/auth/login', { email, password: E2E_PASSWORD })
      .expect(200);
    expect(login.body.accessToken).toBeTruthy();
    expect(login.body.refreshToken).toBeUndefined(); // refresh in HttpOnly cookie
    expect(
      login.headers['set-cookie']?.some((c: string) =>
        c.startsWith(`${REFRESH_COOKIE_NAME}=`),
      ),
    ).toBe(true);
    const token = login.body.accessToken as string;

    await api(app).get('/auth/me').expect(401); // no token
    const me = await api(app, token).get('/auth/me').expect(200);
    expect(me.body.email).toBe(email);
    expect(me.body.emailVerified).toBe(true);
  });

  it('wrong password -> 401; forbidNonWhitelisted -> 400; @Public register/login', async () => {
    const user = await createUser(app, { email: 'a@example.com' });
    await api(app)
      .post('/auth/login', { email: user.email, password: 'wrong' })
      .expect(401);
    await api(app)
      .post('/auth/login', {
        email: user.email,
        password: E2E_PASSWORD,
        evil: 1,
      })
      .expect(400);
  });

  it('refresh + logout', async () => {
    const user = await createUser(app, { email: 'b@example.com' });
    const login = await api(app)
      .post('/auth/login', { email: user.email, password: E2E_PASSWORD })
      .expect(200);
    const cookies = login.headers['set-cookie'] ?? [];
    const rt = cookies
      .map((c: string) => c.split(';')[0])
      .find((c: string) => c.startsWith(`${REFRESH_COOKIE_NAME}=`));
    await api(app).post('/auth/refresh').set('Cookie', rt).expect(200);
    await api(app).post('/auth/logout').set('Cookie', rt).expect(204);
  });

  it('forgotPassword always 202 message', async () => {
    await api(app)
      .post('/auth/forgot-password', { email: 'nobody@example.com' })
      .expect(202);
  });
});

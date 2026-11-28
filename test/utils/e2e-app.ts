import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { App } from 'supertest/types.js';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/configure-app';
import { UserRole } from '../../src/common/enums/forge.enums';
import { User } from '../../src/modules/users/entities/user.entity';
import { UsersService } from '../../src/modules/users/users.service';
import { PasswordService } from '../../src/modules/auth/password.service';

export const E2E_PASSWORD = 'E2ePassword1234';
export const E2E_EMAIL = 'e2e@example.com';

export async function createE2EApp(): Promise<NestExpressApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app); // `main.ts` parity
  await app.init();
  return app;
}

export function api(app: INestApplication, token?: string) {
  const server = app.getHttpServer() as App;
  const req = request(server);
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return {
    get: (path: string) => req.get(`/api${path}`).set(headers),
    post: (path: string, body?: unknown) =>
      req.post(`/api${path}`).set(headers).send(body),
    put: (path: string, body?: unknown) =>
      req.put(`/api${path}`).set(headers).send(body),
    patch: (path: string, body?: unknown) =>
      req.patch(`/api${path}`).set(headers).send(body),
    delete: (path: string) => req.delete(`/api${path}`).set(headers),
  };
}

export async function resetDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  const rows: { tables: string | null }[] = await ds.query(
    `SELECT string_agg('public.' || quote_ident(tablename), ', ') AS tables
       FROM pg_tables WHERE schemaname='public' AND tablename <> 'migrations'`,
  );
  const tables = rows[0]?.tables;
  if (tables) await ds.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

export async function createUser(
  app: INestApplication,
  overrides: {
    email?: string;
    name?: string;
    role?: UserRole;
    emailVerified?: boolean;
    password?: string;
  } = {},
): Promise<User> {
  const users = app.get(UsersService);
  const passwords = app.get(PasswordService);
  const email = (overrides.email ?? E2E_EMAIL).trim().toLowerCase();
  const passwordHash = await passwords.hash(overrides.password ?? E2E_PASSWORD);
  const user = await users.createWithSettings({
    email,
    name: overrides.name ?? 'E2E User',
    password: passwordHash,
  });
  const repo = app.get<Repository<User>>(getRepositoryToken(User));
  await repo.update(user.id, {
    role: overrides.role ?? UserRole.User,
    emailVerifiedAt: overrides.emailVerified === false ? null : new Date(),
  });
  const fresh = await repo.findOneByOrFail({ id: user.id });
  return fresh;
}

export async function login(
  app: INestApplication,
  email = E2E_EMAIL,
  password = E2E_PASSWORD,
): Promise<string> {
  const res = await api(app)
    .post('/auth/login', { email, password })
    .expect(200);
  return (res.body as { accessToken: string }).accessToken;
}

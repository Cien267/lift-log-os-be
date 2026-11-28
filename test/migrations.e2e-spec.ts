import type { NestExpressApplication } from '@nestjs/platform-express';
import { DataSource } from 'typeorm';
import { SnakeNamingStrategy } from '../src/common/snake-naming.strategy';
import { createE2EApp, resetDb } from './utils/e2e-app';

describe('Migrations (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createE2EApp(); // `migration:run` on test DB before `npm run test:e2e`
    await resetDb(app);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('migration:run applied all migrations', async () => {
    const ds = app.get(DataSource);
    const migrations: { name: string }[] = await ds.query(
      'SELECT name FROM migrations ORDER BY id',
    );
    expect(migrations.length).toBeGreaterThan(0);
    // tables exist
    const tables: { tablename: string }[] = await ds.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public'",
    );
    const names = tables.map((t) => t.tablename);
    for (const t of [
      'users',
      'exercises',
      'workouts',
      'workout_sets',
      'workout_exercises',
      'workout_templates',
      'template_exercises',
      'body_measurements',
      'user_settings',
      'auth_tokens',
      'refresh_tokens',
      'personal_records',
      'recovery_logs',
      'notifications',
      'migrations',
    ]) {
      expect(names).toContain(t);
    }
  });

  it('synchronize=false + SnakeNamingStrategy', () => {
    const ds = app.get(DataSource);
    expect(ds.options.synchronize).toBe(false);
    expect(ds.options.namingStrategy).toBeInstanceOf(SnakeNamingStrategy);
    expect(ds.options.type).toBe('postgres');
  });
});

import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { AppModule } from './app.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import { RolesGuard } from './modules/auth/guards/roles.guard';

type ModuleLike = {
  name?: string;
  module?: { name?: string };
  constructor?: { name?: string };
};
const moduleName = (m: ModuleLike) =>
  m?.name || m?.module?.name || m?.constructor?.name || '';

describe('AppModule', () => {
  const imports = Reflect.getMetadata(
    MODULE_METADATA.IMPORTS,
    AppModule,
  ) as ModuleLike[];
  const providers = Reflect.getMetadata(
    MODULE_METADATA.PROVIDERS,
    AppModule,
  ) as unknown[];
  const names = imports.map(moduleName);

  it('registers AppController + AppService', () => {
    expect(
      Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, AppModule),
    ).toContain(AppController);
    expect(providers).toContain(AppService);
  });

  it('APP_GUARD order: Throttler -> JWT -> Roles', () => {
    const guards = providers
      .filter(
        (p) =>
          typeof p === 'object' &&
          p !== null &&
          (p as { provide?: symbol }).provide === APP_GUARD,
      )
      .map((p) => (p as { useClass?: unknown }).useClass);
    expect(guards).toEqual([ThrottlerGuard, JwtAuthGuard, RolesGuard]);
  });

  it('imports feature modules', () => {
    for (const n of [
      'UsersModule',
      'AuthModule',
      'SettingsModule',
      'AdminModule',
      'ExercisesModule',
      'TemplatesModule',
      'WorkoutsModule',
      'BodyModule',
      'SyncModule',
    ]) {
      expect(names.some((x) => x.includes(n))).toBe(true);
    }
  });

  it('imports TypeOrmModule + ThrottlerModule (+ ConfigModule.forRoot in app.module)', () => {
    expect(names.some((x) => x.includes('TypeOrmModule'))).toBe(true);
    expect(names.some((x) => x.includes('ThrottlerModule'))).toBe(true);
  });

  it('module class defined; TypeORM registered (connected in e2e with real PG)', () => {
    expect(AppModule).toBeDefined();
    expect(imports.length).toBeGreaterThan(0);
  });
});

# AGENTS.md

Persistent guidance for AI coding agents (and humans) working in this repository.

## Project

- **Package:** `lift-log-os-be`, a NestJS (TypeScript) REST API backend for a workout/fitness-tracking app.
- **App name in code:** "Forge" (Swagger title `Forge API`, `MAIL_FROM` default `Forge <no-reply@forge.local>`, DB name `forge_db`).
- **Entry points:** `src/main.ts` (bootstrap), `src/app.module.ts` (root module). Build output: `dist/`.
- **README** project-specific; truth also in code + this file.

## Stack

- **NestJS 12** on `@nestjs/platform-express`, Node.js, TypeScript (`module: nodenext`, `emitDecoratorMetadata`, `experimentalDecorators`, `strict: false`, `strictNullChecks: true`).
- **TypeORM 1.x + PostgreSQL 16.** `SnakeNamingStrategy` (camelCase TS ↔ snake_case DB); `numericTransformer` parses numeric strings to numbers; `synchronize: false` (schema changes go through migrations); entities auto-loaded (`*.entity.{ts,js}`).
- **Validation:** global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`); class-validator DTOs; env validated with **zod** (`src/config/env.validation.ts`); zod row schemas in `src/modules/sync`.
- **Auth:** Passport JWT + argon2; global `JwtAuthGuard`; `@Public()` opt-out; `@Roles(...)` + `RolesGuard` (role re-read from DB); refresh tokens; JWT access TTL default 900s; `@nestjs/throttler` (100 req/min global; stricter on sync routes).
- **HTTP:** global prefix `/api`; Swagger `/docs` (non-production); helmet; CORS allowlist; 1 MB JSON body; `TRUST_PROXY`; shutdown hooks. Guard order: Throttler → JWT → Roles.
- **Mail:** nodemailer; `MAIL_TRANSPORT` = `console` | `smtp`; production requires `smtp`; emails link to `FRONTEND_URL`.
- **Tests:** Vitest unit (`*.spec.ts`, colocated) + e2e (`test/**/*.e2e-spec.ts`, supertest); lint **oxlint**; format **Prettier**; Nest CLI; `@nestjs/observe` dependency (README mentions `ObserveModule.forRoot`; not currently registered in `app.module.ts`).

## Layout

```
src/
  main.ts                       bootstrap (calls configureApp + swagger + listen; `void bootstrap();`)
  configure-app.ts              shared `configureApp()` (prefix, pipes, CORS, helmet, etc.)
  app.module.ts                 root module (ConfigModule, TypeOrmModule, Throttler, modules, `AppController`+`AppService`, APP_GUARDs)
  app.controller.ts             @Public GET / -> 'Hello World!' (served at /api)
  app.service.ts
  config/env.validation.ts      zod env schema + validateEnv()
  database/
    data-source.ts              TypeORM CLI DataSource (loads dotenv; used by `npm run typeorm`)
    migrations/                 <timestamp>-Name.ts (never edit applied migrations)
    scripts/set-role.ts         `npm run user:set-role`
  common/
    snake-naming.strategy.ts
    transformers/numeric.transformer.ts
    validation/validation.helpers.ts
    enums/forge.enums.ts
    entities/                     base.entity.ts (SyncEntity uuid PK + soft-delete, UserOwnedEntity) + audit.entity.ts (createdAt/updatedAt)
  modules/                      feature modules (see below)
test/app.e2e-spec.ts            e2e example
```

### Feature modules (`src/modules/*`)

`admin`, `auth`, `body`, `exercises`, `mail`, `notifications`, `records`, `recovery`, `settings`, `sync`, `templates`, `users`, `workouts`.

- **auth** `@Controller('auth')`: register/login/refresh/logout, JWT strategy, guards, decorators (`@Public`, `@Roles`, `@CurrentUser`), `tokens.service`, `password.service`.
- **users** user entity + service. **admin** `@Controller('admin/users')`, `@Controller('admin/exercises')` (role `admin`).
- **exercises** exercise catalog `@Controller('exercises')` + admin; `exercise-view`, DTOs, rules.
- **workouts** `@Controller('workouts')`; entities `workout`, `workout_set`, `workout_exercise`; `workout-rules.ts`, `workout-view.ts`, DTOs, constants; exercise-history `@Controller('exercises')`; templates are a separate module. Supports offline-sync fields (`updated_at`, soft delete, etc.).
- **templates** `@Controller('templates')` workout templates.
- **body** `@Controller('body')` body measurements + progress photos.
- **settings** `@Controller('settings')`. **records** `personal_record` entity (no controller; used by sync). **recovery** `recovery_log` entity (no controller; used by sync). **notifications** `notification` entity (no controller).
- **sync** offline sync `@Controller('sync')`: `POST /api/sync/push`, `GET /api/sync/pull` (cursor + `hasMore`); per-change results; per-table `handlers/*`; zod `schemas/row-schemas.ts`; `sync-rejection`, `soft-delete`; `SYNC_PULL_LAG_SECONDS` (0–60, default 5).
- **mail** mail service/templates; `console` + `smtp` transports.

### Domain enums (`src/common/enums/forge.enums.ts`)

`MuscleGroup`, `Equipment`, `ExerciseCategory`, `WorkoutLocation`, `PrType` (`weight|reps|volume|e1rm|duration`), `PhotoAngle`, `WeightUnit` (`kg|lb`), `ThemePreference`, `AppLanguage` (`en|vi`), `NotificationType`, `UserRole` (`user|admin`).

## Commands

```bash
npm install
# env (PowerShell: Copy-Item .env.example .env)
cp .env.example .env
docker compose up -d          # PostgreSQL 16 :5432, user/pass postgres, db forge_db

npm run start:dev             # watch
npm run start                 # once
npm run build                 # nest build -> dist
npm run start:prod            # node dist/main

npm test                      # vitest run (unit *.spec.ts); `vitest.config.mjs`
npm run test:unit             # alias
npm run test:watch
npm run test:cov              # v8; thresholds; `vitest.config.mjs`
npm run test:e2e              # `vitest.config.e2e.mjs`; real PG + migration:run
npm run test:e2e:cov

npm run lint                  # oxlint --type-aware src/ test/
npm run format                # prettier --write "src/**/*.ts" "test/**/*.ts"

# TypeORM migrations (uses src/database/data-source.ts; reads .env)
npm run migration:generate -- src/database/migrations/Name
npm run migration:run
npm run migration:revert
npm run typeorm -- <typeorm-cli-args>

npm run user:set-role -- <email> <user|admin>   # build + run dist script; only way to create first admin
```

## Environment

- `.env` (gitignored) loaded via `dotenv`; template `.env.example`. **Never commit or print secrets.** A local `.env` may exist; do not read or share it.
- **Required:** `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (≥32 chars), `CORS_ORIGINS`; app fails fast on invalid env. Optional knobs have defaults (see `env.validation.ts`).
- `NODE_ENV` = `development|production|test`. Production adds checks: `MAIL_TRANSPORT=smtp`, `FRONTEND_URL` https. `MAIL_TRANSPORT=console` logs verification/reset links — never use in production.
- Provider keys / OpenCode keys: use env substitution `{env:NAME}` in OpenCode config; don't inline secrets.

## Conventions

- Feature modules `src/modules/<feature>/`; `entities/`, `dto/`, `*.service.ts`, `*.controller.ts`, `*.module.ts`, `*.constants.ts`; unit tests `*.spec.ts` colocated; e2e `*.e2e-spec.ts` in `test/`.
- Match surrounding style; don't reformat unrelated code. **Prettier**: `singleQuote`, `trailingComma: all`. **oxlint**: `no-explicit-any` off, `no-floating-promises` error.
- Identifiers English; many comments/error messages are **Vietnamese** — keep changes consistent, don't translate unrelated content.
- Class-validator DTOs; whitelist is strict. Swagger `@ApiTags`/`@ApiBearerAuth`. Use `@Public` for unauthenticated routes; `@Roles(UserRole.Admin)` for admin.
- Schema changes: add a new TypeORM migration; keep `synchronize: false`; don't hand-edit `dist/`; `dist/`, `node_modules`, `*.tsbuildinfo`, `.env` are gitignored.

## Testing

- **Unit:** Vitest `*.spec.ts` colocated; `vitest.config.mjs`; `globals`, `restoreMocks/clearMocks/mockReset/unstubGlobals`, `test/setup.ts`, `resolve.tsconfigPaths`; **no real DB** — mock `Repository`/`EntityManager`/`DataSource`; shared `test/utils/*`. `npm test` / `npm run test:unit` / `npm run test:watch` / `npm run test:cov`.
- **E2E:** `*.e2e-spec.ts` in `test/`; `vitest.config.e2e.mjs`; **real PostgreSQL** + `npm run migration:run`; `configureApp` (`main.ts` parity); `@nestjs/testing`; `test/utils/e2e-app.ts`; `test/e2e-setup.ts`; `test/e2e-setup` `ts-node`. `npm run test:e2e` / `npm run test:e2e:cov`. E2E `db-test` `forge_db_test` (docker `docker compose up -d db-test`).
- **Don't weaken assertions / don't edit existing tests to pass / don't touch uncommitted work.** `npm run lint` must be green; `npm run format`.
- **Coverage** v8 `coverage` `include src/**/*.ts`, `all`, exclude generated; `thresholds` (ratchet). `coverage.thresholds=0` historical replaced with **75/60/70/75** Phase 5. 
- **`@Public`, `@Roles`, `@RequireVerifiedEmail`, `@CurrentUser`** tested; `@ApiBearerAuth` not a guard. `@nestjs/common` `MODULE_METADATA`/`PATH_METADATA`/`GUARDS_METADATA`.
- Known production findings (not auto-fixed unless listed): `CreateBodyMeasurementDto.date` no class-validator → `whitelist` rejects; `weight` no `@IsNumber`. `SYNC_PULL_LAG_SECONDS` default 5. `@nestjs/observe` dependency; `ObserveModule.forRoot` not currently registered. `app.controller.ts` `./app.service.js` (`nodenext`) vs app.module `./app.service`. 

## Verification

After changes, run `npm run build`, `npm run lint`, `npm test`; run `npm run format`. Run `npm run test:e2e` with Postgres running. Do not "fix" tests by weakening assertions.

## Current known state

- `npm test`, `npm run test:cov`, `npm run test:e2e`, `npm run build`, `npm run lint` pass; `npm run lint` may emit warnings (not errors). `void bootstrap();` fixed `no-floating-promises`. 
- Working tree may contain user changes; do not overwrite unrelated work.

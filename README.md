# lift-log-os-be

NestJS 12 + TypeScript REST API backend for a workout/fitness-tracking app (in-app name **Forge**). TypeORM 1.x + PostgreSQL 16; JWT auth + argon2; offline-first sync. See `AGENTS.md` for full agent/dev guidance.

## Setup

```bash
npm install
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
docker compose up -d          # PostgreSQL 16 :5432 (user/pass `postgres`, db `forge_db`); `db-test` on :5433 `forge_db_test`
npm run migration:run         # TypeORM migrations (`synchronize:false`)
npm run start:dev             # http://localhost:3000, prefix /api, Swagger /docs (non-prod)
```

Required env (see `.env.example`, `src/config/env.validation.ts`): `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET` (≥32), `CORS_ORIGINS`. Never commit `.env`. First admin: `npm run user:set-role -- <email> admin`.

## Build / run

```bash
npm run build                 # nest build -> dist
npm run start                 # once
npm run start:prod            # node dist/main
npm run lint                  # oxlint --type-aware src/ test/
npm run format                # prettier --write src test
```

## Tests

```bash
npm test                      # unit `*.spec.ts`, vitest.config.mjs
npm run test:unit             # alias
npm run test:watch
npm run test:cov              # v8 coverage + thresholds
npm run lint
npm run format

# E2E (real PostgreSQL + migrations):
docker compose up -d db-test
npm run migration:run         # against test DB (DB_NAME=forge_db_test DB_PORT=5433)
npm run test:e2e              # `*.e2e-spec.ts`, vitest.config.e2e.mjs
npm run test:e2e:cov
```

**Unit:** no real DB; mock `Repository`/`EntityManager`/`DataSource`; `test/setup.ts`. **E2E:** `test/utils/e2e-app.ts`, `configureApp`, `test/e2e-setup.ts`, `ts-node`, `resetDb`; `.env.test.example`. Don't weaken assertions; don't edit existing tests to pass. `npm run lint` must be green. `npm test`, `npm run test:cov`, `npm run test:e2e`, `npm run build`, `npm run lint` currently pass.

## Migrations

```bash
npm run migration:generate -- src/database/migrations/Name
npm run migration:run
npm run migration:revert
npm run typeorm -- <args>
```

Don't edit applied migrations; `synchronize:false`.

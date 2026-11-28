import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // e2e boots AppModule + real Postgres; cho phép thời gian kết nối/migration.
    hookTimeout: 30_000,
    testTimeout: 30_000,
    restoreMocks: true,
    // Đăng ký ts-node trước khi AppModule/TypeORM load entity `.ts`.
    setupFiles: ['test/e2e-setup.ts'],
    // E2E chia sẻ DB; tránh chạy song song để không xung đột dữ liệu.
    fileParallelism: false,
  },
});

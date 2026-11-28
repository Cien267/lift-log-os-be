import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Vitest 4 native tsconfig paths resolution (replaces `vite-tsconfig-paths`).
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    // Unit test không dùng DB; reset mock giữa các test.
    restoreMocks: true,
    clearMocks: true,
    mockReset: true,
    unstubGlobals: true,
    setupFiles: ['test/setup.ts'],
    coverage: {
      provider: 'v8',
      // Đếm MỌI file nguồn, không chỉ file được load bởi test.
      all: true,
      include: ['src/**/*.ts'],
      exclude: [
        '**/*.spec.ts',
        '**/*.module.ts',
        '**/*.dto.ts',
        '**/entities/**',
        '**/migrations/**',
        'src/database/scripts/**',
        'src/main.ts',
        'dist/**',
        'node_modules/**',
      ],
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: 'coverage',
      // Ratchet (Phase 5): khởi tạo 0 -> có số thật; set ~75/60/70/75 khi coverage ~80%.
      // Có thể tăng dần; target >=80 trên src/modules/**.
      thresholds: {
        lines: 75,
        branches: 60,
        functions: 70,
        statements: 75,
      },
    },
  },
});

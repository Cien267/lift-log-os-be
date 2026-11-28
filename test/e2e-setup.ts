// Cho phép TypeORM `require` các `*.entity.ts` khi e2e chạy trong Vitest (không qua `nest start`).
// `ts-node` đã là devDependency. Không override `module`/`moduleResolution` (dự án dùng NodeNext).
// Không đăng ký nếu `NODE_OPTIONS=--require ts-node/register` đã đăng ký ts-node.
import { register } from 'ts-node';
import { config } from 'dotenv';

// Nếu có `.env.test` (copy từ `.env.test.example`), nạp và override `.env` cho e2e.
config({ path: '.env.test', override: true });

const alreadyRegistered =
  typeof require !== 'undefined' &&
  (require.extensions as Record<string, unknown> | undefined)?.['.ts'] !==
    undefined;

if (!alreadyRegistered) {
  register({ transpileOnly: true });
}

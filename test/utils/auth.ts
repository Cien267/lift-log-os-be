import type { AuthUser } from '../../src/modules/auth/types/auth.types';

export function makeAuthUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    userId: '00000000-0000-4000-8000-000000000001',
    sessionId: '00000000-0000-4000-8000-0000000000a1',
    ...overrides,
  };
}

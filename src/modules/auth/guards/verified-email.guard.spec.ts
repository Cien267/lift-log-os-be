import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { UsersService } from '../../users/users.service';
import { VerifiedEmailGuard } from './verified-email.guard';

function ctx(user?: { userId: string }): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('VerifiedEmailGuard', () => {
  it('no user -> false', async () => {
    const users = { findById: vi.fn() } as unknown as UsersService;
    await expect(
      new VerifiedEmailGuard(users).canActivate(ctx(undefined)),
    ).resolves.toBe(false);
  });

  it('emailVerifiedAt null -> Forbidden EMAIL_NOT_VERIFIED', async () => {
    const users = {
      findById: vi.fn(async () => ({ emailVerifiedAt: null })),
    } as unknown as UsersService;
    await expect(
      new VerifiedEmailGuard(users).canActivate(ctx({ userId: 'u' })),
    ).rejects.toMatchObject({ response: { code: 'EMAIL_NOT_VERIFIED' } });
  });

  it('user not found -> forbidden', async () => {
    const users = {
      findById: vi.fn(async () => null),
    } as unknown as UsersService;
    await expect(
      new VerifiedEmailGuard(users).canActivate(ctx({ userId: 'u' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('emailVerifiedAt set -> true', async () => {
    const users = {
      findById: vi.fn(async () => ({ emailVerifiedAt: new Date() })),
    } as unknown as UsersService;
    await expect(
      new VerifiedEmailGuard(users).canActivate(ctx({ userId: 'u' })),
    ).resolves.toBe(true);
  });
});

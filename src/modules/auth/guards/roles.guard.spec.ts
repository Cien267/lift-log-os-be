import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { UserRole } from '../../../common/enums/forge.enums';
import type { UsersService } from '../../users/users.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

function ctx(user?: { userId: string }): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

function setup(roles?: UserRole[]) {
  const reflector = {
    getAllAndOverride: vi.fn(() => roles),
  } as unknown as Reflector;
  const users = { findById: vi.fn() } as unknown as UsersService;
  return { guard: new RolesGuard(reflector, users), reflector, users };
}

describe('RolesGuard', () => {
  it('no @Roles -> allow without DB', async () => {
    const { guard, reflector, users } = setup(undefined);
    await expect(guard.canActivate(ctx({ userId: 'u' }))).resolves.toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
      ROLES_KEY,
      expect.any(Array),
    );
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('empty roles -> allow', async () => {
    const { guard, users } = setup([]);
    await expect(guard.canActivate(ctx({ userId: 'u' }))).resolves.toBe(true);
    expect(users.findById).not.toHaveBeenCalled();
  });

  it('missing user -> false', async () => {
    const { guard } = setup([UserRole.Admin]);
    await expect(guard.canActivate(ctx(undefined))).resolves.toBe(false);
  });

  it('role read from DB not JWT', async () => {
    const { guard, users } = setup([UserRole.Admin]);
    // request.user only has userId; role comes from DB
    (users.findById as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'u',
      role: UserRole.Admin,
    });
    await expect(guard.canActivate(ctx({ userId: 'u' }))).resolves.toBe(true);
    expect(users.findById).toHaveBeenCalledWith('u');
  });

  it('matching role allow; non-matching forbidden', async () => {
    const { guard, users } = setup([UserRole.Admin]);
    (users.findById as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      role: UserRole.Admin,
    });
    await expect(guard.canActivate(ctx({ userId: 'u' }))).resolves.toBe(true);
    (users.findById as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      role: UserRole.User,
    });
    await expect(
      guard.canActivate(ctx({ userId: 'u' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('user not found -> forbidden', async () => {
    const { guard, users } = setup([UserRole.User]);
    (users.findById as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);
    await expect(
      guard.canActivate(ctx({ userId: 'u' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

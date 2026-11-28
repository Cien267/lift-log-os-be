import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UserRole } from '../../common/enums/forge.enums';
import type { TokensService } from '../auth/tokens.service';
import { User } from '../users/entities/user.entity';
import { AdminUsersService } from './admin-users.service';

const actorId = '00000000-0000-4000-8000-0000000000aa';
const targetId = '00000000-0000-4000-8000-0000000000bb';

const user = (overrides: Partial<User> = {}): User =>
  ({
    id: targetId,
    email: 't@example.com',
    name: 'T',
    password: 'h',
    role: UserRole.User,
    emailVerifiedAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    passwordChangedAt: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date(),
    ...overrides,
  }) as User;

function setup() {
  const manager = {
    query: vi.fn(async () => []),
    findOneBy: vi.fn(),
    countBy: vi.fn(async () => 2),
    update: vi.fn(async () => undefined),
  };
  const repo = { createQueryBuilder: vi.fn(), findOneBy: vi.fn() };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  const tokens = {
    revokeAllForUser: vi.fn(async () => undefined),
  } as unknown as TokensService;
  const service = new AdminUsersService(
    repo as never,
    dataSource as never,
    tokens,
  );
  return { service, repo, manager, dataSource, tokens };
}

function qb() {
  const q: Record<string, unknown> = {
    andWhere: vi.fn(() => q),
    orderBy: vi.fn(() => q),
    addOrderBy: vi.fn(() => q),
    skip: vi.fn(() => q),
    take: vi.fn(() => q),
    getManyAndCount: vi.fn(async () => [[], 0]),
  };
  return q;
}

describe('AdminUsersService', () => {
  it('get not found', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(null);
    await expect(service.get(targetId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('list paginated', async () => {
    const { service, repo } = setup();
    const q = qb();
    repo.createQueryBuilder.mockReturnValue(q);
    const out = await service.list({ page: 1, limit: 20 } as never);
    expect(out.meta.total).toBe(0);
  });

  it('changeRole forbids self', async () => {
    const { service } = setup();
    await expect(
      service.changeRole(
        { userId: targetId, sessionId: 's' },
        targetId,
        UserRole.Admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('changeRole forbids actor not admin', async () => {
    const { service, manager } = setup();
    manager.findOneBy
      .mockResolvedValueOnce(user({ role: UserRole.User }))
      .mockResolvedValueOnce(user());
    await expect(
      service.changeRole(
        { userId: actorId, sessionId: 's' },
        targetId,
        UserRole.Admin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('changeRole not found target', async () => {
    const { service, manager } = setup();
    manager.findOneBy
      .mockResolvedValueOnce(user({ id: actorId, role: UserRole.Admin }))
      .mockResolvedValueOnce(null);
    await expect(
      service.changeRole(
        { userId: actorId, sessionId: 's' },
        targetId,
        UserRole.Admin,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('changeRole protects last admin', async () => {
    const { service, manager } = setup();
    manager.findOneBy
      .mockResolvedValueOnce(user({ id: actorId, role: UserRole.Admin }))
      .mockResolvedValueOnce(user({ role: UserRole.Admin }));
    manager.countBy.mockResolvedValueOnce(1);
    await expect(
      service.changeRole(
        { userId: actorId, sessionId: 's' },
        targetId,
        UserRole.User,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('changeRole no-op when same role', async () => {
    const { service, manager, tokens, repo } = setup();
    manager.findOneBy
      .mockResolvedValueOnce(user({ id: actorId, role: UserRole.Admin }))
      .mockResolvedValueOnce(user({ role: UserRole.User }));
    repo.findOneBy.mockResolvedValue(user());
    await service.changeRole(
      { userId: actorId, sessionId: 's' },
      targetId,
      UserRole.User,
    );
    expect(manager.update).not.toHaveBeenCalled();
    expect(tokens.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('changeRole updates + revokes sessions', async () => {
    const { service, manager, tokens, repo } = setup();
    manager.findOneBy
      .mockResolvedValueOnce(user({ id: actorId, role: UserRole.Admin }))
      .mockResolvedValueOnce(user({ role: UserRole.User }));
    repo.findOneBy.mockResolvedValue(user({ role: UserRole.Admin }));
    await service.changeRole(
      { userId: actorId, sessionId: 's' },
      targetId,
      UserRole.Admin,
    );
    expect(manager.update).toHaveBeenCalledWith(expect.anything(), targetId, {
      role: UserRole.Admin,
    });
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(
      targetId,
      'role_changed',
    );
  });
});

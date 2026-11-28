import { ConflictException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import {
  LOCK_DURATION_MS,
  MAX_FAILED_LOGINS,
} from '../auth/constants/auth.constants';
import { UserRole } from '../../common/enums/forge.enums';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

const id = '00000000-0000-4000-8000-000000000001';

const user = {
  id,
  email: 'u@example.com',
  name: 'U',
  password: 'hash',
  role: UserRole.User,
  emailVerifiedAt: null,
  failedLoginAttempts: 0,
  lockedUntil: null,
  lastLoginAt: null,
  passwordChangedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as User;

function setup() {
  const repo = {
    findOneBy: vi.fn(),
    createQueryBuilder: vi.fn(),
    increment: vi.fn(async () => undefined),
    update: vi.fn(async () => undefined),
  };
  const manager = {
    create: vi.fn((_e: unknown, x?: unknown) => x),
    save: vi.fn(async (_e: unknown, x?: unknown) => x ?? { ...user }),
  };
  const dataSource = {
    transaction: vi.fn(async (cb: (m: unknown) => Promise<unknown>) =>
      cb(manager),
    ),
  };
  return {
    service: new UsersService(repo as never, dataSource as never),
    repo,
    manager,
    dataSource,
  };
}

function unique(): QueryFailedError {
  const e = new QueryFailedError('q', [], new Error('x'));
  (e as unknown as { driverError: { code: string } }).driverError = {
    code: '23505',
  };
  return e;
}

describe('UsersService', () => {
  it('findById / findByEmail', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue(user);
    await expect(service.findById(id)).resolves.toBe(user);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id });
    await service.findByEmail('u@example.com');
    expect(repo.findOneBy).toHaveBeenCalledWith({ email: 'u@example.com' });
  });

  it('findByEmailForAuth adds password + email', async () => {
    const { service, repo } = setup();
    const qb = {
      addSelect: vi.fn(() => qb),
      where: vi.fn(() => qb),
      getOne: vi.fn(async () => user),
    };
    repo.createQueryBuilder.mockReturnValue(qb);
    await service.findByEmailForAuth('u@example.com');
    expect(qb.addSelect).toHaveBeenCalledWith('user.password');
    expect(qb.where).toHaveBeenCalledWith('user.email = :email', {
      email: 'u@example.com',
    });
  });

  it('createWithSettings transaction + unique -> Conflict', async () => {
    const { service, manager, dataSource } = setup();
    await service.createWithSettings({
      email: 'u@example.com',
      name: 'U',
      password: 'hash',
    });
    expect(dataSource.transaction).toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledTimes(2);
  });

  it('createWithSettings maps unique', async () => {
    const { service, manager } = setup();
    manager.save.mockRejectedValueOnce(unique());
    await expect(
      service.createWithSettings({
        email: 'u@example.com',
        name: 'U',
        password: 'hash',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('registerFailedLogin increments + locks at MAX_FAILED_LOGINS', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue({
      ...user,
      failedLoginAttempts: MAX_FAILED_LOGINS,
    });
    await service.registerFailedLogin(id);
    expect(repo.increment).toHaveBeenCalledWith(
      { id },
      'failedLoginAttempts',
      1,
    );
    expect(repo.update).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        failedLoginAttempts: 0,
        lockedUntil: expect.any(Date),
      }),
    );
  });

  it('registerSuccessfulLogin resets', async () => {
    const { service, repo } = setup();
    await service.registerSuccessfulLogin(id);
    expect(repo.update).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: expect.any(Date),
      }),
    );
  });

  it('setPassword + markEmailVerified + resetPassword', async () => {
    const { service, repo } = setup();
    await service.setPassword(id, 'h');
    expect(repo.update).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        password: 'h',
        passwordChangedAt: expect.any(Date),
      }),
    );
    await service.markEmailVerified(id);
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ id }),
      expect.objectContaining({ emailVerifiedAt: expect.any(Date) }),
    );
    await service.resetPassword(id, 'h2');
    expect(repo.update).toHaveBeenCalledWith(
      id,
      expect.objectContaining({
        password: 'h2',
        failedLoginAttempts: 0,
        lockedUntil: null,
      }),
    );
  });

  it('LOCK_DURATION_MS applied', async () => {
    const { service, repo } = setup();
    repo.findOneBy.mockResolvedValue({
      ...user,
      failedLoginAttempts: MAX_FAILED_LOGINS,
    });
    await service.registerFailedLogin(id);
    const arg = repo.update.mock.calls[0][1] as { lockedUntil: Date };
    expect(arg.lockedUntil.getTime()).toBeGreaterThan(
      Date.now() + LOCK_DURATION_MS - 5000,
    );
  });
});

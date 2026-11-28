import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { MailService } from '../mail/mail.service';
import { UserRole } from '../../common/enums/forge.enums';
import type { User } from '../users/entities/user.entity';
import type { UsersService } from '../users/users.service';
import { INVALID_CREDENTIALS } from './constants/auth.constants';
import { AuthTokenType } from './entities/auth-token.entity';
import type { OneTimeTokensService } from './one-time-tokens.service';
import type { PasswordService } from './password.service';
import type { TokensService } from './tokens.service';
import { AuthService } from './auth.service';

const userId = '00000000-0000-4000-8000-000000000001';
const meta = { ip: null, userAgent: null };

const user = {
  id: userId,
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
  const users = {
    createWithSettings: vi.fn(async () => user),
    findByEmailForAuth: vi.fn(),
    findById: vi.fn(),
    findByIdForAuth: vi.fn(),
    findByEmail: vi.fn(),
    registerFailedLogin: vi.fn(async () => undefined),
    registerSuccessfulLogin: vi.fn(async () => undefined),
    setPassword: vi.fn(async () => undefined),
    markEmailVerified: vi.fn(async () => undefined),
    resetPassword: vi.fn(async () => undefined),
  };
  const passwords = {
    hash: vi.fn(async () => 'newhash'),
    verify: vi.fn(async () => true),
    verifyDummy: vi.fn(async () => undefined),
    needsRehash: vi.fn(() => false),
  };
  const tokens = {
    createSession: vi.fn(async () => ({
      accessToken: 'a',
      refreshToken: 'r',
      refreshExpiresAt: new Date(),
      expiresIn: 900,
      user: { id: userId, email: user.email, name: user.name },
    })),
    rotate: vi.fn(async () => ({ accessToken: 'a' })),
    revokeByRaw: vi.fn(async () => undefined),
    revokeAllForUser: vi.fn(async () => undefined),
    listSessions: vi.fn(async () => []),
    revokeSession: vi.fn(async () => undefined),
  };
  const oneTime = {
    issue: vi.fn(async () => 'raw'),
    consume: vi.fn(async () => userId),
    invalidateAll: vi.fn(async () => undefined),
  };
  const mail = {
    sendVerificationEmail: vi.fn(async () => undefined),
    sendPasswordResetEmail: vi.fn(async () => undefined),
    sendPasswordChangedNotice: vi.fn(async () => undefined),
  };
  const config = {
    getOrThrow: (k: string) =>
      k === 'FRONTEND_URL'
        ? 'http://localhost:5173/'
        : k === 'EMAIL_VERIFICATION_TTL_HOURS'
          ? 24
          : k === 'PASSWORD_RESET_TTL_MINUTES'
            ? 30
            : 0,
  };
  const service = new AuthService(
    users as unknown as UsersService,
    passwords as unknown as PasswordService,
    tokens as unknown as TokensService,
    oneTime as unknown as OneTimeTokensService,
    mail as unknown as MailService,
    config as unknown as ConfigService,
  );
  return { service, users, passwords, tokens, oneTime, mail };
}

describe('AuthService', () => {
  it('register hashes + creates + session', async () => {
    const { service, passwords, users, tokens } = setup();
    const r = await service.register(
      { email: 'u@example.com', name: 'U', password: 'Secret1234' } as never,
      meta,
    );
    expect(passwords.hash).toHaveBeenCalledWith('Secret1234');
    expect(users.createWithSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'u@example.com',
        name: 'U',
        password: 'newhash',
      }),
    );
    expect(tokens.createSession).toHaveBeenCalled();
    expect(r.accessToken).toBe('a');
  });

  describe('login', () => {
    it('unknown email -> verifyDummy + invalid', async () => {
      const { service, users, passwords } = setup();
      users.findByEmailForAuth.mockResolvedValue(null);
      await expect(
        service.login({ email: 'x', password: 'y' } as never, meta),
      ).rejects.toMatchObject({ message: INVALID_CREDENTIALS });
      expect(passwords.verifyDummy).toHaveBeenCalledWith('y');
    });

    it('locked -> 429', async () => {
      const { service, users } = setup();
      users.findByEmailForAuth.mockResolvedValue({
        ...user,
        lockedUntil: new Date(Date.now() + 100_000),
      });
      await expect(
        service.login({ email: user.email, password: 'x' } as never, meta),
      ).rejects.toBeInstanceOf(HttpException);
    });

    it('bad password -> registerFailedLogin + invalid', async () => {
      const { service, users, passwords } = setup();
      users.findByEmailForAuth.mockResolvedValue(user);
      passwords.verify.mockResolvedValueOnce(false);
      await expect(
        service.login({ email: user.email, password: 'x' } as never, meta),
      ).rejects.toMatchObject({ message: INVALID_CREDENTIALS });
      expect(users.registerFailedLogin).toHaveBeenCalledWith(userId);
    });

    it('success + rehash if needed', async () => {
      const { service, users, passwords, tokens } = setup();
      users.findByEmailForAuth.mockResolvedValue(user);
      passwords.verify.mockResolvedValue(true);
      passwords.needsRehash.mockReturnValueOnce(true);
      await service.login({ email: user.email, password: 'x' } as never, meta);
      expect(users.registerSuccessfulLogin).toHaveBeenCalledWith(userId);
      expect(users.setPassword).toHaveBeenCalledWith(userId, 'newhash');
      expect(tokens.createSession).toHaveBeenCalled();
    });
  });

  it('refresh requires token + rotate', async () => {
    const { service, tokens } = setup();
    expect(() => service.refresh(undefined, meta)).toThrow(
      UnauthorizedException,
    ); // sync throw (not async fn)
    await service.refresh('raw', meta);
    expect(tokens.rotate).toHaveBeenCalledWith('raw', meta);
  });

  it('logout + logoutAll', async () => {
    const { service, tokens } = setup();
    await service.logout(undefined);
    expect(tokens.revokeByRaw).not.toHaveBeenCalled();
    await service.logout('raw');
    expect(tokens.revokeByRaw).toHaveBeenCalledWith('raw');
    await service.logoutAll(userId);
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(userId, 'logout_all');
  });

  it('me', async () => {
    const { service, users } = setup();
    users.findById.mockResolvedValue(user);
    const r = await service.me(userId);
    expect(r.emailVerified).toBe(false);
    expect(r.role).toBe(UserRole.User);
  });

  it('me invalid session', async () => {
    const { service, users } = setup();
    users.findById.mockResolvedValue(null);
    await expect(service.me(userId)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  describe('changePassword', () => {
    it('invalid current', async () => {
      const { service, users, passwords } = setup();
      users.findByIdForAuth.mockResolvedValue(user);
      passwords.verify.mockResolvedValueOnce(false);
      await expect(
        service.changePassword({ userId, sessionId: 's' }, {
          currentPassword: 'x',
          newPassword: 'y',
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('new == current rejected', async () => {
      const { service, users, passwords } = setup();
      users.findByIdForAuth.mockResolvedValue(user);
      passwords.verify.mockResolvedValue(true);
      await expect(
        service.changePassword({ userId, sessionId: 's' }, {
          currentPassword: 'x',
          newPassword: 'x',
        } as never),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('sets + revokes others + invalidates reset tokens', async () => {
      const { service, users, tokens, oneTime } = setup();
      users.findByIdForAuth.mockResolvedValue(user);
      await service.changePassword({ userId, sessionId: 's' }, {
        currentPassword: 'x',
        newPassword: 'y',
      } as never);
      expect(users.setPassword).toHaveBeenCalledWith(userId, 'newhash');
      expect(tokens.revokeAllForUser).toHaveBeenCalledWith(
        userId,
        'password_changed',
        's',
      );
      expect(oneTime.invalidateAll).toHaveBeenCalledWith(
        userId,
        AuthTokenType.PasswordReset,
      );
    });
  });

  it('verifyEmail consumes + marks', async () => {
    const { service, oneTime, users } = setup();
    await service.verifyEmail({ token: 't' } as never);
    expect(oneTime.consume).toHaveBeenCalledWith(
      't',
      AuthTokenType.EmailVerification,
    );
    expect(users.markEmailVerified).toHaveBeenCalledWith(userId);
  });

  it('forgotPassword always void', () => {
    const { service } = setup();
    expect(service.forgotPassword({ email: 'x@y.z' } as never)).toBeUndefined();
  });

  it('resetPassword', async () => {
    const { service, oneTime, users, tokens } = setup();
    await service.resetPassword({
      token: 't',
      newPassword: 'Newpass1234',
    } as never);
    expect(oneTime.consume).toHaveBeenCalledWith(
      't',
      AuthTokenType.PasswordReset,
    );
    expect(users.resetPassword).toHaveBeenCalledWith(userId, 'newhash');
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(
      userId,
      'password_changed',
    );
    expect(oneTime.invalidateAll).toHaveBeenCalledWith(
      userId,
      AuthTokenType.PasswordReset,
    );
  });
});

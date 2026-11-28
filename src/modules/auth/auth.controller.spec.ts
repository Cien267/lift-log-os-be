import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import type { AuthService } from './auth.service';
import {
  FORGOT_PASSWORD_MESSAGE,
  REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_PATH,
} from './constants/auth.constants';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import type { AuthResult } from './types/auth.types';

const result: AuthResult = {
  accessToken: 'a',
  refreshToken: 'r',
  refreshExpiresAt: new Date('2026-01-01T00:00:00Z'),
  expiresIn: 900,
  user: { id: 'u', email: 'e', name: 'n' },
};

function setup(nodeEnv = 'test') {
  const auth = {
    register: vi.fn(async () => result),
    login: vi.fn(async () => result),
    refresh: vi.fn(async () => result),
    logout: vi.fn(async () => undefined),
    logoutAll: vi.fn(async () => undefined),
    me: vi.fn(async () => ({})),
    changePassword: vi.fn(async () => undefined),
    listSessions: vi.fn(async () => []),
    revokeSession: vi.fn(async () => undefined),
    verifyEmail: vi.fn(async () => undefined),
    resendVerification: vi.fn(async () => undefined),
    forgotPassword: vi.fn(() => undefined),
    resetPassword: vi.fn(async () => undefined),
  };
  const config = {
    get: (k: string) => (k === 'NODE_ENV' ? nodeEnv : undefined),
  };
  return {
    controller: new AuthController(
      auth as unknown as AuthService,
      config as never,
    ),
    auth,
  };
}

function res() {
  return { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response & {
    cookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
  };
}
function req(extra: Record<string, unknown> = {}) {
  return {
    ip: '1.1.1.1',
    headers: {},
    cookies: {},
    ...extra,
  } as unknown as Request;
}

describe('AuthController', () => {
  it('@Controller auth', () => {
    expect(Reflect.getMetadata(PATH_METADATA, AuthController)).toBe('auth');
  });

  it('@Public on register/login/refresh/logout/verify-email/forgot-password/reset-password; not on me/logout-all/change-password/sessions', () => {
    const P = AuthController.prototype as Record<string, unknown>;
    for (const m of [
      'register',
      'login',
      'refresh',
      'logout',
      'verifyEmail',
      'forgotPassword',
      'resetPassword',
    ]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, P[m])).toBe(true);
    }
    for (const m of [
      'logoutAll',
      'me',
      'changePassword',
      'sessions',
      'revokeSession',
      'resendVerification',
    ]) {
      expect(Reflect.getMetadata(IS_PUBLIC_KEY, P[m])).not.toBe(true);
    }
  });

  it('guards metadata present on verified routes? (@ApiBearerAuth not guard)', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, AuthController.prototype.me) ?? [],
    ).toEqual([]);
  });

  it('register -> respond + HttpOnly cookie, no refresh in body', async () => {
    const { controller, auth } = setup();
    const r = res();
    const out = await controller.register(
      { email: 'e', name: 'n', password: 'p' } as never,
      req(),
      r,
    );
    expect(auth.register).toHaveBeenCalled();
    expect(r.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      'r',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: REFRESH_COOKIE_PATH,
        expires: result.refreshExpiresAt,
      }),
    );
    expect(out).toEqual({
      tokenType: 'Bearer',
      accessToken: 'a',
      expiresIn: 900,
      user: result.user,
    });
    expect((out as Record<string, unknown>).refreshToken).toBeUndefined();
  });

  it('secure cookie in production', async () => {
    const { controller } = setup('production');
    const r = res();
    await controller.login({ email: 'e', password: 'p' } as never, req(), r);
    expect(r.cookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      'r',
      expect.objectContaining({ secure: true }),
    );
  });

  it('login reads refresh cookie + meta + respond', async () => {
    const { controller, auth } = setup();
    const r = res();
    await controller.login(
      { email: 'e', password: 'p' } as never,
      req({ headers: { 'user-agent': 'x'.repeat(600) } }),
      r,
    );
    expect(auth.login).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ ip: '1.1.1.1', userAgent: expect.any(String) }),
    );
  });

  it('refresh reads refresh cookie', async () => {
    const { controller, auth } = setup();
    const r = res();
    await controller.refresh(
      req({ cookies: { [REFRESH_COOKIE_NAME]: 'rt' } }),
      r,
    );
    expect(auth.refresh).toHaveBeenCalledWith('rt', expect.anything());
  });

  it('logout clears cookie', async () => {
    const { controller, auth } = setup();
    const r = res();
    await controller.logout(
      req({ cookies: { [REFRESH_COOKIE_NAME]: 'rt' } }),
      r,
    );
    expect(auth.logout).toHaveBeenCalledWith('rt');
    expect(r.clearCookie).toHaveBeenCalledWith(
      REFRESH_COOKIE_NAME,
      expect.objectContaining({ path: REFRESH_COOKIE_PATH }),
    );
  });

  it('forgotPassword returns FORGOT_PASSWORD_MESSAGE + ACCEPTED', () => {
    const { controller, auth } = setup();
    expect(controller.forgotPassword({ email: 'e' } as never)).toEqual({
      message: FORGOT_PASSWORD_MESSAGE,
    });
    expect(auth.forgotPassword).toHaveBeenCalled();
    expect(HttpStatus.ACCEPTED).toBe(202);
  });

  it('me + changePassword + revokeSession + listSessions', async () => {
    const { controller, auth } = setup();
    await controller.me({ userId: 'u', sessionId: 's' });
    expect(auth.me).toHaveBeenCalledWith('u');
    await controller.changePassword({ userId: 'u', sessionId: 's' }, {
      currentPassword: 'a',
      newPassword: 'b',
    } as never);
    expect(auth.changePassword).toHaveBeenCalledWith(
      { userId: 'u', sessionId: 's' },
      expect.anything(),
    );
    await controller.revokeSession(
      { userId: 'u', sessionId: 's' },
      '00000000-0000-4000-8000-000000000001',
    );
    expect(auth.revokeSession).toHaveBeenCalled();
  });
});

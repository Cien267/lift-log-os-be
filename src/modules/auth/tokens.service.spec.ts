import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import { INVALID_SESSION } from './constants/auth.constants';
import { TokensService } from './tokens.service';

const userId = '00000000-0000-4000-8000-000000000001';
const sessionId = '00000000-0000-4000-8000-0000000000a1';
const familyId = '00000000-0000-4000-8000-0000000000f1';

const user = { id: userId, email: 'u@example.com', name: 'U' };
const meta = { ip: null, userAgent: null };

function setup() {
  const repo = {
    create: vi.fn((x?: Record<string, unknown>) => x ?? {}),
    save: vi.fn(async (x: Record<string, unknown>) => ({
      id: sessionId,
      ...x,
    })),
    findOne: vi.fn(),
    find: vi.fn(async () => []),
    update: vi.fn(async () => ({ affected: 1 })),
  };
  const jwt = {
    signAsync: vi.fn(async () => 'access.jwt'),
  } as unknown as JwtService;
  const config = {
    getOrThrow: (k: string) =>
      k === 'JWT_ACCESS_TTL_SECONDS'
        ? 900
        : k === 'REFRESH_TOKEN_TTL_DAYS'
          ? 30
          : undefined,
  } as unknown as ConfigService;
  const service = new TokensService(repo as never, jwt, config);
  return { service, repo, jwt };
}

describe('TokensService', () => {
  it('accessTtlSeconds', () => {
    expect(setup().service.accessTtlSeconds).toBe(900);
  });

  it('createSession signs + returns + stores hash (not raw)', async () => {
    const { service, repo, jwt } = setup();
    const r = await service.createSession(user, meta);
    expect(r.accessToken).toBe('access.jwt');
    expect(r.expiresIn).toBe(900);
    expect(r.user).toEqual(user);
    expect(r.refreshToken).toBeTruthy();
    expect(jwt.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: userId, sid: sessionId }),
    );
    const saved = repo.save.mock.calls[0][0] as { tokenHash: string };
    expect(saved.tokenHash).toMatch(/^[a-f0-9]{64}$/); // sha256 hex
    expect(saved.tokenHash).not.toBe(r.refreshToken);
  });

  describe('rotate', () => {
    const current = {
      id: sessionId,
      userId,
      familyId,
      revokedAt: null,
      revokedReason: null,
      expiresAt: new Date(Date.now() + 100_000),
      startedAt: new Date(),
      user,
      tokenHash: 'x',
      lastUsedAt: null,
      replacedById: null,
      userAgent: null,
      ipAddress: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('not found -> unauthorized', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(null);
      await expect(service.rotate('raw', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('revoked rotated -> reuse revoke family', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue({
        ...current,
        revokedAt: new Date(),
        revokedReason: 'rotated',
      });
      await expect(service.rotate('raw', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ familyId }),
        expect.objectContaining({ revokedReason: 'reuse_detected' }),
      );
    });

    it('expired -> unauthorized', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue({
        ...current,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(service.rotate('raw', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('success rotates + issues new + revokes old', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(current);
      repo.update.mockResolvedValueOnce({ affected: 1 });
      repo.save.mockResolvedValueOnce({
        id: 'tok2',
        userId,
        familyId,
        expiresAt: new Date(Date.now() + 100_000),
        startedAt: new Date(),
        tokenHash: 'y',
        revokedAt: null,
        revokedReason: null,
        lastUsedAt: null,
        replacedById: null,
        userAgent: null,
        ipAddress: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      const r = await service.rotate('raw', meta);
      expect(r.accessToken).toBe('access.jwt');
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: sessionId }),
        expect.objectContaining({ revokedReason: 'rotated' }),
      );
      expect(repo.update).toHaveBeenCalledWith(sessionId, {
        replacedById: 'tok2',
      });
    });

    it('claim affected !=1 -> reuse', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(current);
      repo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.rotate('raw', meta)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ familyId }),
        expect.objectContaining({ revokedReason: 'reuse_detected' }),
      );
    });
  });

  it('revokeByRaw no-op if none; revoke family', async () => {
    const { service, repo } = setup();
    repo.findOne.mockResolvedValueOnce(null);
    await service.revokeByRaw('x');
    expect(repo.update).not.toHaveBeenCalled();
    repo.findOne.mockResolvedValueOnce({ familyId, revokedAt: null });
    await service.revokeByRaw('x');
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ familyId }),
      expect.objectContaining({ revokedReason: 'logout' }),
    );
  });

  it('revokeAllForUser + exceptSession', async () => {
    const { service, repo } = setup();
    await service.revokeAllForUser(userId, 'password_changed', sessionId);
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ userId, id: expect.anything() }),
      expect.objectContaining({ revokedReason: 'password_changed' }),
    );
  });

  it('revokeSession not found + revoke', async () => {
    const { service, repo } = setup();
    repo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.revokeSession(userId, sessionId),
    ).rejects.toBeInstanceOf(NotFoundException);
    repo.findOne.mockResolvedValueOnce({ familyId, revokedAt: null });
    await service.revokeSession(userId, sessionId);
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ familyId }),
      expect.objectContaining({ revokedReason: 'revoked_by_user' }),
    );
  });

  it('INVALID_SESSION constant', () => {
    expect(INVALID_SESSION).toBe('Phiên đăng nhập không hợp lệ');
  });
});

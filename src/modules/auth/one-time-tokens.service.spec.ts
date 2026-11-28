import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  INVALID_LINK,
  ONE_TIME_TOKEN_COOLDOWN_MS,
} from './constants/auth.constants';
import { AuthTokenType } from './entities/auth-token.entity';
import { OneTimeTokensService } from './one-time-tokens.service';

const userId = '00000000-0000-4000-8000-000000000001';

function setup() {
  const repo = {
    findOne: vi.fn(),
    create: vi.fn((x?: unknown) => x ?? {}),
    save: vi.fn(async () => undefined),
    update: vi.fn(async () => ({ affected: 1 })),
  };
  const config = {
    getOrThrow: (k: string) =>
      k === 'EMAIL_VERIFICATION_TTL_HOURS'
        ? 24
        : k === 'PASSWORD_RESET_TTL_MINUTES'
          ? 30
          : 0,
  } as unknown as ConfigService;
  return { service: new OneTimeTokensService(repo as never, config), repo };
}

describe('OneTimeTokensService', () => {
  describe('issue', () => {
    it('cooldown returns null if < 60s', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue({ createdAt: new Date() });
      await expect(
        service.issue(userId, AuthTokenType.PasswordReset),
      ).resolves.toBeNull();
      expect(ONE_TIME_TOKEN_COOLDOWN_MS).toBe(60_000);
    });

    it('issues raw + stores sha256 hash; email verification invalidates old', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(null);
      const raw = await service.issue(userId, AuthTokenType.EmailVerification);
      expect(raw).toBeTruthy();
      const saved = repo.save.mock.calls[0][0] as {
        tokenHash: string;
        type: AuthTokenType;
      };
      expect(saved.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(saved.tokenHash).not.toBe(raw);
      expect(saved.type).toBe(AuthTokenType.EmailVerification);
      expect(repo.update).toHaveBeenCalled(); // invalidateAll for email verification
    });

    it('password reset does NOT invalidate old', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(null);
      await service.issue(userId, AuthTokenType.PasswordReset);
      // only called for email verification invalidation; here none
      expect(repo.update).not.toHaveBeenCalled();
    });
  });

  describe('consume', () => {
    const row = {
      id: 't',
      userId,
      type: AuthTokenType.EmailVerification,
      tokenHash: 'h',
      expiresAt: new Date(Date.now() + 100_000),
      consumedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    it('single-use + returns userId', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(row);
      await expect(
        service.consume('raw', AuthTokenType.EmailVerification),
      ).resolves.toBe(userId);
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 't' }),
        expect.objectContaining({ consumedAt: expect.any(Date) }),
      );
    });

    it('invalid if missing/used/expired -> same error', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValueOnce(null);
      await expect(
        service.consume('x', AuthTokenType.EmailVerification),
      ).rejects.toBeInstanceOf(BadRequestException);
      repo.findOne.mockResolvedValueOnce({ ...row, consumedAt: new Date() });
      await expect(
        service.consume('x', AuthTokenType.EmailVerification),
      ).rejects.toMatchObject({ message: INVALID_LINK });
      repo.findOne.mockResolvedValueOnce({
        ...row,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(
        service.consume('x', AuthTokenType.EmailVerification),
      ).rejects.toMatchObject({ message: INVALID_LINK });
    });

    it('claim affected !=1 -> invalid', async () => {
      const { service, repo } = setup();
      repo.findOne.mockResolvedValue(row);
      repo.update.mockResolvedValueOnce({ affected: 0 });
      await expect(
        service.consume('x', AuthTokenType.EmailVerification),
      ).rejects.toMatchObject({ message: INVALID_LINK });
    });
  });

  it('invalidateAll', async () => {
    const { service, repo } = setup();
    await service.invalidateAll(userId, AuthTokenType.PasswordReset);
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ userId, type: AuthTokenType.PasswordReset }),
      expect.objectContaining({ consumedAt: expect.any(Date) }),
    );
  });
});

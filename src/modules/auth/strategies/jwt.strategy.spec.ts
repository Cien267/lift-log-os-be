import type { ConfigService } from '@nestjs/config';
import { JWT_AUDIENCE, JWT_ISSUER } from '../constants/auth.constants';
import { JwtStrategy } from './jwt.strategy';

function make(...args: [secret?: string]) {
  const secret = args.length === 0 ? 'x'.repeat(32) : args[0];
  const config = {
    getOrThrow: (k: string) => {
      if (k === 'JWT_SECRET' && secret === undefined)
        throw new Error('missing JWT_SECRET');
      return k === 'JWT_SECRET' ? secret : undefined;
    },
  } as unknown as ConfigService;
  return new JwtStrategy(config);
}

describe('JwtStrategy', () => {
  it('requires JWT_SECRET', () => {
    expect(() => make(undefined as unknown as string)).toThrow();
  });

  it('validate maps payload sub->userId sid->sessionId', () => {
    expect(make().validate({ sub: 'u', sid: 's', iat: 1, exp: 2 })).toEqual({
      userId: 'u',
      sessionId: 's',
    });
  });

  it('constants issuer/audience', () => {
    expect(JWT_ISSUER).toBe('forge-api');
    expect(JWT_AUDIENCE).toBe('forge-app');
  });
});

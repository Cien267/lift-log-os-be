import { validateEnv } from './env.validation';

const valid = {
  NODE_ENV: 'development',
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USER: 'postgres',
  DB_PASSWORD: 'postgres',
  DB_NAME: 'forge_db',
  JWT_SECRET: 'a'.repeat(32),
};

describe('validateEnv', () => {
  it('accepts minimal valid env + applies defaults', () => {
    const env = validateEnv({ ...valid });
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3000);
    expect(env.DB_PORT).toBe(5432); // coerced
    expect(env.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(env.REFRESH_TOKEN_TTL_DAYS).toBe(30);
    expect(env.CORS_ORIGINS).toBe('http://localhost:5173');
    expect(env.TRUST_PROXY).toBe(false);
    expect(env.FRONTEND_URL).toBe('http://localhost:5173');
    expect(env.MAIL_TRANSPORT).toBe('console');
    expect(env.SYNC_PULL_LAG_SECONDS).toBe(5);
    expect(env.MAIL_FROM).toBe('Forge <no-reply@forge.local>');
  });

  it('NODE_ENV default development; enum', () => {
    expect(validateEnv({ ...valid, NODE_ENV: undefined }).NODE_ENV).toBe(
      'development',
    );
    expect(validateEnv({ ...valid, NODE_ENV: 'test' }).NODE_ENV).toBe('test');
    expect(() => validateEnv({ ...valid, NODE_ENV: 'prod' })).toThrow();
  });

  it('PORT coerced', () => {
    expect(validateEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('requires DB_*', () => {
    expect(() => validateEnv({ ...valid, DB_HOST: '' })).toThrow();
    expect(() => validateEnv({ ...valid, DB_USER: undefined })).toThrow();
    expect(() => validateEnv({ ...valid, DB_PASSWORD: undefined })).toThrow();
    expect(() => validateEnv({ ...valid, DB_NAME: undefined })).toThrow();
  });

  it('JWT_SECRET min 32', () => {
    expect(() =>
      validateEnv({ ...valid, JWT_SECRET: 'a'.repeat(31) }),
    ).toThrow();
    expect(
      validateEnv({ ...valid, JWT_SECRET: 'a'.repeat(32) }).JWT_SECRET,
    ).toBe('a'.repeat(32));
    expect(() => validateEnv({ ...valid, JWT_SECRET: undefined })).toThrow();
  });

  it('TRUST_PROXY string bool -> bool (not z.coerce.boolean)', () => {
    expect(validateEnv({ ...valid, TRUST_PROXY: 'true' }).TRUST_PROXY).toBe(
      true,
    );
    expect(validateEnv({ ...valid, TRUST_PROXY: 'false' }).TRUST_PROXY).toBe(
      false,
    );
    expect(() => validateEnv({ ...valid, TRUST_PROXY: 'x' })).toThrow();
    // default false
    expect(validateEnv({ ...valid }).TRUST_PROXY).toBe(false);
  });

  it('SMTP_SECURE string bool -> bool', () => {
    expect(validateEnv({ ...valid, SMTP_SECURE: 'true' }).SMTP_SECURE).toBe(
      true,
    );
    expect(validateEnv({ ...valid, SMTP_SECURE: 'false' }).SMTP_SECURE).toBe(
      false,
    );
  });

  it('FRONTEND_URL must be url', () => {
    expect(() =>
      validateEnv({ ...valid, FRONTEND_URL: 'not-a-url' }),
    ).toThrow();
  });

  it('SYNC_PULL_LAG_SECONDS int 0..60 default 5', () => {
    expect(
      validateEnv({ ...valid, SYNC_PULL_LAG_SECONDS: '0' })
        .SYNC_PULL_LAG_SECONDS,
    ).toBe(0);
    expect(
      validateEnv({ ...valid, SYNC_PULL_LAG_SECONDS: '60' })
        .SYNC_PULL_LAG_SECONDS,
    ).toBe(60);
    expect(() =>
      validateEnv({ ...valid, SYNC_PULL_LAG_SECONDS: '61' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...valid, SYNC_PULL_LAG_SECONDS: '-1' }),
    ).toThrow();
    expect(() =>
      validateEnv({ ...valid, SYNC_PULL_LAG_SECONDS: '1.5' }),
    ).toThrow();
  });

  it('MAIL_TRANSPORT enum console|smtp', () => {
    expect(
      validateEnv({ ...valid, MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'h' })
        .MAIL_TRANSPORT,
    ).toBe('smtp');
    expect(() => validateEnv({ ...valid, MAIL_TRANSPORT: 'x' })).toThrow();
  });

  it('smtp requires SMTP_HOST', () => {
    expect(() => validateEnv({ ...valid, MAIL_TRANSPORT: 'smtp' })).toThrow();
  });

  describe('production checks', () => {
    const prod = { ...valid, NODE_ENV: 'production' };

    it('production cannot use MAIL_TRANSPORT=console', () => {
      expect(() => validateEnv(prod)).toThrow();
    });

    it('production FRONTEND_URL must be https', () => {
      expect(() =>
        validateEnv({
          ...prod,
          MAIL_TRANSPORT: 'smtp',
          SMTP_HOST: 'h',
          FRONTEND_URL: 'http://x',
        }),
      ).toThrow();
    });

    it('production ok with smtp + https', () => {
      expect(() =>
        validateEnv({
          ...prod,
          MAIL_TRANSPORT: 'smtp',
          SMTP_HOST: 'h',
          FRONTEND_URL: 'https://app.example.com',
        }),
      ).not.toThrow();
    });
  });
});

import { ValidationPipe } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { configureApp } from './configure-app';

function makeApp(configOverrides: Record<string, unknown> = {}) {
  const config = {
    get: (k: string) => configOverrides[k],
    getOrThrow: (k: string) => configOverrides[k] ?? 'http://localhost:5173',
  } as unknown as ConfigService;
  const a = {
    useBodyParser: vi.fn(),
    use: vi.fn(),
    enableCors: vi.fn(),
    setGlobalPrefix: vi.fn(),
    enableShutdownHooks: vi.fn(),
    useGlobalPipes: vi.fn(),
    set: vi.fn(),
    get: vi.fn((_k: string) => config),
  };
  return a as unknown as NestExpressApplication & {
    [k: string]: ReturnType<typeof vi.fn>;
  };
}

describe('configureApp', () => {
  it('body parser 1mb + helmet + cookie + CORS + prefix + shutdown + ValidationPipe', () => {
    const a = makeApp({
      CORS_ORIGINS: 'http://localhost:5173, http://localhost:3000',
    });
    configureApp(a);
    expect(a.useBodyParser).toHaveBeenCalledWith('json', { limit: '1mb' });
    expect(a.setGlobalPrefix).toHaveBeenCalledWith('api');
    expect(a.enableShutdownHooks).toHaveBeenCalled();
    expect(a.enableCors).toHaveBeenCalledWith(
      expect.objectContaining({
        credentials: true,
        origin: ['http://localhost:5173', 'http://localhost:3000'],
      }),
    );
    expect(a.useGlobalPipes).toHaveBeenCalledWith(expect.any(ValidationPipe));
    expect(a.use).toHaveBeenCalled();
  });

  it('trust proxy when TRUST_PROXY', () => {
    const a = makeApp({ TRUST_PROXY: true });
    configureApp(a);
    expect(a.set).toHaveBeenCalledWith('trust proxy', 1);
  });

  it('no trust proxy when false', () => {
    const a = makeApp({ TRUST_PROXY: false });
    configureApp(a);
    expect(a.set).not.toHaveBeenCalled();
  });
});

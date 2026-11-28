import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

/**
 * Cấu hình HTTP app dùng chung cho production (`bootstrap` trong `main.ts`) và test (e2e).
 * Không bật Swagger / `listen` ở đây. Không import hàm này qua `main.ts` trong test
 * (vì `main.ts` tự chạy `bootstrap`); import từ `./configure-app`.
 */
export function configureApp(app: NestExpressApplication): void {
  app.useBodyParser('json', { limit: '1mb' });
  const config = app.get(ConfigService);

  // Khi chạy sau reverse proxy (Nginx, Cloudflare...) để req.ip là IP thật của client.
  if (config.get<boolean>('TRUST_PROXY')) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config
      .getOrThrow<string>('CORS_ORIGINS')
      .split(',')
      .map((o) => o.trim()),
    credentials: true,
  });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}

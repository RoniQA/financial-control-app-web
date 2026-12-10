import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';

/**
 * HTTP configuration shared by main.ts and the e2e tests, so tests exercise
 * exactly the prefix, validation, filters and limits used in production.
 */
export function configureApp(app: NestExpressApplication) {
  const config = app.get(ConfigService);

  // Behind Railway's proxy: needed so the rate limiter sees the client IP, not the proxy's.
  app.set('trust proxy', 1);
  app.set('etag', false);

  app.use(
    helmet({
      // The SPA bundle is served by this same app; Swagger UI uses inline scripts.
      contentSecurityPolicy: false,
    })
  );

  // /health stays outside /api for the platform health check.
  app.setGlobalPrefix('api', { exclude: ['health'] });

  // Backup files can be larger than the 100kb default.
  app.useBodyParser('json', { limit: '20mb' });

  app.useGlobalFilters(new PrismaExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    })
  );

  const corsOrigins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: corsOrigins, credentials: true });

  // API responses must never be cached (lists must reflect mutations immediately).
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
}

import './load-env';
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { NestExpressApplication } from '@nestjs/platform-express';
import { NextFunction, Request, Response } from 'express';
import { existsSync } from 'fs';
import { join } from 'path';

import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const logger = new Logger('Bootstrap');
  const isProduction = config.get('NODE_ENV') === 'production';

  configureApp(app);

  if (!isProduction) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Nova Agro API')
        .setDescription('Sistema Web Nova Agro - Financeiro + Estoque + NF')
        .setVersion('1.0')
        .addBearerAuth()
        .build()
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  // Serve the built SPA (copied to dist/frontend) for every non-API GET.
  const frontendPath = join(__dirname, '../frontend');
  if (existsSync(frontendPath)) {
    app.useStaticAssets(frontendPath);
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        req.method !== 'GET' ||
        req.path.startsWith('/api') ||
        req.path === '/health'
      )
        return next();
      res.sendFile(join(frontendPath, 'index.html'));
    });
    logger.log(`Serving frontend from ${frontendPath}`);
  } else {
    logger.log('Frontend build not found: running API-only');
  }

  const port = config.get<number>('PORT') ?? 3001;
  await app.listen(port);
  logger.log(
    `API listening on port ${port}${isProduction ? '' : ` — docs at /api/docs`}`
  );
}

bootstrap();

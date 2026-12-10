import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

/** Railway and other hosts have used different names for the Postgres URL. */
const DATABASE_URL_KEYS = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'POSTGRES_DATABASE_URL',
  'DATABASE_CONNECTION_STRING',
  'DB_URL',
];

function resolveDatabaseUrl(): string | undefined {
  for (const key of DATABASE_URL_KEYS) {
    if (process.env[key]) return process.env[key];
  }
  return undefined;
}

function logLevels(): Prisma.LogLevel[] {
  if (process.env.PRISMA_LOG_QUERIES === 'true')
    return ['query', 'info', 'warn', 'error'];
  return process.env.NODE_ENV === 'production'
    ? ['warn', 'error']
    : ['info', 'warn', 'error'];
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const url = resolveDatabaseUrl();
    super({
      log: logLevels(),
      ...(url && { datasources: { db: { url } } }),
    });
    if (!url)
      this.logger.error(
        `No database URL found (checked ${DATABASE_URL_KEYS.join(', ')})`
      );
  }

  async onModuleInit() {
    await this.$connect();
    this.logger.log('Connected to database');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

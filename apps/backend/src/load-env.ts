import { config } from 'dotenv';

/**
 * Must be the first import of main.ts.
 *
 * Importing @prisma/client loads ".env" into process.env, and process.env wins over
 * ConfigModule's env files, so ".env.local" would be silently ignored whenever a
 * ".env" exists. Loading both here first, in priority order, fixes that: dotenv never
 * overwrites a variable that is already set (real environment > .env.local > .env).
 */
config({ path: '.env.local' });
config({ path: '.env' });

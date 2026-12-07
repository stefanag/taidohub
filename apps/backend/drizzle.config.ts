import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit configuration.
 *
 * Migrations run against `DIRECT_URL`, a direct, non-pooled connection,
 * because a transaction-mode pooler would not support the advisory-lock
 * semantics drizzle-kit needs. Today it points at the same database as
 * `DATABASE_URL`; keeping them apart lets a pooler be added later.
 */
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/infrastructure/database/schema/index.ts',
  out: './drizzle',
  dbCredentials: {
    // Validated at boot by `env.schema.ts`; tolerated to be undefined here
    // because `drizzle-kit` is only invoked from explicit CLI scripts.
    url: process.env.DIRECT_URL!,
  },
  strict: true,
  verbose: true,
});

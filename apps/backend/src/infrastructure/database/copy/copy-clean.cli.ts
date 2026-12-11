/**
 * Cleans a copy of the database (`copy-clean.ts`). Run from the app image by
 * the scripts in `deploy/hetzner/`, never by hand:
 *
 *   COPY_TARGET=export           export-copy.sh, on the production server, on
 *                                the throwaway database `taidohub_copy` only.
 *   COPY_TARGET=staging-in-place import-copy.sh --expire, on staging only, to
 *                                pseudonymise a raw copy that has expired.
 *
 *   COPY_MODE          raw | pseudonymised
 *   COPY_DATABASE_URL  the database to clean
 *   COPY_SITE_DOMAIN   the server's SITE_DOMAIN (staging-in-place only)
 *
 * Writes only to stderr: export-copy.sh streams the dump on stdout.
 */
import postgres from 'postgres';

import { cleanCopy, COPY_MODES, type CopyMode } from './copy-clean.js';

const EXPORT_DATABASE = 'taidohub_copy';
const STAGING_DOMAIN = 'staging.taidohub.se';

function fail(message: string): never {
  console.error(`[copy-clean] ${message}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const mode = process.env.COPY_MODE as CopyMode | undefined;
  const target = process.env.COPY_TARGET;
  const url = process.env.COPY_DATABASE_URL;
  if (!mode || !COPY_MODES.includes(mode)) fail('COPY_MODE must be raw or pseudonymised');
  if (!url) fail('COPY_DATABASE_URL is required');
  if (target !== 'export' && target !== 'staging-in-place') {
    fail('COPY_TARGET must be export or staging-in-place');
  }
  if (target === 'staging-in-place') {
    if (process.env.COPY_SITE_DOMAIN !== STAGING_DOMAIN) {
      fail(`refusing: in-place cleaning runs only on ${STAGING_DOMAIN}`);
    }
    if (mode !== 'pseudonymised') fail('refusing: in-place cleaning only pseudonymises');
  }

  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    const [row] = await sql<{ db: string }[]>`SELECT current_database() AS db`;
    const db = row?.db;
    if (target === 'export' && db !== EXPORT_DATABASE) {
      fail(`refusing: export cleans only the database ${EXPORT_DATABASE}, not ${db}`);
    }
    const report = await cleanCopy(sql, mode);
    console.error(
      `[copy-clean] ${report.mode}: truncated ${report.truncated.length} tables, ` +
        `cleared ${report.cleared.length} and pseudonymised ${report.pseudonymised.length} columns`,
    );
  } finally {
    await sql.end();
  }
}

main().catch((err: unknown) => {
  console.error('[copy-clean] failed:', err);
  process.exit(1);
});
